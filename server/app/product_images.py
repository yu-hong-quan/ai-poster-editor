"""产品图工作台：按用户持久化任务，查询恢复进度，不自动重提可能已计费的任务。"""
import asyncio
import json
import logging
import time
import uuid
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from . import auth, config, db, grsai, ai_guard

router = APIRouter(prefix="/api/product-images", tags=["产品图"])
log = logging.getLogger(__name__)
ACTIVE = ("submitting", "running")
RATIOS = Literal["1:1", "3:4", "4:3", "9:16", "16:9"]
SYSTEM = """你是电商产品摄影提示词编辑。根据用户文字要求，输出中文生图提示词，JSON 格式 {"prompt":"..."}。
第一组图片为产品主体参考，第二组为场景风格参考。保留产品形状、颜色、材质、包装和已有标识；
只借鉴场景构图、布光和环境，不把场景中的产品当作主体。不得虚构产品属性或新增水印、宣传文字。
不要声称已经看过参考图；本步骤仅整理用户文字，最终生图模型才会接收图片。"""


def init_db():
    """新增独立业务表，兼容 SQLite 与 PostgreSQL，不改变现有作品结构。"""
    schema = """
    CREATE TABLE IF NOT EXISTS product_image_jobs (
        id TEXT PRIMARY KEY, user_id TEXT NOT NULL, request_key TEXT NOT NULL,
        prompt TEXT NOT NULL, options TEXT NOT NULL, created_at REAL NOT NULL,
        UNIQUE(user_id, request_key)
    );
    CREATE INDEX IF NOT EXISTS idx_product_jobs_user ON product_image_jobs(user_id, created_at);
    CREATE TABLE IF NOT EXISTS product_image_items (
        id TEXT PRIMARY KEY, job_id TEXT NOT NULL, position INTEGER NOT NULL,
        provider_id TEXT, status TEXT NOT NULL, progress INTEGER NOT NULL DEFAULT 0,
        results TEXT NOT NULL DEFAULT '[]', error TEXT NOT NULL DEFAULT '',
        created_at REAL NOT NULL, polled_at REAL NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_product_items_job ON product_image_items(job_id);
    """
    with db.conn() as c:
        c.executescript(schema.replace(" REAL", " DOUBLE PRECISION") if db.IS_PG else schema)


class PromptIn(BaseModel):
    text: str = Field(min_length=1, max_length=3500)


class CreateIn(BaseModel):
    request_key: str = Field(min_length=16, max_length=80, pattern=r"^[A-Za-z0-9_-]+$")
    prompt: str = Field(min_length=1, max_length=3500)
    products: list[str] = Field(min_length=1, max_length=3)
    scenes: list[str] = Field(default_factory=list, max_length=3)
    model: str
    aspect_ratio: RATIOS = "1:1"
    image_size: Literal["1K", "2K", "4K"] = "1K"
    count: int = Field(default=1, ge=1, le=4)


def validate_images(uid, urls):
    """仅允许当前账号拥有的本地位图，阻止引用他人素材或让上游抓取任意地址。"""
    for url in urls:
        if not url.startswith("/uploads/") or url != "/uploads/" + Path(url).name or Path(url).suffix.lower() not in (".png", ".jpg", ".jpeg", ".webp"):
            raise HTTPException(400, "参考图仅支持已上传的 PNG、JPG、WebP 图片")
        with db.conn() as c:
            owned = c.execute("SELECT 1 FROM assets WHERE user_id=? AND url=?", (uid, url)).fetchone()
        if not owned or not (config.UPLOAD_DIR / Path(url).name).is_file():
            raise HTTPException(400, "参考图不存在或不属于当前账号，请重新上传")


