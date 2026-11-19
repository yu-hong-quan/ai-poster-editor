"""独立管理边界：查看用户设计效果，仅编辑元信息，删除可恢复并记录审计。"""
import hashlib
import json
import secrets
import time
import uuid
from getpass import getpass
from typing import Literal

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request
from pydantic import BaseModel, Field

from . import auth, db
from . import admin_access as access

router = APIRouter(prefix="/api/admin", tags=["管理后台"])
SCHEMA = """
CREATE TABLE IF NOT EXISTS admin_users (
 id TEXT PRIMARY KEY, account TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
 created_at DOUBLE PRECISION NOT NULL
);
CREATE TABLE IF NOT EXISTS admin_sessions (
 token_hash TEXT PRIMARY KEY, admin_id TEXT NOT NULL, expires_at DOUBLE PRECISION NOT NULL
);
CREATE TABLE IF NOT EXISTS admin_audit_logs (
 id TEXT PRIMARY KEY, admin_id TEXT NOT NULL, action TEXT NOT NULL, target_id TEXT NOT NULL,
 reason TEXT NOT NULL, created_at DOUBLE PRECISION NOT NULL
);
CREATE TABLE IF NOT EXISTS admin_deleted_posters (
 id TEXT PRIMARY KEY, user_id TEXT, title TEXT NOT NULL, snapshot TEXT NOT NULL,
 deleted_at DOUBLE PRECISION NOT NULL, deleted_by TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_admin_trash_user ON admin_deleted_posters(user_id);
"""


def init_db():
    """仅增建管理表，不改动现有用户及作品结构，兼容 SQLite 和 PostgreSQL。"""
    with db.conn() as c:
        c.executescript(SCHEMA)
        access.init_schema(c)
        c.execute("DELETE FROM admin_sessions WHERE expires_at < ?", (time.time(),))


def digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


# 会话状态与角色权限由同一入口逐次验证。
current_admin = access.current_admin

Admin = Depends(current_admin)


def audit(c, admin: dict, action: str, target: str, reason: str):
    """与写操作使用同一事务；不记录作品正文、账号密码或登录令牌。"""
    c.execute("INSERT INTO admin_audit_logs VALUES (?,?,?,?,?,?)",
              (uuid.uuid4().hex, admin["id"], action, target, reason, time.time()))


def mask(value: str | None) -> str | None:
    if not value:
        return None
    if "@" in value:
        local, domain = value.split("@", 1)
        return local[:1] + "***@" + domain
    return value[:3] + "****" + value[-4:]


class LoginIn(BaseModel):
    account: str = Field(min_length=1, max_length=100)
    password: str = Field(min_length=1, max_length=64)


@router.post("/auth/login")
def login(body: LoginIn, request: Request):
    # 同时限制账号和请求来源，避免轮换账号绕过单一账号限流。
    keys = ["admin-account:" + body.account, "admin-ip:" + (request.client.host if request.client else "unknown")]
    for key in keys:
        auth.check_locked(key)
    with db.conn() as c:
        row = c.execute("SELECT * FROM admin_users WHERE account=?", (body.account,)).fetchone()
        if not row or row["status"] != "active" or not auth.verify_password(body.password, row["password_hash"]):
            for key in keys:
                auth.record_failure(key)
            raise HTTPException(401, "管理员账号或密码错误")
        info = access.describe(c, row)
        token = secrets.token_urlsafe(32)
        c.execute("INSERT INTO admin_sessions VALUES (?,?,?)", (digest(token), row["id"], time.time() + 8 * 3600))
    for key in keys:
        auth.clear_failures(key)
    return {"token": token, "admin": access.profile(info)}


@router.get("/auth/me")
def me(admin: dict = Admin):
    return access.profile(admin)


@router.post("/auth/logout")
def logout(authorization: str = Header(), admin: dict = Admin):
    with db.conn() as c:
        c.execute("DELETE FROM admin_sessions WHERE token_hash=?", (digest(authorization[7:]),))
    return {"ok": True}


