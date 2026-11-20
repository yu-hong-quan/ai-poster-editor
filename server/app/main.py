import mimetypes
import json
import secrets
import re
import time
from contextlib import asynccontextmanager
import uuid
from pathlib import Path
from typing import Any, Literal

from fastapi import Depends, FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, field_validator

from . import admin, auth, config, db, grsai, nicknames, prompts
from .frontend import mount_frontends
from .admin_system import router as admin_system_router
from . import product_images, ai_guard

User = Depends(auth.current_user)  # 需要登录的接口统一使用
AiUser = Depends(auth.ai_user)  # AI 接口：需要登录且 AI 已开放（或内测账号）

@asynccontextmanager
async def lifespan(_: FastAPI):
    db.init_db()
    admin.init_db()
    ai_guard.init_db()
    product_images.init_db()
    _sync_assets()
    yield
    db.close()


app = FastAPI(title="绘境 Huijing API", lifespan=lifespan)
app.include_router(admin.router)
app.include_router(admin_system_router)
app.include_router(product_images.router)
app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(ai_guard.AiBodyLimit)
app.mount("/uploads", StaticFiles(directory=config.UPLOAD_DIR), name="uploads")


@app.exception_handler(grsai.GrsaiError)
async def _grsai_error(_: Request, exc: grsai.GrsaiError):
    return JSONResponse(status_code=exc.status_code, content={"detail": str(exc)})


# ======================= 账号 =======================

AccountKind = Literal["phone", "email"]


class CaptchaVerifyIn(BaseModel):
    id: str = Field(min_length=1, max_length=64)
    x: float
    # 拖动轨迹：[[x, y, 毫秒时间戳], ...]
    track: list[list[float]] = Field(default_factory=list, max_length=600)


@app.get("/api/auth/captcha")
def captcha():
    return auth.new_captcha()


@app.post("/api/auth/captcha/verify")
def captcha_verify(body: CaptchaVerifyIn):
    return {"ticket": auth.verify_captcha(body.id, body.x, body.track)}


class RegisterIn(BaseModel):
    type: AccountKind
    account: str = Field(min_length=1, max_length=100)
    password: str = Field(min_length=1, max_length=64)
    nickname: str = Field("", max_length=20)
    ticket: str = ""


class LoginIn(BaseModel):
    type: AccountKind
    account: str = Field(min_length=1, max_length=100)
    password: str = Field(min_length=1, max_length=64)
    ticket: str = ""


def _auth_result(user: dict) -> dict:
    db.update_user(user["id"], {"last_login_at": time.time()})
    return {"token": auth.issue_token(user["id"]), "user": _me(db.get_user(user["id"]))}


def _me(user: dict) -> dict:
    return {**db.public_user(user), "stats": db.user_stats(user["id"])}


@app.post("/api/auth/register")
def register(body: RegisterIn):
    field, account = auth.account_field(body.type, body.account)
    if problem := auth.password_problem(body.password):
        raise HTTPException(400, problem)
    auth.consume_ticket(body.ticket)
    if db.find_user(field, account):
        raise HTTPException(409, "该手机号已注册，请直接登录" if field == "phone" else "该邮箱已注册，请直接登录")
    nickname = body.nickname.strip() or nicknames.random_nickname()
    try:
        user = db.create_user(field, account, auth.hash_password(body.password), nickname)
    except db.IntegrityError:  # 并发注册同一账号
        raise HTTPException(409, "该账号已注册，请直接登录")
    return _auth_result(user)


@app.post("/api/auth/login")
def login(body: LoginIn):
    field, account = auth.account_field(body.type, body.account)
    key = f"{field}:{account}"
    auth.check_locked(key)
    auth.consume_ticket(body.ticket)
    user = db.find_user(field, account)
    if not user or not auth.verify_password(body.password, user["password_hash"]):
        left = auth.record_failure(key)
        raise HTTPException(400, "账号或密码错误" + (f"，还可尝试 {left} 次" if 0 < left <= 3 else ""))
    auth.clear_failures(key)
    return _auth_result(user)


@app.post("/api/auth/logout")
def logout(token: str | None = Depends(auth.current_token)):
    if token:
        auth.revoke_token(token)
    return {"ok": True}


