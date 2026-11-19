"""验证双前端同域部署的路由边界，不读取真实数据库或构建产物。"""
import tempfile
import unittest
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

from app.frontend import mount_frontends


class FrontendTests(unittest.TestCase):
    def test_admin_assets_and_api_are_not_shadowed_by_platform(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            for name, marker in (("web", "platform-page"), ("admin-web", "admin-page")):
                dist = root / name / "dist"
                (dist / "assets").mkdir(parents=True)
                (dist / "index.html").write_text(marker, encoding="utf-8")
                (dist / "assets" / "index.js").write_text(marker + "-script", encoding="utf-8")
            app = FastAPI()

            @app.get("/api/admin/auth/me")
            def me():
                raise HTTPException(401, "请先登录管理后台")

            mount_frontends(app, root)
            with TestClient(app) as client:
                self.assertEqual(client.get("/").text, "platform-page")
                self.assertEqual(client.get("/admin/").text, "admin-page")
                self.assertEqual(client.get("/admin").text, "admin-page")
                self.assertEqual(client.get("/admin/assets/index.js").text, "admin-page-script")
                self.assertEqual(client.get("/assets/index.js").text, "platform-page-script")
                self.assertEqual(client.get("/api/admin/auth/me").status_code, 401)
                self.assertEqual(client.get("/admin/assets/missing.js").status_code, 404)

    def test_unbuilt_frontends_do_not_prevent_development_startup(self):
        with tempfile.TemporaryDirectory() as directory:
            app = FastAPI()
            mount_frontends(app, Path(directory))
            with TestClient(app) as client:
                self.assertEqual(client.get("/admin/").status_code, 404)


if __name__ == "__main__":
    unittest.main()