@router.get("/users")
def users(keyword: str = "", page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100), admin: dict = access.require_permission('users:read')):
    pattern = "%" + keyword.lower() + "%"
    where = "LOWER(u.nickname) LIKE ? OR LOWER(u.id) LIKE ?"
    with db.conn() as c:
        total = c.execute(f"SELECT COUNT(*) FROM users u WHERE {where}", (pattern, pattern)).fetchone()[0]
        rows = c.execute(
            f"SELECT u.id,u.nickname,u.phone,u.email,u.created_at,u.last_login_at, "
            f"(SELECT COUNT(*) FROM posters p WHERE p.user_id=u.id) AS works FROM users u "
            f"WHERE {where} ORDER BY u.created_at DESC,u.id LIMIT ? OFFSET ?",
            (pattern, pattern, page_size, (page - 1) * page_size),
        ).fetchall()
    return {"items": [{**dict(r), "phone": mask(r["phone"]), "email": mask(r["email"])} for r in rows],
            "total": total, "page": page, "page_size": page_size}


@router.get("/dashboard")
def dashboard(admin: dict = access.require_permission('dashboard:read')):
    with db.conn() as c:
        counts = {key: c.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
                  for key, table in (("users", "users"), ("works", "posters"), ("templates", "templates"), ("assets", "assets"))}
    return {**counts, "recent": db.visit_stats()["recent"]}


@router.get("/templates")
def templates(keyword: str = "", user_id: str = "", page: int = Query(1, ge=1),
              page_size: int = Query(20, ge=1, le=100), admin: dict = access.require_permission('templates:read')):
    clauses, params = ["LOWER(t.title) LIKE ?"], ["%" + keyword.lower() + "%"]
    if user_id:
        clauses.append("t.user_id=?")
        params.append(user_id)
    where = " AND ".join(clauses)
    with db.conn() as c:
        total = c.execute(f"SELECT COUNT(*) FROM templates t WHERE {where}", params).fetchone()[0]
        rows = c.execute("SELECT t.id,t.user_id,t.title,t.thumbnail,t.category,t.doc_type,t.created_at,u.nickname AS owner "
                         f"FROM templates t LEFT JOIN users u ON u.id=t.user_id WHERE {where} "
                         "ORDER BY t.created_at DESC,t.id LIMIT ? OFFSET ?", (*params, page_size, (page - 1) * page_size)).fetchall()
    return {"items": [dict(r) for r in rows], "total": total, "page": page, "page_size": page_size}


@router.get("/templates/{tid}")
def template(tid: str, admin: dict = access.require_permission('templates:read')):
    with db.conn() as c:
        row = c.execute("SELECT * FROM templates WHERE id=?", (tid,)).fetchone()
        if not row:
            raise HTTPException(404, "模板不存在")
        audit(c, admin, "preview-template", tid, "查看用户模板效果")
    result = dict(row)
    result["data"] = json.loads(result["data"])
    return result


@router.get("/assets")
def assets(user_id: str = "", ai: bool | None = None, page: int = Query(1, ge=1),
           page_size: int = Query(20, ge=1, le=100), admin: dict = access.require_permission('assets:read')):
    clauses, params = ["1=1"], []
    if user_id:
        clauses.append("a.user_id=?")
        params.append(user_id)
    if ai is not None:
        clauses.append("a.ai=?")
        params.append(int(ai))
    where = " AND ".join(clauses)
    with db.conn() as c:
        total = c.execute(f"SELECT COUNT(*) FROM assets a WHERE {where}", params).fetchone()[0]
        rows = c.execute("SELECT a.url,a.user_id,a.ai,a.created_at,u.nickname AS owner FROM assets a "
                         f"LEFT JOIN users u ON u.id=a.user_id WHERE {where} "
                         "ORDER BY a.created_at DESC,a.url LIMIT ? OFFSET ?", (*params, page_size, (page - 1) * page_size)).fetchall()
    return {"items": [dict(r) for r in rows], "total": total, "page": page, "page_size": page_size}


@router.get("/folders")
def folders(user_id: str, admin: dict = access.require_permission('works:read', 'works:create', 'works:update')):
    with db.conn() as c:
        return [dict(r) for r in c.execute("SELECT id,name FROM folders WHERE user_id=? AND kind='poster' ORDER BY name", (user_id,))]