def detail(uid, jid):
    with db.conn() as c:
        job = c.execute("SELECT * FROM product_image_jobs WHERE id=? AND user_id=?", (jid, uid)).fetchone()
        if not job:
            raise HTTPException(404, "创作任务不存在")
        items = [dict(r) for r in c.execute("SELECT * FROM product_image_items WHERE job_id=? ORDER BY position", (jid,))]
    result = dict(job)
    result.pop("user_id")
    result.pop("request_key")
    result["options"] = json.loads(result["options"])
    for item in items:
        item.pop("provider_id")
        item.pop("job_id")
        item.pop("polled_at")
        item["results"] = json.loads(item["results"])
    result["items"] = items
    result["status"] = "running" if any(i["status"] in ACTIVE for i in items) else "succeeded" if all(i["status"] == "succeeded" for i in items) else "partial" if any(i["status"] == "succeeded" for i in items) else "failed"
    return result


@router.post("/prompt")
async def polish(body: PromptIn, user: dict = Depends(auth.ai_user)):
    if not body.text.strip():
        raise HTTPException(400, "请先填写创作要求")
    data = await grsai.chat_json(SYSTEM, body.text.strip())
    prompt = data.get("prompt") if isinstance(data, dict) else None
    if not isinstance(prompt, str) or not prompt.strip() or len(prompt) > 3500:
        raise HTTPException(502, "提示词优化结果异常，请重试")
    return {"prompt": prompt.strip()}


async def submit_item(item_id, prompt, options):
    try:
        pid = await grsai.submit_image(prompt, options["model"], options["aspect_ratio"], options["image_size"], options["products"] + options["scenes"])
        with db.conn() as c:
            c.execute("UPDATE product_image_items SET provider_id=?,status='running' WHERE id=? AND status='submitting'", (pid, item_id))
    except Exception:
        log.exception("产品图提交失败：%s", item_id)
        with db.conn() as c:
            c.execute("UPDATE product_image_items SET status='failed',error=? WHERE id=?", ("上游提交未确认，请先查看服务商记录，再决定是否重新创作。", item_id))


async def submit_batch(ids, prompt, options):
    """一批最多四个方案并行；每个上游编号独立落库，部分失败不影响其余方案。"""
    full_prompt = (f"参考图顺序：前 {len(options['products'])} 张为产品主体，后 {len(options['scenes'])} 张为场景参考。"
                   "保留产品外形、颜色、材质、包装及已有标识；场景图仅参考布光、环境、构图，不复制其中的其他产品。"
                   "不新增水印或无关文字。\n创作要求：" + prompt)
    await asyncio.gather(*(submit_item(i, full_prompt, options) for i in ids))


@router.post("/jobs", status_code=201)
async def create(body: CreateIn, background: BackgroundTasks, user: dict = Depends(auth.ai_user)):
    if not body.prompt.strip():
        raise HTTPException(400, "请填写创作要求")
    if body.model not in config.GRSAI_IMAGE_MODELS:
        raise HTTPException(400, "不支持的图片模型")
    if not config.GRSAI_API_KEY:
        raise HTTPException(400, "尚未配置 AI 服务")
    validate_images(user["id"], body.products + body.scenes)
    jid, now = uuid.uuid4().hex, time.time()
    options = body.model_dump(exclude={"prompt", "request_key"})
    ids = [uuid.uuid4().hex for _ in range(body.count)]
    with db.conn() as c:
        # 额度检查、任务写入共用事务，跨进程重复点击也不能绕过配额或并发上限。
        ai_guard.lock(c)
        existing = c.execute("SELECT id FROM product_image_jobs WHERE user_id=? AND request_key=?", (user["id"], body.request_key)).fetchone()
        if existing:
            jid = existing["id"]
            previous = c.execute("SELECT prompt,options FROM product_image_jobs WHERE id=?", (jid,)).fetchone()
            if previous["prompt"] != body.prompt.strip() or json.loads(previous["options"]) != options:
                raise HTTPException(409, "相同请求编号不能用于不同的创作内容")
            ids = []
        else:
            active = c.execute("SELECT 1 FROM product_image_jobs j JOIN product_image_items i ON i.job_id=j.id WHERE j.user_id=? AND i.status IN ('submitting','running') LIMIT 1", (user["id"],)).fetchone()
            if active:
                raise HTTPException(409, "还有正在生成的任务，请先等待完成或刷新其状态")
            ai_guard.reserve(c, jid, user["id"], "image", ai_guard.image_units(body.image_size, body.count), body.count)
            c.execute("INSERT INTO product_image_jobs VALUES (?,?,?,?,?,?)", (jid, user["id"], body.request_key, body.prompt.strip(), json.dumps(options), now))
            c.executemany("INSERT INTO product_image_items (id,job_id,position,status,created_at) VALUES (?,?,?,'submitting',?)", [(i, jid, n + 1, now) for n, i in enumerate(ids)])
    if ids:
        background.add_task(submit_batch, ids, body.prompt.strip(), options)
    return detail(user["id"], jid)