@app.get("/api/auth/me")
def me(user: dict = User):
    return _me(user)


class ProfileIn(BaseModel):
    nickname: str | None = Field(None, max_length=20)


@app.patch("/api/auth/me")
def update_me(body: ProfileIn, user: dict = User):
    fields = {}
    if body.nickname is not None:
        nick = body.nickname.strip()
        if not nick:
            raise HTTPException(400, "昵称不能为空")
        fields["nickname"] = nick
    return _me(db.update_user(user["id"], fields))


AVATAR_EXT = {".png", ".jpg", ".jpeg", ".webp", ".gif"}


@app.post("/api/auth/avatar")
async def upload_avatar(file: UploadFile = File(...), user: dict = User):
    ext = Path(file.filename or "").suffix.lower()
    if ext not in AVATAR_EXT:
        raise HTTPException(400, "头像只支持 png / jpg / webp / gif")
    content = await file.read(2 * 1024 * 1024 + 1)
    if len(content) > 2 * 1024 * 1024:
        raise HTTPException(400, "头像不能超过 2MB")
    name = f"avatar_{uuid.uuid4().hex}{ext}"
    (config.UPLOAD_DIR / name).write_bytes(content)
    old = user.get("avatar") or ""
    if old.startswith("/uploads/avatar_"):  # 删除旧头像文件
        (config.UPLOAD_DIR / Path(old).name).unlink(missing_ok=True)
    return _me(db.update_user(user["id"], {"avatar": f"/uploads/{name}"}))


# ======================= 海报 =======================

class PosterIn(BaseModel):
    title: str = "未命名海报"
    data: dict[str, Any]
    thumbnail: str | None = None  # /uploads/xxx.png
    folder_id: str | None = None  # 仅新建时生效


class PosterPatch(BaseModel):
    title: str | None = None
    folder_id: str | None = None  # 传 null 表示移到「未分组」


@app.get("/api/posters")
def list_posters(user: dict = User):
    return db.list_posters(user["id"])


@app.get("/api/posters/{pid}")
def get_poster(pid: str, user: dict = User):
    p = db.get_poster(user["id"], pid)
    if not p:
        raise HTTPException(404, "海报不存在")
    return p


@app.post("/api/posters")
def create_poster(body: PosterIn, user: dict = User):
    folder = body.folder_id if body.folder_id and db.folder_exists(user["id"], body.folder_id, "poster") else None
    return db.create_poster(user["id"], body.title, body.data, body.thumbnail, folder)


@app.put("/api/posters/{pid}")
def update_poster(pid: str, body: PosterIn, user: dict = User):
    p = db.update_poster(user["id"], pid, body.title, body.data, body.thumbnail)
    if not p:
        raise HTTPException(404, "海报不存在")
    return p


@app.patch("/api/posters/{pid}")
def patch_poster(pid: str, body: PosterPatch, user: dict = User):
    fields = body.model_dump(exclude_unset=True)
    if fields.get("folder_id") and not db.folder_exists(user["id"], fields["folder_id"], "poster"):
        raise HTTPException(400, "分组不存在")
    if "title" in fields and not fields["title"]:
        fields.pop("title")
    p = db.patch_poster(user["id"], pid, fields)
    if not p:
        raise HTTPException(404, "海报不存在")
    return p


@app.delete("/api/posters/{pid}")
def delete_poster(pid: str, user: dict = User):
    if not db.delete_poster(user["id"], pid):
        raise HTTPException(404, "海报不存在")
    return {"ok": True}


# ======================= 分享链接 =======================

@app.get("/api/posters/{pid}/share")
def get_share(pid: str, user: dict = User):
    if not db.get_poster(user["id"], pid):
        raise HTTPException(404, "作品不存在")
    return {"share": db.get_share(user["id"], pid)}


@app.post("/api/posters/{pid}/share")
def create_share(pid: str, user: dict = User):
    s = db.create_share(user["id"], pid, secrets.token_urlsafe(12))
    if not s:
        raise HTTPException(404, "作品不存在")
    return {"share": s}


