"""后台用户、角色、权限与菜单管理；限制授权范围并保护超管与引用关系。"""
import time
import uuid
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, ValidationError

from . import admin_access as access, auth, db

router = APIRouter(prefix="/api/admin/system", tags=["后台系统管理"])
Kind = Literal["admins", "roles", "permissions", "menus"]
TABLES = {"admins": "admin_users", "roles": "admin_roles", "permissions": "admin_permissions", "menus": "admin_menus"}
READ = access.require_permission(*(f"system:{kind}:read" for kind in TABLES))
AUTH = Depends(access.current_admin)


class Input(BaseModel):
    model_config = {"extra": "forbid"}


class AdminInput(Input):
    account: str = Field(min_length=3, max_length=100)
    nickname: str = Field(default="", max_length=40)
    status: Literal["active", "disabled"] = "active"
    password: str = Field(default="", max_length=32)
    role_ids: list[str] = Field(default_factory=list, max_length=100)


class RoleInput(Input):
    code: str = Field(min_length=2, max_length=100, pattern=r"^[A-Za-z][A-Za-z0-9:_-]+$")
    name: str = Field(min_length=1, max_length=50)
    description: str = Field(default="", max_length=300)
    status: Literal["active", "disabled"] = "active"
    permission_ids: list[str] = Field(default_factory=list, max_length=1000)


class PermissionInput(Input):
    code: str = Field(min_length=2, max_length=100, pattern=r"^[A-Za-z][A-Za-z0-9:_-]+$")
    name: str = Field(min_length=1, max_length=50)
    module: str = Field(min_length=1, max_length=50)
    description: str = Field(default="", max_length=300)
    status: Literal["active", "disabled"] = "active"


class MenuInput(Input):
    name: str = Field(min_length=1, max_length=50)
    parent_id: str | None = None
    route: str | None = None
    icon: str = "Menu"
    permission_code: str = Field(default="", max_length=100)
    sort_order: int = Field(default=0, ge=0, le=100000)
    status: Literal["active", "disabled"] = "active"


def check_access(actor: dict, kind: str, action: str):
    if not access.allowed(actor, f"system:{kind}:{action}"):
        raise HTTPException(403, "当前管理员没有操作权限")


def role_permissions(c, ids: list[str]) -> set[str]:
    """校验角色引用并返回其权限范围，用于阻止间接越权授权。"""
    result = set()
    for rid in set(ids):
        if not c.execute("SELECT id FROM admin_roles WHERE id=?", (rid,)).fetchone():
            raise HTTPException(422, "所选角色不存在，请刷新后重试")
        result.update(r[0] for r in c.execute("SELECT p.code FROM admin_permissions p JOIN admin_role_permissions rp ON rp.permission_id=p.id WHERE rp.role_id=?", (rid,)))
    return result


def ensure_grant(actor: dict, codes: set[str]):
    # 普通授权管理员只能在自己已拥有的权限范围内分配，不能通过角色配置提升自身权限。
    if not actor["is_superuser"] and not codes.issubset(set(actor["permissions"])):
        raise HTTPException(403, "不能分配或修改超出自身授权范围的权限")


def serialize(c, kind: str, row) -> dict:
    """列表只返回可编辑的管理信息与关联 ID，绝不回传密码哈希。"""
    record = dict(row)
    if kind == "admins":
        record.pop("password_hash", None)
        record["is_superuser"] = bool(record["is_superuser"])
        record["role_ids"] = [r[0] for r in c.execute("SELECT role_id FROM admin_user_roles WHERE admin_id=?", (record["id"],))]
    if kind == "roles":
        record["permission_ids"] = [r[0] for r in c.execute("SELECT permission_id FROM admin_role_permissions WHERE role_id=?", (record["id"],))]
    return record


