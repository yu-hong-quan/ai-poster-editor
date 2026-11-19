"""仅用临时 SQLite 验证后台边界，不连接项目配置中的真实数据库。"""
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from app import admin, auth, db


class AdminTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.old_path, self.old_pg = db.DB_PATH, db.IS_PG
        db.DB_PATH, db.IS_PG = Path(self.temp.name) / "test.db", False
        db.init_db()
        admin.init_db()
        with db.conn() as c:
            c.execute("INSERT INTO admin_users (id,account,password_hash,created_at,is_superuser) VALUES (?,?,?,?,1)", ("test-admin", "test-admin", auth.hash_password("FixtureOnly123"), time.time()))
        self.user = db.create_user("email", "fixture@example.invalid", auth.hash_password("FixtureOnly123"), "测试创作者")
        self.other = db.create_user("email", "other@example.invalid", auth.hash_password("FixtureOnly123"), "另一用户")
        self.doc = {"version": 1, "type": "ppt", "pages": [
            {"id": "page-1", "name": "第一页", "json": {"tag": "Frame", "width": 1920, "height": 1080, "fill": "#ffffff", "children": [{"tag": "Text", "text": "原始设计内容", "x": 100, "y": 100}]}},
            {"id": "page-2", "name": "第二页", "json": {"tag": "Frame", "width": 1920, "height": 1080, "children": []}},
        ], "master": [{"tag": "Text", "text": "母版"}]}
        self.poster = db.create_poster(self.user["id"], "测试设计", self.doc, None)
        app = FastAPI()
        app.include_router(admin.router)
        self.client = TestClient(app)
        response = self.client.post("/api/admin/auth/login", json={"account": "test-admin", "password": "FixtureOnly123"})
        self.assertEqual(response.status_code, 200)
        self.headers = {"Authorization": "Bearer " + response.json()["token"]}

    def tearDown(self):
        self.client.close()
        db.DB_PATH, db.IS_PG = self.old_path, self.old_pg
        self.temp.cleanup()

    def test_authorization_and_logout(self):
        self.assertEqual(self.client.get("/api/admin/users").status_code, 401)
        user_token = auth.issue_token(self.user["id"])
        self.assertEqual(self.client.get("/api/admin/users", headers={"Authorization": "Bearer " + user_token}).status_code, 401)
        self.assertEqual(self.client.post("/api/admin/auth/logout", headers=self.headers).status_code, 200)
        self.assertEqual(self.client.get("/api/admin/users", headers=self.headers).status_code, 401)

    def test_user_scope_mask_and_preview(self):
        response = self.client.get("/api/admin/users", headers=self.headers).json()
        self.assertEqual(response["total"], 2)
        self.assertNotIn("password_hash", response["items"][0])
        self.assertIn("***", response["items"][0]["email"])
        response = self.client.get("/api/admin/posters", params={"user_id": self.other["id"]}, headers=self.headers)
        self.assertEqual(response.json()["total"], 0)
        response = self.client.get("/api/admin/posters/" + self.poster["id"], headers=self.headers)
        self.assertEqual(response.json()["data"], self.doc)
        self.assertEqual(len(response.json()["data"]["pages"]), 2)
        self.assertEqual(self.client.get("/api/admin/posters?page_size=101", headers=self.headers).status_code, 422)

    def test_metadata_never_changes_design_and_rejects_stale_update(self):
        url = "/api/admin/posters/" + self.poster["id"]
        payload = {"title": "修改后的名称", "folder_id": None, "updated_at": self.poster["updated_at"]}
        self.assertEqual(self.client.patch(url, json={**payload, "data": {}}, headers=self.headers).status_code, 422)
        self.assertEqual(self.client.patch(url, json=payload, headers=self.headers).status_code, 200)
        self.assertEqual(db.get_poster(self.user["id"], self.poster["id"])["data"], self.doc)
        self.assertEqual(self.client.patch(url, json=payload, headers=self.headers).status_code, 409)

    def test_folder_ownership(self):
        folder = db.create_folder(self.other["id"], "poster", "他人的分组")
        payload = {"title": "不应修改", "folder_id": folder["id"], "updated_at": self.poster["updated_at"]}
        self.assertEqual(self.client.patch("/api/admin/posters/" + self.poster["id"], json=payload, headers=self.headers).status_code, 422)
        self.assertEqual(db.get_poster(self.user["id"], self.poster["id"])["title"], "测试设计")

    def test_recoverable_delete_preserves_design_and_revokes_share(self):
        pid = self.poster["id"]
        db.create_share(self.user["id"], pid, "fixture-share-token")
        url = "/api/admin/posters/" + pid
        response = self.client.request("DELETE", url, json={"reason": "测试删除", "updated_at": self.poster["updated_at"]}, headers=self.headers)
        self.assertEqual(response.status_code, 200)
        self.assertIsNone(db.get_poster(self.user["id"], pid))
        self.assertEqual(self.client.get("/api/admin/trash", headers=self.headers).json()["total"], 1)
        self.assertEqual(self.client.post(f"/api/admin/trash/{pid}/restore", headers=self.headers).status_code, 200)
        self.assertEqual(db.get_poster(self.user["id"], pid), self.poster)
        self.assertIsNone(db.get_share(self.user["id"], pid))

    def test_create_blank_and_atomic_audit(self):
        payload = {"user_id": self.user["id"], "title": "新建空白作品", "doc_type": "flowchart"}
        response = self.client.post("/api/admin/posters", json=payload, headers=self.headers)
        self.assertEqual(response.status_code, 201)
        created = db.get_poster(self.user["id"], response.json()["id"])
        self.assertEqual(created["data"]["type"], "flowchart")
        self.assertEqual(created["data"]["pages"][0]["json"]["children"], [])
        # 审计失败必须同时回滚元信息修改，避免发生无审计写入。
        with patch.object(admin, "audit", side_effect=RuntimeError("模拟审计失败")):
            with self.assertRaises(RuntimeError):
                self.client.patch("/api/admin/posters/" + self.poster["id"], json={"title": "不应写入", "updated_at": self.poster["updated_at"]}, headers=self.headers)
        self.assertEqual(db.get_poster(self.user["id"], self.poster["id"])["title"], "测试设计")

    def test_template_and_asset_real_queries(self):
        record = db.create_template(self.user["id"], "用户设计模板", "个人分类", self.doc, None)
        db.add_asset(self.user["id"], "/uploads/fixture-only.png", True)
        result = self.client.get("/api/admin/templates", params={"user_id": self.user["id"]}, headers=self.headers).json()
        self.assertEqual(result["total"], 1)
        self.assertNotIn("data", result["items"][0])
        result = self.client.get("/api/admin/templates/" + record["id"], headers=self.headers).json()
        self.assertEqual(result["data"], self.doc)
        result = self.client.get("/api/admin/assets?ai=true", headers=self.headers).json()
        self.assertEqual(result["total"], 1)
        self.assertEqual(result["items"][0]["url"], "/uploads/fixture-only.png")
        self.assertEqual(self.client.get("/api/admin/assets?ai=false", headers=self.headers).json()["total"], 0)


if __name__ == "__main__":
    unittest.main()