@app.delete("/api/posters/{pid}/share")
def delete_share(pid: str, user: dict = User):
    db.delete_share(user["id"], pid)
    return {"ok": True}


@app.get("/api/share/{token}")
def view_share(token: str):
    s = db.get_shared(token)
    if not s:
        raise HTTPException(404, "分享链接已失效或不存在")
    return s


@app.post("/api/share/{token}/copy")
def copy_share(token: str, user: dict = User):
    """把别人分享的作品复制一份到自己的作品中"""
    s = db.get_shared(token, count_view=False)
    if not s:
        raise HTTPException(404, "分享链接已失效或不存在")
    p = db.create_poster(user["id"], f"{s['title']}（副本）", s["data"], s.get("thumbnail"))
    p.pop("data", None)
    return p


# ======================= 模板 =======================

class TemplateIn(BaseModel):
    title: str
    category: str = "我的模板"
    data: dict[str, Any]
    thumbnail: str | None = None


@app.get("/api/templates")
def list_templates(user: dict = User):
    return db.list_templates(user["id"])


@app.post("/api/templates")
def create_template(body: TemplateIn, user: dict = User):
    return db.create_template(user["id"], body.title, body.category, body.data, body.thumbnail)


class TemplatePatch(BaseModel):
    title: str | None = None
    category: str | None = None


@app.patch("/api/templates/{tid}")
def patch_template(tid: str, body: TemplatePatch, user: dict = User):
    t = db.patch_template(user["id"], tid, body.model_dump(exclude_unset=True))
    if not t:
        raise HTTPException(404, "模板不存在")
    return t


class CategoryRename(BaseModel):
    old: str = Field(min_length=1)
    new: str = Field(min_length=1, max_length=30)


@app.post("/api/templates/rename-category")
def rename_template_category(body: CategoryRename, user: dict = User):
    return {"updated": db.rename_template_category(user["id"], body.old, body.new.strip())}


# ======================= 分组（海报 / 素材） =======================

FolderKind = Literal["poster", "asset"]


class FolderIn(BaseModel):
    kind: FolderKind
    name: str = Field(min_length=1, max_length=30)


class FolderRename(BaseModel):
    name: str = Field(min_length=1, max_length=30)


@app.get("/api/folders")
def list_folders(kind: FolderKind, user: dict = User):
    return db.list_folders(user["id"], kind)


@app.post("/api/folders")
def create_folder(body: FolderIn, user: dict = User):
    return db.create_folder(user["id"], body.kind, body.name.strip())


@app.put("/api/folders/{fid}")
def rename_folder(fid: str, body: FolderRename, user: dict = User):
    if not db.rename_folder(user["id"], fid, body.name.strip()):
        raise HTTPException(404, "分组不存在")
    return {"ok": True}


@app.delete("/api/folders/{fid}")
def delete_folder(fid: str, user: dict = User):
    if not db.delete_folder(user["id"], fid):
        raise HTTPException(404, "分组不存在")
    return {"ok": True}


@app.delete("/api/templates/{tid}")
def delete_template(tid: str, user: dict = User):
    if not db.delete_template(user["id"], tid):
        raise HTTPException(404, "模板不存在")
    return {"ok": True}


# ======================= 上传 =======================

ALLOWED_EXT = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"}
FONT_EXT = {".ttf", ".otf", ".woff", ".woff2"}


@app.post("/api/uploads")
async def upload(request: Request, file: UploadFile = File(...), kind: str = Form(""), folder_id: str = Form(""), user: dict = User):
    ai_guard.rate(user['id'], request.client.host if request.client else 'unknown', upload=True)
    ext = Path(file.filename or "").suffix.lower()
    if ext not in ALLOWED_EXT | FONT_EXT:
        raise HTTPException(400, "只支持 png/jpg/webp/gif/svg 图片或 ttf/otf/woff/woff2 字体")
    content = await file.read(config.MAX_UPLOAD_BYTES + 1)
    if len(content) > config.MAX_UPLOAD_BYTES:
        raise HTTPException(400, "文件不能超过 20MB")
    ai_guard.reserve_upload(user['id'], len(content))
    prefix = {"thumb": "thumb_", "font": "font_"}.get(kind, "")
    name = f"{prefix}{uuid.uuid4().hex}{ext}"
    (config.UPLOAD_DIR / name).write_bytes(content)
    url = f"/uploads/{name}"
    if not prefix and ext in ALLOWED_EXT:
        db.add_asset(user["id"], url, ai=False, folder_id=folder_id if folder_id and db.folder_exists(user["id"], folder_id, "asset") else None)
    return {"url": url}