@router.get("/catalog")
def catalog(actor: dict = READ):
    """向系统管理表单提供角色、权限与页面白名单，普通业务用户不可读取。"""
    with db.conn() as c:
        roles = [serialize(c, "roles", r) for r in c.execute("SELECT * FROM admin_roles ORDER BY name")]
        permissions = [dict(r) for r in c.execute("SELECT * FROM admin_permissions ORDER BY module,code")]
        menus = [dict(r) for r in c.execute("SELECT * FROM admin_menus ORDER BY sort_order,id")]
    return {"roles": roles, "permissions": permissions, "menus": menus,
            "routes": [{"route": key, "name": value[0], "permission_code": value[2]} for key, value in access.ROUTES.items()], "icons": access.ICONS}


@router.get("/{kind}")
def records(kind: Kind, keyword: str = "", status: Literal["", "active", "disabled"] = "",
            page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100), actor: dict = AUTH):
    """资源类型限定为固定四张管理表，分页查询仍单独校验对应模块权限。"""
    check_access(actor, kind, "read")
    table = TABLES[kind]
    columns = "account || ' ' || nickname" if kind == "admins" else "name || ' ' || " + ("id" if kind == "menus" else "code")
    where, params = f"LOWER({columns}) LIKE ?", ["%" + keyword.lower() + "%"]
    if status:
        where += " AND status=?"
        params.append(status)
    with db.conn() as c:
        total = c.execute(f"SELECT COUNT(*) FROM {table} WHERE {where}", params).fetchone()[0]
        rows = c.execute(f"SELECT * FROM {table} WHERE {where} ORDER BY " + ("sort_order,id" if kind == "menus" else "id") + " LIMIT ? OFFSET ?", (*params, page_size, (page - 1) * page_size)).fetchall()
        return {"items": [serialize(c, kind, r) for r in rows], "total": total, "page": page, "page_size": page_size}


def validate_input(kind: str, payload: dict) -> dict:
    schema = {"admins": AdminInput, "roles": RoleInput, "permissions": PermissionInput, "menus": MenuInput}[kind]
    try:
        values = schema.model_validate(payload).model_dump()
    except ValidationError:
        raise HTTPException(422, "输入字段不正确，请检查必填项、长度与格式")
    for key in ("account", "nickname", "code", "name", "module", "description"):
        if key in values:
            values[key] = values[key].strip()
    if (kind == "admins" and len(values["account"]) < 3) or (kind != "admins" and not values["name"]):
        raise HTTPException(422, "名称或账号不能为空")
    if kind == "permissions" and not values["module"]:
        raise HTTPException(422, "所属模块不能为空")
    return values


def validate_menu(c, rid: str, values: dict, old):
    # 目录移动会连同全部子菜单一起移动，也要保护菜单管理入口当前的整条祖先链。
    protected, cursor = set(), "menus"
    while cursor and cursor not in protected:
        protected.add(cursor)
        ancestor = c.execute("SELECT parent_id FROM admin_menus WHERE id=?", (cursor,)).fetchone()
        cursor = ancestor[0] if ancestor else None
    if values["icon"] not in access.ICONS:
        raise HTTPException(422, "请选择支持的菜单图标")
    if values["route"]:
        if values["route"] not in access.ROUTES or values["permission_code"] != access.ROUTES[values["route"]][2]:
            raise HTTPException(422, "菜单页面或访问权限不匹配")
    elif values["permission_code"]:
        raise HTTPException(422, "目录不应配置页面权限")
    if old and old["builtin"] and values["route"] != old["route"]:
        raise HTTPException(409, "内置菜单的页面标识不能修改")
    if rid == "menus" and values["status"] != "active":
        raise HTTPException(409, "菜单管理入口不能停用")
    parent, visited = values["parent_id"], {rid}
    while parent:
        if parent in visited:
            raise HTTPException(422, "菜单不能形成循环层级")
        visited.add(parent)
        row = c.execute("SELECT * FROM admin_menus WHERE id=?", (parent,)).fetchone()
        if not row or row["route"]:
            raise HTTPException(422, "父级必须是存在的菜单目录")
        if rid in protected and row["status"] != "active":
            raise HTTPException(409, "菜单管理入口不能移入停用目录")
        parent = row["parent_id"]
    if old and not old["route"] and values["route"] and c.execute("SELECT id FROM admin_menus WHERE parent_id=?", (rid,)).fetchone():
        raise HTTPException(409, "包含子菜单的目录不能改为页面")
    if values["status"] != "active":
        parent, visited = "menus", set()
        while parent and parent not in visited:
            if parent == rid:
                raise HTTPException(409, "菜单管理入口的上级目录不能停用")
            visited.add(parent)
            row = c.execute("SELECT parent_id FROM admin_menus WHERE id=?", (parent,)).fetchone()
            parent = row[0] if row else None


