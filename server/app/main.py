import mimetypes
import time
from contextlib import asynccontextmanager
import uuid
from pathlib import Path
from typing import Any, Literal

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import config, db, grsai, prompts

@asynccontextmanager
async def lifespan(_: FastAPI):
    db.init_db()
    yield


app = FastAPI(title="绘境 Huijing API", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.mount("/uploads", StaticFiles(directory=config.UPLOAD_DIR), name="uploads")


@app.exception_handler(grsai.GrsaiError)
async def _grsai_error(_: Request, exc: grsai.GrsaiError):
    return JSONResponse(status_code=exc.status_code, content={"detail": str(exc)})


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
def list_posters():
    return db.list_posters()


@app.get("/api/posters/{pid}")
def get_poster(pid: str):
    p = db.get_poster(pid)
    if not p:
        raise HTTPException(404, "海报不存在")
    return p


@app.post("/api/posters")
def create_poster(body: PosterIn):
    folder = body.folder_id if body.folder_id and db.folder_exists(body.folder_id, "poster") else None
    return db.create_poster(body.title, body.data, body.thumbnail, folder)


@app.put("/api/posters/{pid}")
def update_poster(pid: str, body: PosterIn):
    p = db.update_poster(pid, body.title, body.data, body.thumbnail)
    if not p:
        raise HTTPException(404, "海报不存在")
    return p


@app.patch("/api/posters/{pid}")
def patch_poster(pid: str, body: PosterPatch):
    fields = body.model_dump(exclude_unset=True)
    if fields.get("folder_id") and not db.folder_exists(fields["folder_id"], "poster"):
        raise HTTPException(400, "分组不存在")
    if "title" in fields and not fields["title"]:
        fields.pop("title")
    p = db.patch_poster(pid, fields)
    if not p:
        raise HTTPException(404, "海报不存在")
    return p


@app.delete("/api/posters/{pid}")
def delete_poster(pid: str):
    if not db.delete_poster(pid):
        raise HTTPException(404, "海报不存在")
    return {"ok": True}


# ======================= 模板 =======================

class TemplateIn(BaseModel):
    title: str
    category: str = "我的模板"
    data: dict[str, Any]
    thumbnail: str | None = None


@app.get("/api/templates")
def list_templates():
    return db.list_templates()


@app.post("/api/templates")
def create_template(body: TemplateIn):
    return db.create_template(body.title, body.category, body.data, body.thumbnail)


class TemplatePatch(BaseModel):
    title: str | None = None
    category: str | None = None


@app.patch("/api/templates/{tid}")
def patch_template(tid: str, body: TemplatePatch):
    t = db.patch_template(tid, body.model_dump(exclude_unset=True))
    if not t:
        raise HTTPException(404, "模板不存在")
    return t


class CategoryRename(BaseModel):
    old: str = Field(min_length=1)
    new: str = Field(min_length=1, max_length=30)


@app.post("/api/templates/rename-category")
def rename_template_category(body: CategoryRename):
    return {"updated": db.rename_template_category(body.old, body.new.strip())}


# ======================= 分组（海报 / 素材） =======================

FolderKind = Literal["poster", "asset"]


class FolderIn(BaseModel):
    kind: FolderKind
    name: str = Field(min_length=1, max_length=30)


class FolderRename(BaseModel):
    name: str = Field(min_length=1, max_length=30)


@app.get("/api/folders")
def list_folders(kind: FolderKind):
    if kind == "asset":
        _sync_assets()
    return db.list_folders(kind)


@app.post("/api/folders")
def create_folder(body: FolderIn):
    return db.create_folder(body.kind, body.name.strip())


@app.put("/api/folders/{fid}")
def rename_folder(fid: str, body: FolderRename):
    if not db.rename_folder(fid, body.name.strip()):
        raise HTTPException(404, "分组不存在")
    return {"ok": True}


@app.delete("/api/folders/{fid}")
def delete_folder(fid: str):
    if not db.delete_folder(fid):
        raise HTTPException(404, "分组不存在")
    return {"ok": True}


@app.delete("/api/templates/{tid}")
def delete_template(tid: str):
    if not db.delete_template(tid):
        raise HTTPException(404, "模板不存在")
    return {"ok": True}


# ======================= 上传 =======================

ALLOWED_EXT = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"}
FONT_EXT = {".ttf", ".otf", ".woff", ".woff2"}


@app.post("/api/uploads")
async def upload(file: UploadFile = File(...), kind: str = Form(""), folder_id: str = Form("")):
    ext = Path(file.filename or "").suffix.lower()
    if ext not in ALLOWED_EXT | FONT_EXT:
        raise HTTPException(400, "只支持 png/jpg/webp/gif/svg 图片或 ttf/otf/woff/woff2 字体")
    content = await file.read()
    if len(content) > config.MAX_UPLOAD_BYTES:
        raise HTTPException(400, "文件不能超过 20MB")
    prefix = {"thumb": "thumb_", "font": "font_"}.get(kind, "")
    name = f"{prefix}{uuid.uuid4().hex}{ext}"
    (config.UPLOAD_DIR / name).write_bytes(content)
    url = f"/uploads/{name}"
    if not prefix and ext in ALLOWED_EXT:
        db.add_asset(url, ai=False, folder_id=folder_id if folder_id and db.folder_exists(folder_id, "asset") else None)
    return {"url": url}


def _is_asset_file(p: Path) -> bool:
    return p.suffix.lower() in ALLOWED_EXT and not p.name.startswith(("thumb_", "font_"))


def _sync_assets() -> None:
    files = [(f"/uploads/{p.name}", p.name.startswith("ai_"), p.stat().st_mtime) for p in config.UPLOAD_DIR.iterdir() if _is_asset_file(p)]
    db.sync_assets(files)


@app.get("/api/uploads")
def list_uploads(folder: str = "all", ai: bool = False):
    """folder: all | none(未分组) | <分组 id>"""
    _sync_assets()
    return db.list_assets(folder, ai)


class AssetMove(BaseModel):
    urls: list[str] = Field(min_length=1)
    folder_id: str | None = None


@app.post("/api/assets/move")
def move_assets(body: AssetMove):
    if body.folder_id and not db.folder_exists(body.folder_id, "asset"):
        raise HTTPException(400, "分组不存在")
    return {"moved": db.move_assets(body.urls, body.folder_id)}


class AssetDelete(BaseModel):
    urls: list[str] = Field(min_length=1)


@app.post("/api/assets/delete")
def delete_assets(body: AssetDelete):
    removed = 0
    for url in body.urls:
        path = config.UPLOAD_DIR / Path(url).name  # 只取文件名，防止路径穿越
        if url.startswith("/uploads/") and path.is_file() and _is_asset_file(path):
            path.unlink()
            removed += 1
    db.delete_assets(body.urls)
    return {"deleted": removed}


# ======================= AI =======================

@app.get("/api/ai/config")
def ai_config():
    return {
        "configured": bool(config.GRSAI_API_KEY),
        "chatModel": config.GRSAI_CHAT_MODEL,
        "imageModel": config.GRSAI_IMAGE_MODEL,
        "imageModels": config.GRSAI_IMAGE_MODELS,
    }


class CopyIn(BaseModel):
    topic: str = Field(min_length=1, max_length=500)
    style: str = ""
    extra: str = ""


@app.post("/api/ai/copywriting")
async def ai_copywriting(body: CopyIn):
    user = f"主题：{body.topic}\n风格：{body.style or '不限'}\n补充信息：{body.extra or '无'}"
    data = await grsai.chat_json(prompts.COPYWRITING_SYSTEM, user, temperature=0.9)
    return {"variants": data.get("variants", []) if isinstance(data, dict) else data}


class PolishIn(BaseModel):
    text: str = Field(min_length=1, max_length=2000)
    instruction: str = "更有吸引力"


@app.post("/api/ai/polish")
async def ai_polish(body: PolishIn):
    data = await grsai.chat_json(prompts.POLISH_SYSTEM, f"要求：{body.instruction}\n原文：{body.text}", temperature=0.9)
    return {"options": data.get("options", []) if isinstance(data, dict) else data}


class PaletteIn(BaseModel):
    topic: str = Field(min_length=1, max_length=300)


@app.post("/api/ai/palette")
async def ai_palette(body: PaletteIn):
    data = await grsai.chat_json(prompts.PALETTE_SYSTEM, f"主题/情绪：{body.topic}", temperature=0.9)
    return {"palettes": data.get("palettes", []) if isinstance(data, dict) else data}


class LayoutIn(BaseModel):
    topic: str = Field(min_length=1, max_length=500)
    style: str = ""
    width: int = Field(1080, ge=100, le=8000)
    height: int = Field(1920, ge=100, le=8000)
    copyText: dict[str, Any] | None = None
    withImage: bool = True


@app.post("/api/ai/layout")
async def ai_layout(body: LayoutIn):
    user = prompts.layout_user_prompt(body.topic, body.style, body.width, body.height, body.copyText, body.withImage)
    data = await grsai.chat_json(prompts.LAYOUT_SYSTEM, user, temperature=0.7)
    if not isinstance(data, dict) or not isinstance(data.get("elements"), list):
        raise HTTPException(502, "模型返回的版式不完整，请重试")
    return data


class PptIn(BaseModel):
    topic: str = Field(min_length=1, max_length=1000)
    pages: int = Field(10, ge=3, le=30)
    audience: str = ""
    style: str = ""


@app.post("/api/ai/ppt")
async def ai_ppt(body: PptIn):
    data = await grsai.chat_json(prompts.PPT_SYSTEM, prompts.ppt_user_prompt(body.topic, body.pages, body.audience, body.style), temperature=0.7)
    if not isinstance(data, dict) or not isinstance(data.get("slides"), list) or not data["slides"]:
        raise HTTPException(502, "模型返回的大纲不完整，请重试")
    return data


class FlowchartIn(BaseModel):
    description: str = Field(min_length=1, max_length=3000)
    kind: Literal["flow", "industrial"] = "flow"
    direction: Literal["auto", "TB", "LR"] = "auto"


@app.post("/api/ai/flowchart")
async def ai_flowchart(body: FlowchartIn):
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
async def ai_image_prompt(body: ImagePromptIn):
    data = await grsai.chat_json(prompts.IMAGE_PROMPT_SYSTEM, body.text, temperature=0.7)
    return {"prompt": data.get("prompt", "") if isinstance(data, dict) else ""}


class ImageIn(BaseModel):
    prompt: str = Field(min_length=1, max_length=4000)
    model: str | None = None
    aspectRatio: str = "auto"
    imageSize: str = "1K"
    images: list[str] = []


# task_id -> 已完成任务的本地结果（grsai 结果只保留 2 小时，且外链会跨域，所以落盘）
_done_tasks: dict[str, dict] = {}


@app.post("/api/ai/image")
async def ai_image(body: ImageIn):
    model = body.model or config.GRSAI_IMAGE_MODEL
    if model not in config.GRSAI_IMAGE_MODELS:
        raise HTTPException(400, f"不支持的图片模型：{model}")
    task_id = await grsai.submit_image(body.prompt, model, body.aspectRatio, body.imageSize, body.images[:6])
    return {"id": task_id, "status": "running"}


@app.get("/api/ai/image/{task_id}")
async def ai_image_result(task_id: str):
    if task_id in _done_tasks:
        return _done_tasks[task_id]

    data = await grsai.query_image(task_id)
    status = data.get("status", "running")
    result = {"id": task_id, "status": status, "progress": data.get("progress", 0), "error": data.get("error") or ""}

    if status == "succeeded":
        urls = []
        for item in data.get("results") or []:
            if item.get("url"):
                try:
                    local = await grsai.download_to_uploads(item["url"])
                    db.add_asset(local, ai=True)
                    urls.append(local)
                except Exception as e:  # noqa: BLE001
                    result["error"] = f"下载生成图片失败：{e}"
        result["results"] = urls
        result["progress"] = 100
        if not urls:
            result["status"] = "failed"
        _done_tasks[task_id] = result
    elif status in ("failed", "violation"):
        if status == "violation" and not result["error"]:
            result["error"] = "内容违规，请修改提示词"
        _done_tasks[task_id] = result
    return result


@app.get("/api/health")
def health():
    return {"ok": True, "time": time.time()}


mimetypes.add_type("application/manifest+json", ".webmanifest")  # PWA 清单

# 生产环境：如果前端已构建（web/dist），由后端直接托管，单进程即可部署
_DIST = config.BASE_DIR.parent / "web" / "dist"
if _DIST.is_dir():
    app.mount("/", StaticFiles(directory=_DIST, html=True), name="web")
