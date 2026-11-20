"""产品图使用隔离数据库与模拟上游，覆盖计费边界、跨用户隔离和重启恢复，不调用真实模型。"""
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, patch

from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

from app import auth, config, db, grsai, ai_guard, product_images as product


class ProductImageTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.old_path, self.old_pg = db.DB_PATH, db.IS_PG
        db.DB_PATH, db.IS_PG = Path(self.temp.name) / "product.db", False
        db.init_db()
        ai_guard.init_db()
        product.init_db()
        self.uid, self.allowed, self.logged = "alice", True, True
        self.patches = [patch.object(config, "UPLOAD_DIR", Path(self.temp.name)), patch.object(config, "GRSAI_API_KEY", "fixture-key"), patch.object(config, "GRSAI_IMAGE_MODELS", ["fixture-model"])]
        for p in self.patches:
            p.start()
        for uid in ("alice", "bob"):
            (config.UPLOAD_DIR / f"{uid}.png").write_bytes(b"fixture-only")
            db.add_asset(uid, f"/uploads/{uid}.png")
        app = FastAPI()
        app.include_router(product.router)
        app.dependency_overrides[auth.current_user] = self.current
        app.dependency_overrides[auth.ai_user] = self.ai_user
        self.client = TestClient(app)
        self.submit = AsyncMock(side_effect=lambda *a: "provider-" + str(time.time_ns()))
        self.submit_patch = patch.object(grsai, "submit_image", self.submit)
        self.submit_patch.start()

    def tearDown(self):
        self.client.close()
        self.submit_patch.stop()
        for p in reversed(self.patches):
            p.stop()
        db.DB_PATH, db.IS_PG = self.old_path, self.old_pg
        self.temp.cleanup()

    def current(self):
        if not self.logged:
            raise HTTPException(401, "请先登录")
        return {"id": self.uid}

    def ai_user(self):
        user = self.current()
        if not self.allowed:
            raise HTTPException(403, "AI 未开放")
        return user

    def payload(self, **fields):
        return {"request_key": "fixture-request-key-0001", "prompt": "保留包装，放在自然光桌面", "products": ["/uploads/alice.png"], "scenes": [], "model": "fixture-model", "count": 2, **fields}

    def create(self, **fields):
        response = self.client.post("/api/product-images/jobs", json=self.payload(**fields))
        self.assertEqual(response.status_code, 201, response.text)
        return response.json()

    def test_duplicate_request_returns_original_without_second_charge(self):
        first = self.create()
        second = self.create()
        self.assertEqual(first["id"], second["id"])
        self.assertEqual(self.submit.await_count, 2)
        denied = self.client.post("/api/product-images/jobs", json=self.payload(request_key="another-request-key-02"))
        self.assertEqual(denied.status_code, 409)
        self.assertEqual(self.submit.await_count, 2)

    def test_reference_validation_prevents_other_users_and_external_urls(self):
        for url in ("/uploads/bob.png", "https://example.com/a.png", "/uploads/../alice.png", "/uploads/missing.png", "/uploads/alice.svg"):
            result = self.client.post("/api/product-images/jobs", json=self.payload(products=[url]))
            self.assertEqual(result.status_code, 400, result.text)
        self.submit.assert_not_awaited()

    def test_options_validate_before_calling_paid_provider(self):
        for fields in ({"count": 5}, {"image_size": "8K"}, {"aspect_ratio": "wrong"}, {"products": []}, {"products": ["/uploads/alice.png"] * 4}):
            self.assertEqual(self.client.post("/api/product-images/jobs", json=self.payload(**fields)).status_code, 422)
        self.assertEqual(self.client.post("/api/product-images/jobs", json=self.payload(model="other-model")).status_code, 400)
        self.assertEqual(self.client.post("/api/product-images/jobs", json=self.payload(prompt="   ")).status_code, 400)
        self.submit.assert_not_awaited()

    def test_batch_count_and_resolution_cannot_bypass_daily_budget(self):
        with patch.object(config, 'AI_IMAGE_DAILY', 15):
            result = self.client.post('/api/product-images/jobs', json=self.payload(count=4, image_size='4K'))
            self.assertEqual(result.status_code, 429)
            self.submit.assert_not_awaited()
        job = self.create(count=4, image_size='4K')
        with db.conn() as c:
            row = c.execute('SELECT units,slots FROM ai_operations WHERE id=?', (job['id'],)).fetchone()
            self.assertEqual((row['units'], row['slots']), (16, 4))

    def test_access_gate_and_history_are_independent(self):
        job = self.create(count=1)
        self.allowed = False
        self.assertEqual(self.client.post("/api/product-images/jobs", json=self.payload()).status_code, 403)
        self.assertEqual(self.client.post("/api/product-images/prompt", json={"text": "test"}).status_code, 403)
        self.assertEqual(self.client.get("/api/product-images/jobs").status_code, 200)
        self.uid = "bob"
        self.assertEqual(self.client.get("/api/product-images/jobs").json(), [])
        self.assertEqual(self.client.get(f"/api/product-images/jobs/{job['id']}").status_code, 404)
        self.logged = False
        self.assertEqual(self.client.get("/api/product-images/jobs").status_code, 401)

    def test_restart_recovers_partial_results_and_archives_only_once(self):
        job = self.create()
        # 模拟应用重新初始化：进度只能从数据库恢复，不能依靠内存缓存。
        product.init_db()
        responses = [{"status": "succeeded", "results": [{"url": "https://provider/result.png"}]}, {"status": "failed"}]
        with patch.object(grsai, "query_image", AsyncMock(side_effect=responses)) as query, patch.object(grsai, "download_to_uploads", AsyncMock(return_value="/uploads/result.png")) as download:
            response = self.client.get(f"/api/product-images/jobs/{job['id']}").json()
            self.assertEqual(response["status"], "partial")
            self.assertEqual(response["items"][0]["results"], ["/uploads/result.png"])
            self.assertNotIn("provider_id", response["items"][0])
            self.client.get(f"/api/product-images/jobs/{job['id']}")
            self.assertEqual(query.await_count, 2)
            download.assert_awaited_once()
        with db.conn() as c:
            self.assertEqual(c.execute("SELECT user_id,ai FROM assets WHERE url='/uploads/result.png'").fetchone()["user_id"], "alice")
        self.assertEqual(self.submit.await_count, 2)

    def test_transient_query_failure_does_not_submit_again(self):
        job = self.create(count=1)
        with patch.object(grsai, "query_image", AsyncMock(side_effect=TimeoutError)):
            with self.assertLogs(product.log, level="ERROR"):
                result = self.client.get(f"/api/product-images/jobs/{job['id']}").json()
        self.assertEqual(result["status"], "running")
        self.assertIn("不会重新生图", result["items"][0]["error"])
        self.assertEqual(self.submit.await_count, 1)

    def test_interrupted_submission_expires_without_automatic_resubmission(self):
        job = self.create(count=1)
        with db.conn() as c:
            c.execute("UPDATE product_image_items SET status='submitting',provider_id=NULL,created_at=? WHERE job_id=?", (time.time() - 310, job["id"]))
        result = self.client.get(f"/api/product-images/jobs/{job['id']}").json()
        self.assertEqual(result["status"], "failed")
        self.assertEqual(self.submit.await_count, 1)
        self.create(request_key="new-fixture-request-key-02", count=1)

    def test_polish_validates_output_and_uses_product_instruction(self):
        with patch.object(grsai, "chat_json", AsyncMock(return_value={"prompt": "保留产品外形，借鉴场景自然侧光"})) as chat:
            result = self.client.post("/api/product-images/prompt", json={"text": "把产品放在窗边"})
            self.assertEqual(result.status_code, 200)
            self.assertIn("不把场景中的产品当作主体", chat.call_args.args[0])
        with patch.object(grsai, "chat_json", AsyncMock(return_value={"prompt": 123})):
            self.assertEqual(self.client.post("/api/product-images/prompt", json={"text": "产品图"}).status_code, 502)


if __name__ == "__main__":
    unittest.main()