def save(kind: str, rid: str | None, payload: dict, actor: dict):
    """在同一事务内校验授权范围、保存显式字段、更新关联并写入审计。"""
    check_access(actor, kind, "write")
    values = validate_input(kind, payload)
    creating, rid = rid is None, rid or uuid.uuid4().hex
    try:
        with db.conn() as c:
            access.lock_writes(c)
            old = c.execute(f"SELECT * FROM {TABLES[kind]} WHERE id=?", (rid,)).fetchone()
            if not creating and not old:
                raise HTTPException(404, "记录不存在，请刷新后重试")
            if kind == "admins":
                role_ids, password = set(values.pop("role_ids")), values.pop("password")
                ensure_grant(actor, role_permissions(c, list(role_ids)))
                if old and old["is_superuser"] and not actor["is_superuser"]:
                    raise HTTPException(403, "只有超级管理员可以管理超管账号")
                if old and not actor["is_superuser"]:
                    ensure_grant(actor, role_permissions(c, [r[0] for r in c.execute("SELECT role_id FROM admin_user_roles WHERE admin_id=?", (rid,))]))
                if values["status"] == "disabled" and old:
                    protect_admin(c, actor, old)
                if creating and not password:
                    raise HTTPException(422, "新增后台用户必须设置密码")
                if password:
                    if problem := auth.password_problem(password):
                        raise HTTPException(422, problem)
                    values["password_hash"] = auth.hash_password(password)
                if creating:
                    values.update(created_at=time.time(), is_superuser=0)
            elif kind == "roles":
                ids = set(values.pop("permission_ids"))
                if old:
                    ensure_grant(actor, role_permissions(c, [rid]))
                codes = set()
                for pid in ids:
                    permission = c.execute("SELECT code FROM admin_permissions WHERE id=?", (pid,)).fetchone()
                    if not permission:
                        raise HTTPException(422, "所选权限不存在")
                    codes.add(permission[0])
                ensure_grant(actor, codes)
                if creating:
                    values["created_at"] = time.time()
            elif kind == "permissions":
                # 权限定义关系到整个系统，只允许超管维护；分配权限仍由角色管理单独授权。
                if not actor["is_superuser"]:
                    raise HTTPException(403, "只有超级管理员可以维护权限定义")
                if creating:
                    values["builtin"] = 0
            else:
                validate_menu(c, rid, values, old)
            if old and "code" in values and old["code"] != values["code"]:
                raise HTTPException(409, "权限或角色编码创建后不能修改")
            if creating:
                fields = {"id": rid, **values}
                c.execute(f"INSERT INTO {TABLES[kind]} ({','.join(fields)}) VALUES ({','.join('?' for _ in fields)})", tuple(fields.values()))
            else:
                c.execute(f"UPDATE {TABLES[kind]} SET " + ",".join(f"{key}=?" for key in values) + " WHERE id=?", (*values.values(), rid))
            if kind == "admins":
                c.execute("DELETE FROM admin_user_roles WHERE admin_id=?", (rid,))
                for role_id in role_ids:
                    c.execute("INSERT INTO admin_user_roles VALUES (?,?)", (rid, role_id))
                if password or values["status"] == "disabled":
                    c.execute("DELETE FROM admin_sessions WHERE admin_id=?", (rid,))
            if kind == "roles":
                c.execute("DELETE FROM admin_role_permissions WHERE role_id=?", (rid,))
                for pid in ids:
                    c.execute("INSERT INTO admin_role_permissions VALUES (?,?)", (rid, pid))
            access.audit(c, actor, f"system:{kind}:" + ("create" if creating else "update"), rid, "创建记录" if creating else "更新记录与授权配置")
    except db.IntegrityError:
        raise HTTPException(409, "账号或编码已存在，请使用其他值")
    return {"id": rid}


