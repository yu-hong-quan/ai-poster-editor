"""后台 RBAC：身份状态、有效权限、菜单及幂等迁移，独立于设计业务。"""
import hashlib
import time
import uuid

from fastapi import Depends, Header, HTTPException

from . import db

PERMISSIONS = (
    ("dashboard:read", "查看运营概览", "运营概览"),
    ("users:read", "查看平台用户", "平台用户"),
    ("works:read", "查看作品与设计效果", "作品管理"),
    ("works:create", "新增空白作品", "作品管理"),
    ("works:update", "修改作品信息", "作品管理"),
    ("works:delete", "删除作品", "作品管理"),
    ("works:restore", "恢复作品", "作品管理"),
    ("templates:read", "查看用户模板", "模板管理"),
    ("assets:read", "查看用户素材", "素材管理"),
    *((f"system:{kind}:{action}", f"{verb}{name}", "系统管理")
      for kind, name in (("menus", "菜单"), ("admins", "后台用户"), ("roles", "角色"), ("permissions", "权限"))
      for action, verb in (("read", "查看"), ("write", "管理"))),
)

ROUTES = {
    "overview": ("运营概览", "DataAnalysis", "dashboard:read"),
    "users": ("用户管理", "User", "users:read"),
    "works": ("作品管理", "Picture", "works:read"),
    "templates": ("模板管理", "Files", "templates:read"),
    "assets": ("素材管理", "FolderOpened", "assets:read"),
    "menus": ("菜单管理", "Menu", "system:menus:read"),
    "admins": ("后台用户管理", "UserFilled", "system:admins:read"),
    "roles": ("角色管理", "Avatar", "system:roles:read"),
    "permissions": ("权限管理", "Key", "system:permissions:read"),
}
ICONS = ["DataAnalysis", "User", "Picture", "Files", "FolderOpened", "Menu", "UserFilled", "Avatar", "Key", "Setting"]

SCHEMA = """
CREATE TABLE IF NOT EXISTS admin_roles (
 id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
 description TEXT NOT NULL, status TEXT NOT NULL, created_at DOUBLE PRECISION NOT NULL
);
CREATE TABLE IF NOT EXISTS admin_permissions (
 id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, module TEXT NOT NULL,
 description TEXT NOT NULL, status TEXT NOT NULL, builtin INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS admin_user_roles (
 admin_id TEXT NOT NULL, role_id TEXT NOT NULL, PRIMARY KEY(admin_id,role_id)
);
CREATE TABLE IF NOT EXISTS admin_role_permissions (
 role_id TEXT NOT NULL, permission_id TEXT NOT NULL, PRIMARY KEY(role_id,permission_id)
);
CREATE TABLE IF NOT EXISTS admin_menus (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, parent_id TEXT, route TEXT, icon TEXT NOT NULL,
 permission_code TEXT NOT NULL, sort_order INTEGER NOT NULL, status TEXT NOT NULL,
 builtin INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS admin_security_lock (id TEXT PRIMARY KEY);
CREATE INDEX IF NOT EXISTS idx_admin_user_role ON admin_user_roles(role_id);
CREATE INDEX IF NOT EXISTS idx_admin_role_permission ON admin_role_permissions(permission_id);
"""


def init_schema(c):
    """旧版所有管理员本来拥有全站权限，仅首次迁移时保留其超管身份，后续账号默认普通管理员。"""
    columns = db._cols(c, "admin_users")
    if "is_superuser" not in columns:
        c.execute("ALTER TABLE admin_users ADD COLUMN is_superuser INTEGER NOT NULL DEFAULT 0")
        c.execute("UPDATE admin_users SET is_superuser=1")
    if "status" not in columns:
        c.execute("ALTER TABLE admin_users ADD COLUMN status TEXT NOT NULL DEFAULT 'active'")
    if "nickname" not in columns:
        c.execute("ALTER TABLE admin_users ADD COLUMN nickname TEXT NOT NULL DEFAULT ''")
    c.executescript(SCHEMA)
    c.execute("INSERT INTO admin_security_lock(id) VALUES ('rbac') ON CONFLICT(id) DO NOTHING")
    for code, name, module in PERMISSIONS:
        c.execute("INSERT INTO admin_permissions (id,code,name,module,description,status,builtin) "
                  "VALUES (?,?,?,?,?,'active',1) ON CONFLICT(id) DO NOTHING", (code, code, name, module, ""))
    c.execute("INSERT INTO admin_menus VALUES ('system','系统管理',NULL,NULL,'Setting','',60,'active',1) ON CONFLICT(id) DO NOTHING")
    for order, (route, (name, icon, code)) in enumerate(ROUTES.items()):
        c.execute("INSERT INTO admin_menus VALUES (?,?,?,?,?,?,?,'active',1) ON CONFLICT(id) DO NOTHING",
                  (route, name, "system" if route in ("menus", "admins", "roles", "permissions") else None, route, icon, code, order * 10))