def _is_asset_file(p: Path) -> bool:
    return p.suffix.lower() in ALLOWED_EXT and not p.name.startswith(("thumb_", "font_", "avatar_"))


def _sync_assets() -> None:
    files = [(f"/uploads/{p.name}", p.name.startswith("ai_"), p.stat().st_mtime) for p in config.UPLOAD_DIR.iterdir() if _is_asset_file(p)]
    db.sync_assets(files)


@app.get("/api/uploads")
def list_uploads(folder: str = "all", ai: bool = False, user: dict = User):
    """folder: all | none(未分组) | <分组 id>"""
    return db.list_assets(user["id"], folder, ai)


class AssetMove(BaseModel):
    urls: list[str] = Field(min_length=1)
    folder_id: str | None = None


@app.post("/api/assets/move")
def move_assets(body: AssetMove, user: dict = User):
    if body.folder_id and not db.folder_exists(user["id"], body.folder_id, "asset"):
        raise HTTPException(400, "分组不存在")
    return {"moved": db.move_assets(user["id"], body.urls, body.folder_id)}


class AssetDelete(BaseModel):
    urls: list[str] = Field(min_length=1)


@app.post("/api/assets/delete")
def delete_assets(body: AssetDelete, user: dict = User):
    removed = 0
    urls = db.owned_assets(user["id"], body.urls)  # 只能删除自己的素材
    for url in urls:
        path = config.UPLOAD_DIR / Path(url).name  # 只取文件名，防止路径穿越
        if url.startswith("/uploads/") and path.is_file() and _is_asset_file(path):
            path.unlink()
            removed += 1
    db.delete_assets(user["id"], urls)
    return {"deleted": removed}


# ======================= AI =======================

@app.get("/api/ai/config")
def ai_config(user: dict | None = Depends(auth.optional_user)):
    return {
        "enabled": auth.ai_allowed(user),
        "message": config.AI_BETA_MESSAGE,
        "configured": bool(config.GRSAI_API_KEY),
        "chatModel": config.GRSAI_CHAT_MODEL,
        "imageModel": config.GRSAI_IMAGE_MODEL,
        "imageModels": config.GRSAI_IMAGE_MODELS,
    }


@app.get("/api/ai/usage")
def ai_usage(user: dict = Depends(product_images.read_user)):
    return ai_guard.usage(user['id'])


class CopyIn(BaseModel):
    topic: str = Field(min_length=1, max_length=500)
    style: str = Field("", max_length=200)
    extra: str = Field("", max_length=2000)


@app.post("/api/ai/copywriting")
async def ai_copywriting(body: CopyIn, user: dict = AiUser):
    user = f"主题：{body.topic}\n风格：{body.style or '不限'}\n补充信息：{body.extra or '无'}"
    data = await grsai.chat_json(prompts.COPYWRITING_SYSTEM, user, temperature=0.9)
    return {"variants": data.get("variants", []) if isinstance(data, dict) else data}


class PolishIn(BaseModel):
    text: str = Field(min_length=1, max_length=2000)
    instruction: str = Field("更有吸引力", max_length=500)


@app.post("/api/ai/polish")
async def ai_polish(body: PolishIn, user: dict = AiUser):
    data = await grsai.chat_json(prompts.POLISH_SYSTEM, f"要求：{body.instruction}\n原文：{body.text}", temperature=0.9)
    return {"options": data.get("options", []) if isinstance(data, dict) else data}


class PaletteIn(BaseModel):
    topic: str = Field(min_length=1, max_length=300)


@app.post("/api/ai/palette")
async def ai_palette(body: PaletteIn, user: dict = AiUser):
    data = await grsai.chat_json(prompts.PALETTE_SYSTEM, f"主题/情绪：{body.topic}", temperature=0.9)
    return {"palettes": data.get("palettes", []) if isinstance(data, dict) else data}