async def refresh_item(uid, item):
    now = time.time()
    if item["status"] not in ACTIVE:
        return
    # 不恢复未知提交：宕机可能发生在计费后、编号落库前，自动重提会重复扣费。
    if now - item["created_at"] > (300 if item["status"] == "submitting" else 7200):
        with db.conn() as c:
            c.execute("UPDATE product_image_items SET status='failed',error=? WHERE id=? AND status IN ('submitting','running')", ("任务超时或提交被中断，请核对服务商记录后再重新创作。", item["id"]))
        return
    if not item["provider_id"]:
        return
    with db.conn() as c:
        # 轮询租约防止多页签同时下载同一结果；异常后下次查询可重试，但不重新生图。
        claimed = c.execute("UPDATE product_image_items SET polled_at=? WHERE id=? AND polled_at<? AND status='running'", (now, item["id"], now - 600)).rowcount
    if not claimed:
        return
    try:
        data = await grsai.query_image(item["provider_id"])
        status = data.get("status", "running")
        urls = []
        error = ""
        if status == "succeeded":
            for entry in (data.get("results") or [])[:4]:
                if entry.get("url"):
                    urls.append(await grsai.download_to_uploads(entry["url"]))
            if not urls:
                raise ValueError("上游没有返回图片")
            for url in urls:
                db.add_asset(uid, url, ai=True)
        elif status in ("failed", "violation"):
            status, error = "failed", "生成失败或内容未通过审核，请调整参考图和提示词后重试。"
        else:
            status = "running"
        progress = 100 if status == "succeeded" else max(0, min(99, int(data.get("progress") or 0)))
        with db.conn() as c:
            c.execute("UPDATE product_image_items SET status=?,progress=?,results=?,error=?,polled_at=? WHERE id=?", (status, progress, json.dumps(urls), error, time.time() - 597, item["id"]))
    except Exception:
        log.exception("产品图查询或归档失败：%s", item["id"])
        with db.conn() as c:
            c.execute("UPDATE product_image_items SET error=?,polled_at=? WHERE id=? AND status='running'", ("暂时无法查询或保存结果，稍后将继续查询，不会重新生图。", time.time() - 590, item["id"]))


def read_user(request: Request, user: dict = Depends(auth.current_user)):
    """历史和进度查询仅限频，不消耗生图额度；关闭 AI 后仍可取回已有作品。"""
    ai_guard.rate(user['id'], request.client.host if request.client else 'unknown', paid=False)
    return user


@router.get("/jobs")
def history(offset: int = 0, user: dict = Depends(read_user)):
    if offset < 0:
        raise HTTPException(400, "分页参数错误")
    with db.conn() as c:
        ids = [r["id"] for r in c.execute("SELECT id FROM product_image_jobs WHERE user_id=? ORDER BY created_at DESC,id DESC LIMIT 20 OFFSET ?", (user["id"], offset))]
    return [detail(user["id"], jid) for jid in ids]


@router.get("/jobs/{jid}")
async def get_job(jid: str, user: dict = Depends(read_user)):
    detail(user["id"], jid)  # 先验证归属，绝不查询他人的上游任务。
    with db.conn() as c:
        items = [dict(r) for r in c.execute("SELECT * FROM product_image_items WHERE job_id=?", (jid,))]
    await asyncio.gather(*(refresh_item(user["id"], item) for item in items))
    result = detail(user["id"], jid)
    if result["status"] != "running":
        ai_guard.finish(jid)
    return result
