"""在临时数据库验证真实 RBAC 和管理 CRUD，不写入本地或线上业务数据。"""
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import admin, admin_access as access, admin_system, auth, db


class AccessTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.old_path, self.old_pg = db.DB_PATH, db.IS_PG
        db.DB_PATH, db.IS_PG = Path(self.temp.name) / "rbac.db", False
        db.init_db()
        # 模拟线上已有的旧版超管，在升级时应保留权限，后续新增账号不再自动提升。
        with db.conn() as c:
            c.executescript(admin.SCHEMA)
            c.execute("INSERT INTO admin_users VALUES (?,?,?,?)", ("root", "fixture-root", auth.hash_password("FixtureOnly123"), time.time()))
        admin.init_db()
        app = FastAPI()
        app.include_router(admin.router)
        app.include_router(admin_system.router)
        self.client = TestClient(app)
        self.root = self.login("fixture-root")

    def tearDown(self):
        self.client.close()
        db.DB_PATH, db.IS_PG = self.old_path, self.old_pg
        self.temp.cleanup()

    def login(self, account):
        response = self.client.post("/api/admin/auth/login", json={"account": account, "password": "FixtureOnly123"})
        self.assertEqual(response.status_code, 200, response.text)
        return {"Authorization": "Bearer " + response.json()["token"]}

    def create(self, kind, payload, headers=None):
        response = self.client.post("/api/admin/system/" + kind, json=payload, headers=headers or self.root)
        self.assertEqual(response.status_code, 201, response.text)
        return response.json()["id"]

    def role(self, code, permission_ids):
        return self.create("roles", {"code": code, "name": code, "permission_ids": permission_ids})

    def account(self, name, roles):
        rid = self.create("admins", {"account": name, "nickname": name, "password": "FixtureOnly123", "role_ids": roles})
        return rid, self.login(name)

    def test_upgrade_is_idempotent_and_new_users_are_not_superusers(self):
        self.assertTrue(self.client.get("/api/admin/auth/me", headers=self.root).json()["is_superuser"])
        rid, headers = self.account("ordinary", [])
        admin.init_db()
        result = self.client.get("/api/admin/auth/me", headers=headers).json()
        self.assertFalse(result["is_superuser"])
        self.assertEqual(result["permissions"], [])
        self.assertEqual(result["menus"], [])
        with db.conn() as c:
            self.assertEqual(c.execute("SELECT is_superuser FROM admin_users WHERE id=?", (rid,)).fetchone()[0], 0)

    def test_read_only_role_cannot_call_write_or_unrelated_apis(self):
        role = self.role("reader", ["works:read"])
        _rid, headers = self.account("reader-admin", [role])
        profile = self.client.get("/api/admin/auth/me", headers=headers).json()
        self.assertEqual([m["route"] for m in profile["menus"]], ["works"])
        self.assertEqual(self.client.get("/api/admin/posters", headers=headers).status_code, 200)
        self.assertEqual(self.client.get("/api/admin/users", headers=headers).status_code, 403)
        self.assertEqual(self.client.get("/api/admin/templates", headers=headers).status_code, 403)
        self.assertEqual(self.client.post("/api/admin/posters", json={"title": "无权限", "user_id": "none"}, headers=headers).status_code, 403)
        self.assertEqual(self.client.patch("/api/admin/posters/none", json={"title": "无权限", "updated_at": 1}, headers=headers).status_code, 403)
        self.assertEqual(self.client.request("DELETE", "/api/admin/posters/none", json={"reason": "测试", "updated_at": 1}, headers=headers).status_code, 403)
        self.assertEqual(self.client.get("/api/admin/system/admins", headers=headers).status_code, 403)

    def test_role_changes_and_permission_disabling_apply_to_existing_session(self):
        role = self.role("live-reader", ["works:read"])
        _rid, headers = self.account("live-account", [role])
        url = "/api/admin/system/roles/" + role
        response = self.client.patch(url, json={"code": "live-reader", "name": "reader", "permission_ids": []}, headers=self.root)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.client.get("/api/admin/posters", headers=headers).status_code, 403)
        self.client.patch(url, json={"code": "live-reader", "name": "reader", "permission_ids": ["works:read"]}, headers=self.root)
        self.assertEqual(self.client.get("/api/admin/posters", headers=headers).status_code, 200)
        response = self.client.patch("/api/admin/system/permissions/works:read", json={"code": "works:read", "name": "查看作品", "module": "作品", "status": "disabled"}, headers=self.root)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.client.get("/api/admin/posters", headers=headers).status_code, 403)

    def test_disabled_account_and_password_reset_revoke_sessions(self):
        rid, headers = self.account("disabled-account", [])
        url = "/api/admin/system/admins/" + rid
        response = self.client.patch(url, json={"account": "disabled-account", "status": "disabled"}, headers=self.root)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.client.get("/api/admin/auth/me", headers=headers).status_code, 401)
        self.assertEqual(self.client.post("/api/admin/auth/login", json={"account": "disabled-account", "password": "FixtureOnly123"}).status_code, 401)
        self.client.patch(url, json={"account": "disabled-account", "status": "active"}, headers=self.root)
        headers = self.login("disabled-account")
        response = self.client.patch(url, json={"account": "disabled-account", "password": "UpdatedFixture456"}, headers=self.root)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.client.get("/api/admin/auth/me", headers=headers).status_code, 401)

    def test_authorization_manager_cannot_escalate_or_modify_superuser(self):
        role = self.role("limited-manager", ["system:roles:read", "system:roles:write", "system:admins:read", "system:admins:write"])
        rid, headers = self.account("limited-account", [role])
        powerful = self.role("powerful", ["works:delete"])
        response = self.client.post("/api/admin/system/roles", json={"name": "越权角色", "code": "elevate", "permission_ids": ["works:delete"]}, headers=headers)
        self.assertEqual(response.status_code, 403)
        response = self.client.patch("/api/admin/system/admins/" + rid, json={"account": "limited-account", "role_ids": [powerful]}, headers=headers)
        self.assertEqual(response.status_code, 403)
        self.assertEqual(self.client.patch("/api/admin/system/admins/root", json={"account": "fixture-root", "password": "ResetRoot123"}, headers=headers).status_code, 403)
        self.assertEqual(self.client.delete("/api/admin/system/roles/" + powerful, headers=headers).status_code, 403)
        self.assertEqual(self.client.post("/api/admin/system/admins", json={"account": "fake-super", "password": "FixtureOnly123", "is_superuser": True}, headers=self.root).status_code, 422)

    def test_superuser_and_references_are_protected(self):
        self.assertEqual(self.client.delete("/api/admin/system/admins/root", headers=self.root).status_code, 409)
        self.assertEqual(self.client.patch("/api/admin/system/admins/root", json={"account": "fixture-root", "status": "disabled"}, headers=self.root).status_code, 409)
        role = self.role("assigned", [])
        self.account("assigned-account", [role])
        self.assertEqual(self.client.delete("/api/admin/system/roles/" + role, headers=self.root).status_code, 409)
        self.assertEqual(self.client.delete("/api/admin/system/permissions/works:read", headers=self.root).status_code, 409)
        self.assertEqual(self.client.delete("/api/admin/system/menus/menus", headers=self.root).status_code, 409)

    def test_custom_permission_role_and_admin_crud_without_secret_leak(self):
        pid = self.create("permissions", {"code": "custom:read", "name": "自定义权限", "module": "测试模块"})
        rid = self.role("custom-role", [pid])
        aid, _headers = self.account("custom-account", [rid])
        response = self.client.get("/api/admin/system/admins", headers=self.root)
        self.assertNotIn("password", response.text)
        self.assertNotIn("FixtureOnly123", response.text)
        self.assertEqual(self.client.delete("/api/admin/system/permissions/" + pid, headers=self.root).status_code, 409)
        self.assertEqual(self.client.delete("/api/admin/system/admins/" + aid, headers=self.root).status_code, 200)
        self.assertEqual(self.client.delete("/api/admin/system/roles/" + rid, headers=self.root).status_code, 200)
        self.assertEqual(self.client.delete("/api/admin/system/permissions/" + pid, headers=self.root).status_code, 200)

    def test_menu_hierarchy_visibility_and_cycle_validation(self):
        mid = self.create("menus", {"name": "新目录", "route": None, "icon": "Setting"})
        child = self.create("menus", {"name": "目录内作品", "parent_id": mid, "route": "works", "permission_code": "works:read"})
        response = self.client.patch("/api/admin/system/menus/" + mid, json={"name": "循环", "parent_id": mid}, headers=self.root)
        self.assertEqual(response.status_code, 422)
        self.assertEqual(self.client.delete("/api/admin/system/menus/" + mid, headers=self.root).status_code, 409)
        self.client.patch("/api/admin/system/menus/" + mid, json={"name": "停用目录", "status": "disabled"}, headers=self.root)
        self.assertEqual(self.client.patch("/api/admin/system/menus/system", json={"name": "系统管理", "parent_id": mid}, headers=self.root).status_code, 409)
        ids = [m["id"] for m in self.client.get("/api/admin/auth/me", headers=self.root).json()["menus"]]
        self.assertNotIn(child, ids)
        self.assertEqual(self.client.patch("/api/admin/system/menus/menus", json={"name": "菜单管理", "route": "menus", "permission_code": "system:menus:read", "status": "disabled"}, headers=self.root).status_code, 409)
        self.assertEqual(self.client.delete("/api/admin/system/menus/" + child, headers=self.root).status_code, 200)
        self.assertEqual(self.client.delete("/api/admin/system/menus/" + mid, headers=self.root).status_code, 200)

    def test_system_change_rolls_back_if_audit_fails(self):
        with patch.object(access, "audit", side_effect=RuntimeError("audit failed")):
            with self.assertRaises(RuntimeError):
                self.client.post("/api/admin/system/roles", json={"code": "rollback", "name": "回滚角色"}, headers=self.root)
        with db.conn() as c:
            self.assertIsNone(c.execute("SELECT id FROM admin_roles WHERE code='rollback'").fetchone())


if __name__ == "__main__":
    unittest.main()