def protect_admin(c, actor: dict, row):
    """禁止自我停用，并在串行化事务中保护仍可登录的超级管理员。"""
    if row["id"] == actor["id"]:
        raise HTTPException(409, "不能停用或删除当前登录账号")
    if row["is_superuser"] and not actor["is_superuser"]:
        raise HTTPException(403, "不能操作超级管理员账号")
    if row["is_superuser"] and row["status"] == "active" and c.execute("SELECT COUNT(*) FROM admin_users WHERE is_superuser=1 AND status='active'").fetchone()[0] <= 1:
        raise HTTPException(409, "必须保留至少一位启用的超级管理员")


@router.post("/{kind}", status_code=201)
def create(kind: Kind, payload: dict, actor: dict = AUTH):
    """新建普通管理账号或配置记录，不接受接口提升超管身份。"""
    return save(kind, None, payload, actor)


@router.patch("/{kind}/{rid}")
def update(kind: Kind, rid: str, payload: dict, actor: dict = AUTH):
    """更新管理配置；密码变更或停用账号时同时撤销其现有会话。"""
    return save(kind, rid, payload, actor)


@router.delete("/{kind}/{rid}")
def delete(kind: Kind, rid: str, actor: dict = AUTH):
    """删除前检查内置配置、角色引用、子菜单与超管保护约束。"""
    check_access(actor, kind, "write")
    with db.conn() as c:
        access.lock_writes(c)
        row = c.execute(f"SELECT * FROM {TABLES[kind]} WHERE id=?", (rid,)).fetchone()
        if not row:
            raise HTTPException(404, "记录不存在")
        if kind == "admins":
            protect_admin(c, actor, row)
            ensure_grant(actor, role_permissions(c, [r[0] for r in c.execute("SELECT role_id FROM admin_user_roles WHERE admin_id=?", (rid,))]))
            c.execute("DELETE FROM admin_sessions WHERE admin_id=?", (rid,))
            c.execute("DELETE FROM admin_user_roles WHERE admin_id=?", (rid,))
        elif kind == "roles":
            ensure_grant(actor, role_permissions(c, [rid]))
            if c.execute("SELECT admin_id FROM admin_user_roles WHERE role_id=?", (rid,)).fetchone():
                raise HTTPException(409, "角色已分配给后台用户，请先解除关联")
            c.execute("DELETE FROM admin_role_permissions WHERE role_id=?", (rid,))
        elif kind == "permissions":
            if not actor["is_superuser"]:
                raise HTTPException(403, "只有超级管理员可以维护权限定义")
            if row["builtin"] or c.execute("SELECT role_id FROM admin_role_permissions WHERE permission_id=?", (rid,)).fetchone() or c.execute("SELECT id FROM admin_menus WHERE permission_code=?", (row["code"],)).fetchone():
                raise HTTPException(409, "内置权限或被引用的权限不能删除")
        elif row["builtin"] or c.execute("SELECT id FROM admin_menus WHERE parent_id=?", (rid,)).fetchone():
            raise HTTPException(409, "内置菜单或含有子项的目录不能删除")
        c.execute(f"DELETE FROM {TABLES[kind]} WHERE id=?", (rid,))
        access.audit(c, actor, f"system:{kind}:delete", rid, "删除管理记录")
    return {"ok": True}