class LayoutIn(BaseModel):
    topic: str = Field(min_length=1, max_length=500)
    style: str = Field("", max_length=200)
    width: int = Field(1080, ge=100, le=8000)
    height: int = Field(1920, ge=100, le=8000)
    copyText: dict[str, Any] | None = None
    withImage: bool = True

    @field_validator('copyText')
    @classmethod
    def bounded_copy(cls, value):
        """版式接口允许结构化文案，但不允许通过嵌套字段绕过文本长度限制。"""
        if value is not None and len(json.dumps(value, ensure_ascii=False)) > 8000:
            raise ValueError('版式文案过长，请控制在 8000 字符以内')
        return value


@app.post("/api/ai/layout")
async def ai_layout(body: LayoutIn, user: dict = AiUser):
    user = prompts.layout_user_prompt(body.topic, body.style, body.width, body.height, body.copyText, body.withImage)
    data = await grsai.chat_json(prompts.LAYOUT_SYSTEM, user, temperature=0.7)
    if not isinstance(data, dict) or not isinstance(data.get("elements"), list):
        raise HTTPException(502, "模型返回的版式不完整，请重试")
    return data


class PptIn(BaseModel):
    topic: str = Field(min_length=1, max_length=1000)
    pages: int = Field(10, ge=3, le=30)
    audience: str = Field("", max_length=500)
    style: str = Field("", max_length=200)


@app.post("/api/ai/ppt")
async def ai_ppt(body: PptIn, user: dict = AiUser):
    data = await grsai.chat_json(prompts.PPT_SYSTEM, prompts.ppt_user_prompt(body.topic, body.pages, body.audience, body.style), temperature=0.7)
    if not isinstance(data, dict) or not isinstance(data.get("slides"), list) or not data["slides"]:
        raise HTTPException(502, "模型返回的大纲不完整，请重试")
    return data


class FlowchartIn(BaseModel):
    description: str = Field(min_length=1, max_length=3000)
    kind: Literal["flow", "industrial"] = "flow"
    direction: Literal["auto", "TB", "LR"] = "auto"


@app.post("/api/ai/flowchart")
async def ai_flowchart(body: FlowchartIn, user: dict = AiUser):
    user = body.description if body.direction == "auto" else f"{body.description}\n布局方向：{body.direction}"
    data = await grsai.chat_json(prompts.flowchart_system(body.kind), user, temperature=0.5)
    if not isinstance(data, dict) or not isinstance(data.get("nodes"), list) or not data["nodes"]:
        raise HTTPException(502, "模型返回的流程图不完整，请重试")
    data.setdefault("edges", [])
    data["kind"] = body.kind
    if body.direction != "auto":
        data["direction"] = body.direction
    return data


class ImagePromptIn(BaseModel):
    text: str = Field(min_length=1, max_length=1000)


@app.post("/api/ai/image-prompt")
async def ai_image_prompt(body: ImagePromptIn, user: dict = AiUser):
    data = await grsai.chat_json(prompts.IMAGE_PROMPT_SYSTEM, body.text, temperature=0.7)
    return {"prompt": data.get("prompt", "") if isinstance(data, dict) else ""}


class ImageIn(BaseModel):
    prompt: str = Field(min_length=1, max_length=4000)
    model: str | None = None
    aspectRatio: Literal["auto", "1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3", "5:4", "4:5", "21:9"] = "1:1"
    imageSize: Literal["1K", "2K", "4K"] = "1K"
    images: list[str] = Field(default_factory=list, max_length=6)
    request_key: str = Field(default_factory=lambda: uuid.uuid4().hex, min_length=16, max_length=80, pattern=r"^[A-Za-z0-9_-]+$")