@router.get("/posters")
def posters(user_id: str = "", keyword: str = "", doc_type: Literal["", "poster", "ppt", "flowchart"] = "",
            page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100), admin: dict = access.require_permission('works:read')):
    clauses, params = ["LOWER(p.title) LIKE ?"], ["%" + keyword.lower() + "%"]
    if user_id:
        clauses.append("p.user_id=?")
        params.append(user_id)
    if doc_type:
        clauses.append("p.doc_type=?")
        params.append(doc_type)
    where = " AND ".join(clauses)
    with db.conn() as c:
        total = c.execute(f"SELECT COUNT(*) FROM posters p WHERE {where}", params).fetchone()[0]
        rows = c.execute(
            "SELECT p.id,p.user_id,p.title,p.thumbnail,p.doc_type,p.folder_id,p.updated_at,p.created_at,"
            "u.nickname AS owner,f.name AS folder_name FROM posters p LEFT JOIN users u ON u.id=p.user_id "
            f"LEFT JOIN folders f ON f.id=p.folder_id WHERE {where} ORDER BY p.updated_at DESC,p.id LIMIT ? OFFSET ?",
            (*params, page_size, (page - 1) * page_size),
        ).fetchall()
    return {"items": [dict(r) for r in rows], "total": total, "page": page, "page_size": page_size}


@router.get("/posters/{pid}")
def poster(pid: str, admin: dict = access.require_permission('works:read')):
    with db.conn() as c:
        row = c.execute("SELECT * FROM posters WHERE id=?", (pid,)).fetchone()
        if not row:
            raise HTTPException(404, "作品不存在")
        audit(c, admin, "preview", pid, "查看设计效果")
    result = dict(row)
    result["data"] = json.loads(result["data"])
    return result


class CreateIn(BaseModel):
    user_id: str
    title: str = Field(min_length=1, max_length=100)
    doc_type: Literal["poster", "ppt", "flowchart"] = "poster"
    folder_id: str | None = None


@router.post("/posters", status_code=201)
def create_poster(body: CreateIn, admin: dict = access.require_permission('works:create')):
    """只为指定用户新建空白作品，不复制或覆盖任何既有设计。"""
    title = body.title.strip()
    if not title:
        raise HTTPException(422, "作品名称不能为空")
    pid, now = uuid.uuid4().hex, time.time()
    data = {"version": 1, "type": body.doc_type, "pages": [{"id": uuid.uuid4().hex, "name": "第 1 页",
            "json": {"tag": "Frame", "width": 1920 if body.doc_type != "poster" else 1080,
                     "height": 1080 if body.doc_type != "poster" else 1920, "fill": "#ffffff", "children": []}}]}
    with db.conn() as c:
        if not c.execute("SELECT id FROM users WHERE id=?", (body.user_id,)).fetchone():
            raise HTTPException(404, "用户不存在")
        check_folder(c, body.user_id, body.folder_id)
        c.execute("INSERT INTO posters (id,user_id,title,data,thumbnail,doc_type,folder_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)",
                  (pid, body.user_id, title, json.dumps(data, ensure_ascii=False), None, body.doc_type, body.folder_id, now, now))
        audit(c, admin, "create", pid, "为指定用户新增空白作品")
    return {"id": pid}


def check_folder(c, user_id: str, folder_id: str | None):
    if folder_id and not c.execute("SELECT id FROM folders WHERE id=? AND user_id=? AND kind='poster'", (folder_id, user_id)).fetchone():
        raise HTTPException(422, "分组不属于该用户")


class MetadataIn(BaseModel):
    # 显式拒绝 data/thumbnail 等额外字段，确保管理修改无法触及设计内容。
    model_config = {"extra": "forbid"}
    title: str = Field(min_length=1, max_length=100)
    folder_id: str | None = None
    updated_at: float


@router.patch("/posters/{pid}")
def update_metadata(pid: str, body: MetadataIn, admin: dict = access.require_permission('works:update')):
    title = body.title.strip()
    if not title:
        raise HTTPException(422, "作品名称不能为空")
    with db.conn() as c:
        row = c.execute("SELECT * FROM posters WHERE id=?", (pid,)).fetchone()
        if not row:
            raise HTTPException(404, "作品不存在")
        check_folder(c, row["user_id"], body.folder_id)
        changed = c.execute("UPDATE posters SET title=?,folder_id=?,updated_at=? WHERE id=? AND updated_at=?",
                            (title, body.folder_id, time.time(), pid, body.updated_at)).rowcount
        if not changed:
            raise HTTPException(409, "作品已被更新，请刷新后重试")
        audit(c, admin, "metadata", pid, f"名称：{row['title']} → {title}；分组：{row['folder_id']} → {body.folder_id}")
    return {"ok": True}


class DeleteIn(BaseModel):
    reason: str = Field(min_length=2, max_length=200)
    updated_at: float


