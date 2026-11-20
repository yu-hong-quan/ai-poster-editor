"""验证服务端防刷，包含绕过界面、跨账号共用 IP、并发抢额度和分块超大请求。"""
import asyncio
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import AsyncMock, patch

from fastapi import Depends, FastAPI, HTTPException
from fastapi.testclient import TestClient

from app import ai_guard as guard, auth, config, db, grsai


class AiGuardTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.old_path, self.old_pg = db.DB_PATH, db.IS_PG
        db.DB_PATH, db.IS_PG = Path(self.temp.name) / 'guard.db', False
        db.init_db()
        guard.init_db()
        original_current_user = auth.current_user
        self.patches = [patch.object(config, 'GRSAI_API_KEY', 'fixture-key'), patch.object(auth, 'ai_allowed', return_value=True), patch.object(auth, 'current_user', side_effect=lambda authorization: {'id': authorization or 'alice'}), patch.object(config, 'GRSAI_IMAGE_MODELS', ['fixture-model'])]
        for p in self.patches:
            p.start()
        app = FastAPI()
        app.dependency_overrides[original_current_user] = lambda: {'id': 'alice'}
        app.add_middleware(guard.AiBodyLimit)

        @app.post('/api/ai/text')
        async def text(user=Depends(auth.ai_user)):
            return {'ok': True}

        @app.get('/api/ai/poll')
        async def poll(user=Depends(auth.ai_user)):
            return {'ok': True}

        # 与线上旧生图功能共用实际处理函数，检查不能只给新工作台加限制。
        from app.main import ai_image, ai_image_result
        app.add_api_route('/api/ai/image', ai_image, methods=['POST'])
        app.add_api_route('/api/ai/image/{task_id}', ai_image_result, methods=['GET'])
        self.client = TestClient(app)

    def tearDown(self):
        self.client.close()
        for p in reversed(self.patches):
            p.stop()
        db.DB_PATH, db.IS_PG = self.old_path, self.old_pg
        self.temp.cleanup()

    def reserve(self, oid, uid='alice', kind='image', units=1, slots=1):
        with db.conn() as c:
            guard.lock(c)
            return guard.reserve(c, oid, uid, kind, units, slots)

    def test_paid_requests_rate_limited_but_polling_has_separate_budget(self):
        with patch.object(config, 'AI_USER_RPM', 2):
            self.assertEqual(self.client.post('/api/ai/text').status_code, 200)
            self.assertEqual(self.client.post('/api/ai/text').status_code, 200)
            blocked = self.client.post('/api/ai/text')
            self.assertEqual(blocked.status_code, 429)
            self.assertIn('retry-after', blocked.headers)
            for _ in range(4):
                self.assertEqual(self.client.get('/api/ai/poll').status_code, 200)
        with db.conn() as c:
            self.assertEqual(c.execute("SELECT SUM(units) FROM ai_operations WHERE kind='text'").fetchone()[0], 2)

    def test_ip_and_global_limits_cover_account_rotation(self):
        with patch.object(config, 'AI_IP_RPM', 2):
            guard.rate('alice', 'shared-ip')
            guard.rate('bob', 'shared-ip')
            with self.assertRaises(HTTPException) as blocked:
                guard.rate('eve', 'shared-ip')
            self.assertEqual(blocked.exception.status_code, 429)
        with patch.object(config, 'AI_GLOBAL_RPM', 2):
            with self.assertRaises(HTTPException):
                guard.rate('other', 'different-ip')

    def test_untrusted_forwarded_header_cannot_evade_ip_limit(self):
        with patch.object(config, 'AI_IP_RPM', 1):
            one = self.client.post('/api/ai/text', headers={'Authorization':'alice','X-Forwarded-For':'10.0.0.1'})
            two = self.client.post('/api/ai/text', headers={'Authorization':'bob','X-Forwarded-For':'10.0.0.2'})
            self.assertEqual(one.status_code, 200)
            self.assertEqual(two.status_code, 429)

    def test_daily_image_units_and_global_cap_persist_on_restart(self):
        self.assertEqual(guard.image_units('4K', 4), 16)
        with patch.object(config, 'AI_IMAGE_DAILY', 4), patch.object(config, 'AI_GLOBAL_IMAGE_DAILY', 5):
            self.reserve('a', units=4)
            guard.finish('a')
            guard.init_db()
            with self.assertRaises(HTTPException):
                self.reserve('b')
            self.reserve('c', uid='bob')
            with self.assertRaises(HTTPException):
                self.reserve('d', uid='eve')

    def test_atomic_concurrency_prevents_parallel_budget_overrun(self):
        def attempt(n):
            try:
                self.reserve(str(n))
                return True
            except HTTPException:
                return False
        with patch.object(config, 'AI_IMAGE_DAILY', 2), patch.object(config, 'AI_USER_IMAGE_CONCURRENCY', 10):
            with ThreadPoolExecutor(max_workers=6) as pool:
                accepted = list(pool.map(attempt, range(6)))
        self.assertEqual(sum(accepted), 2)

    def test_active_slots_release_without_refunding_daily_usage(self):
        with patch.object(config, 'AI_USER_IMAGE_CONCURRENCY', 2):
            self.reserve('a', slots=2)
            with self.assertRaises(HTTPException):
                self.reserve('b')
            guard.finish('a')
            self.reserve('c')
        with db.conn() as c:
            self.assertEqual(c.execute("SELECT SUM(units) FROM ai_operations").fetchone()[0], 2)

    def test_text_daily_limit_uses_real_dependency_and_releases_concurrency(self):
        with patch.object(config, 'AI_TEXT_DAILY', 1):
            self.assertEqual(self.client.post('/api/ai/text').status_code, 200)
            self.assertEqual(self.client.post('/api/ai/text').status_code, 429)
        with db.conn() as c:
            self.assertEqual(c.execute("SELECT status FROM ai_operations").fetchone()[0], 'done')

    def test_classic_image_endpoint_uses_durable_idempotency_and_same_budget(self):
        body = {'prompt': '产品摄影', 'model': 'fixture-model', 'imageSize': '4K', 'request_key': 'fixture-old-image-key-01'}
        with patch.object(grsai, 'submit_image', AsyncMock(return_value='upstream-fixture')) as submit:
            first = self.client.post('/api/ai/image', json=body)
            self.assertEqual(first.status_code, 200, first.text)
            guard.init_db()
            second = self.client.post('/api/ai/image', json=body)
            self.assertEqual(first.json()['id'], second.json()['id'])
            submit.assert_awaited_once()
            conflict = self.client.post('/api/ai/image', json={**body, 'prompt': 'different'})
            self.assertEqual(conflict.status_code, 409)
        oid = first.json()['id']
        with patch.object(grsai, 'query_image', AsyncMock(return_value={'status':'failed'})) as query:
            response = self.client.get('/api/ai/image/' + oid)
            self.assertEqual(response.json()['status'], 'failed')
            self.client.get('/api/ai/image/' + oid)
            query.assert_awaited_once()
        with db.conn() as c:
            row = c.execute('SELECT units,status FROM ai_operations WHERE id=?', (oid,)).fetchone()
            self.assertEqual(row['units'], 4)
            self.assertEqual(row['status'], 'done')

    def test_large_request_rejected_before_calling_ai(self):
        self.assertEqual(self.client.post('/api/ai/text', content=b'x' * 65537).status_code, 413)
        # 无 Content-Length 的分块请求也不能绕过大小限制。
        async def check():
            sent, chunks = [], iter([{'type':'http.request','body': b'a' * 40000,'more_body':True}, {'type':'http.request','body':b'b' * 40000,'more_body':False}])
            async def receive(): return next(chunks)
            async def send(message): sent.append(message)
            async def unreachable(*args): self.fail('超大请求不应进入业务接口')
            await guard.AiBodyLimit(unreachable)({'type':'http','method':'POST','path':'/api/ai/text'}, receive, send)
            self.assertEqual(sent[0]['status'], 413)
        asyncio.run(check())

    def test_reference_upload_cannot_fill_storage_without_daily_limit(self):
        with patch.object(config, 'UPLOAD_DAILY_MB', 1), patch.object(config, 'UPLOAD_GLOBAL_DAILY_MB', 2):
            guard.reserve_upload('alice', 1024 * 1024)
            with self.assertRaises(HTTPException):
                guard.reserve_upload('alice', 1)
            guard.reserve_upload('bob', 1024 * 1024)
            with self.assertRaises(HTTPException):
                guard.reserve_upload('eve', 1)


if __name__ == '__main__':
    unittest.main()