@app.post("/api/ai/image")
async def ai_image(body: ImageIn, user: dict = AiUser):
    model = body.model or config.GRSAI_IMAGE_MODEL
    if model not in config.GRSAI_IMAGE_MODELS:
        raise HTTPException(400, f"不支持的图片模型：{model}")
    if not body.prompt.strip():
        raise HTTPException(400, "请填写生图要求")
    product_images.validate_images(user["id"], body.images)
    # 独立于上游编号的稳定请求号，重试不重复扣额；重启后仍能查询已提交任务。
    oid = "image-" + ai_guard.fingerprint({"uid": user["id"], "key": body.request_key})
    payload_hash = ai_guard.fingerprint(body.model_dump(exclude={"request_key"}))
    with db.conn() as c:
        ai_guard.lock(c)
        existing = ai_guard.reserve(c, oid, user["id"], "image", ai_guard.image_units(body.imageSize, 1), 1, payload_hash)
    if existing:
        return json.loads(existing["result"]) if existing["result"] else {"id": oid, "status": "running"}
    try:
        provider_id = await grsai.submit_image(body.prompt, model, body.aspectRatio, body.imageSize, body.images)
        with db.conn() as c:
            c.execute("UPDATE ai_operations SET provider_id=? WHERE id=?", (provider_id, oid))
    except Exception:
        ai_guard.finish(oid, {"id": oid, "status": "failed", "error": "提交未确认，请核对服务商记录后再决定是否重新生图"})
        raise HTTPException(502, "提交未确认，请稍后查看任务状态，避免重复生图")
    return {"id": oid, "status": "running"}


@app.get("/api/ai/image/{task_id}")
async def ai_image_result(task_id: str, user: dict = Depends(product_images.read_user)):
    with db.conn() as c:
        row = c.execute("SELECT * FROM ai_operations WHERE id=? AND user_id=? AND kind='image'", (task_id, user["id"])).fetchone()
    if not row:
        raise HTTPException(404, "任务不存在")
    if row["result"]:
        return json.loads(row["result"])
    now = time.time()
    if now > row["expires_at"]:
        result = {"id": task_id, "status": "failed", "error": "任务查询已超时，请核对服务商记录后再重试"}
        ai_guard.finish(task_id, result)
        return result
    if not row["provider_id"]:
        return {"id": task_id, "status": "running", "error": "正在确认上游提交，请勿重复生图"}
    with db.conn() as c:
        claimed = c.execute("UPDATE ai_operations SET polled_at=? WHERE id=? AND status='active' AND polled_at<?", (now, task_id, now - 600)).rowcount
    if not claimed:
        return {"id": task_id, "status": "running"}
    try:
        data = await grsai.query_image(row["provider_id"])
        status = data.get("status", "running")
        result = {"id": task_id, "status": status if status in ("succeeded", "failed", "violation") else "running", "progress": data.get("progress", 0), "error": ""}
        if status == "succeeded":
            urls = []
            for item in (data.get("results") or [])[:4]:
                if item.get("url"):
                    local = await grsai.download_to_uploads(item["url"])
                    db.add_asset(user["id"], local, ai=True)
                    urls.append(local)
            if not urls:
                raise ValueError("没有可保存的图片")
            result.update(results=urls, progress=100)
            ai_guard.finish(task_id, result)
        elif status in ("failed", "violation"):
            result["error"] = "生成失败或内容未通过审核，请调整后重试"
            ai_guard.finish(task_id, result)
        return result
    finally:
        with db.conn() as c:
            c.execute("UPDATE ai_operations SET polled_at=? WHERE id=?", (time.time() - 597, task_id))


# ======================= 访问统计 =======================

_BOT_RE = re.compile(r"bot|spider|crawl|slurp|curl|wget|python-requests|httpclient|headless|monitor", re.I)


class VisitIn(BaseModel):
    visitor: str = Field(min_length=8, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")


@app.post("/api/stats/visit")
def stats_visit(body: VisitIn, request: Request):
    """前端每次打开页面上报一次；爬虫和监控请求不计入"""
    if not _BOT_RE.search(request.headers.get("user-agent", "")):
        db.record_visit(body.visitor)
    return {"ok": True}


@app.get("/api/stats")
def stats():
    return db.visit_stats()


@app.get("/api/health")
def health():
    return {"ok": True, "time": time.time()}


mimetypes.add_type("application/manifest+json", ".webmanifest")  # PWA 清单

# 生产环境共用镜像与域名，具体 /admin 路径必须位于平台根路径之前。
mount_frontends(app, config.BASE_DIR.parent)