@router.delete("/posters/{pid}")
def delete_poster(pid: str, body: DeleteIn, admin: dict = access.require_permission('works:delete')):
    """将原记录完整移入回收站；素材不删除，分享撤销，恢复时不自动重新公开。"""
    if len(body.reason.strip()) < 2:
        raise HTTPException(422, "请填写至少两个字的删除原因")
    with db.conn() as c:
        row = c.execute("SELECT * FROM posters WHERE id=?", (pid,)).fetchone()
        if not row:
            raise HTTPException(404, "作品不存在")
        changed = c.execute("DELETE FROM posters WHERE id=? AND updated_at=?", (pid, body.updated_at)).rowcount
        if not changed:
            raise HTTPException(409, "作品已被更新，请刷新后重试")
        c.execute("INSERT INTO admin_deleted_posters VALUES (?,?,?,?,?,?)",
                  (pid, row["user_id"], row["title"], json.dumps(dict(row), ensure_ascii=False), time.time(), admin["id"]))
        c.execute("DELETE FROM shares WHERE poster_id=?", (pid,))
        audit(c, admin, "delete", pid, body.reason.strip())
    return {"ok": True}


@router.get("/trash")
def trash(user_id: str = "", page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100), admin: dict = access.require_permission('works:read')):
    where, params = ("WHERE t.user_id=?", [user_id]) if user_id else ("", [])
    with db.conn() as c:
        total = c.execute(f"SELECT COUNT(*) FROM admin_deleted_posters t {where}", params).fetchone()[0]
        rows = c.execute("SELECT t.id,t.user_id,t.title,t.deleted_at,u.nickname AS owner FROM admin_deleted_posters t "
                         f"LEFT JOIN users u ON u.id=t.user_id {where} ORDER BY t.deleted_at DESC,t.id LIMIT ? OFFSET ?",
                         (*params, page_size, (page - 1) * page_size)).fetchall()
    return {"items": [dict(r) for r in rows], "total": total, "page": page, "page_size": page_size}


@router.post("/trash/{pid}/restore")
def restore(pid: str, admin: dict = access.require_permission('works:restore')):
    with db.conn() as c:
        row = c.execute("SELECT snapshot FROM admin_deleted_posters WHERE id=?", (pid,)).fetchone()
        if not row:
            raise HTTPException(404, "回收站记录不存在")
        data = json.loads(row["snapshot"])
        if not c.execute("SELECT id FROM users WHERE id=?", (data["user_id"],)).fetchone():
            raise HTTPException(409, "原用户不存在，无法恢复")
        if c.execute("SELECT id FROM posters WHERE id=?", (pid,)).fetchone():
            raise HTTPException(409, "已存在同编号作品，无法覆盖恢复")
        folder = data.get("folder_id")
        if folder and not c.execute("SELECT id FROM folders WHERE id=? AND user_id=? AND kind='poster'", (folder, data["user_id"])).fetchone():
            data["folder_id"] = None
        fields = ("id", "user_id", "title", "data", "thumbnail", "doc_type", "folder_id", "created_at", "updated_at")
        c.execute(f"INSERT INTO posters ({','.join(fields)}) VALUES ({','.join('?' for _ in fields)})", tuple(data.get(k) for k in fields))
        c.execute("DELETE FROM admin_deleted_posters WHERE id=?", (pid,))
        audit(c, admin, "restore", pid, "恢复原作品，原分享链接保持撤销")
    return {"ok": True}


def bootstrap():
    """显式命令初始化管理员；密码通过终端隐藏输入，不放进命令行或代码。"""
    db.init_db()
    init_db()
    account = input("管理员账号：").strip()
    if not 3 <= len(account) <= 100:
        raise SystemExit("账号长度需为 3～100 位")
    password = getpass("管理员密码（8～32 位，含字母和数字）：")
    if problem := auth.password_problem(password):
        raise SystemExit(problem)
    if getpass("再次输入密码：") != password:
        raise SystemExit("两次密码不一致")
    with db.conn() as c:
        if c.execute("SELECT id FROM admin_users WHERE account=?", (account,)).fetchone():
            raise SystemExit("管理员已存在，不覆盖现有账号")
        c.execute("INSERT INTO admin_users (id,account,password_hash,created_at,is_superuser,status,nickname) VALUES (?,?,?,?,1,'active',?)", (uuid.uuid4().hex, account, auth.hash_password(password), time.time(), account))
    print("管理员创建成功")


if __name__ == "__main__":
    bootstrap()