def lock_writes(c):
    """串行化授权变更及最后一位超管检查，防止并发操作共同删除全部超管。"""
    c.execute("UPDATE admin_security_lock SET id=id WHERE id='rbac'")


def audit(c, actor: dict, action: str, target: str, reason: str):
    """日志与管理变更同事务，不记录密码、令牌或作品正文。"""
    c.execute("INSERT INTO admin_audit_logs VALUES (?,?,?,?,?,?)",
              (uuid.uuid4().hex, actor["id"], action, target, reason, time.time()))


def describe(c, row) -> dict:
    """按启用角色与启用权限求并集，超管身份独立于可编辑的角色名称。"""
    info = {key: row[key] for key in ("id", "account", "nickname")}
    info["is_superuser"] = bool(row["is_superuser"])
    if info["is_superuser"]:
        permissions = c.execute("SELECT code FROM admin_permissions WHERE status='active'").fetchall()
    else:
        permissions = c.execute(
            "SELECT DISTINCT p.code FROM admin_permissions p JOIN admin_role_permissions rp ON rp.permission_id=p.id "
            "JOIN admin_roles r ON r.id=rp.role_id JOIN admin_user_roles ur ON ur.role_id=r.id "
            "WHERE ur.admin_id=? AND r.status='active' AND p.status='active'", (info["id"],)).fetchall()
    info["permissions"] = sorted(r[0] for r in permissions)
    return info


def current_admin(authorization: str | None = Header(default=None)) -> dict:
    """每个请求重新读取账号状态与角色权限；禁用或撤销授权立即生效。"""
    token = authorization[7:] if authorization and authorization.startswith("Bearer ") else ""
    with db.conn() as c:
        row = c.execute("SELECT a.* FROM admin_users a JOIN admin_sessions s ON s.admin_id=a.id "
                        "WHERE s.token_hash=? AND s.expires_at>? AND a.status='active'",
                        (hashlib.sha256(token.encode()).hexdigest(), time.time())).fetchone()
        if not row:
            raise HTTPException(401, "请先登录管理后台")
        return describe(c, row)


def allowed(actor: dict, code: str) -> bool:
    return bool(actor["is_superuser"] or code in actor["permissions"])


def require_permission(*codes: str):
    """支持多个权限任选其一，避免前端隐藏按钮成为唯一鉴权手段。"""
    def dependency(actor: dict = Depends(current_admin)):
        if not any(allowed(actor, code) for code in codes):
            raise HTTPException(403, "当前管理员没有操作权限")
        return actor
    return Depends(dependency)


def profile(actor: dict) -> dict:
    """只下发可见页面及其父目录；停用或无授权的菜单不出现在导航中。"""
    with db.conn() as c:
        rows = [dict(r) for r in c.execute("SELECT * FROM admin_menus WHERE status='active' ORDER BY sort_order,id")]
    lookup = {r["id"]: r for r in rows}
    selected = set()
    for row in rows:
        if not row["route"] or not allowed(actor, row["permission_code"]):
            continue
        ancestors, parent = [], row["parent_id"]
        while parent and parent in lookup and parent not in ancestors:
            ancestors.append(parent)
            parent = lookup[parent]["parent_id"]
        if parent:
            continue
        selected.update([row["id"], *ancestors])
    return {**actor, "menus": [r for r in rows if r["id"] in selected]}
