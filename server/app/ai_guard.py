"""AI 全接口防刷：数据库原子限流、每日预算和并发租约，重启及多进程均有效。"""
import hashlib
import json
import time
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from starlette.responses import JSONResponse

from . import config, db


class AiBodyLimit:
    """在 JSON 解析前限制 AI 请求体，连同分块请求一起限制，防止超长提示词消耗内存。"""
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope['type'] != 'http' or scope['method'] != 'POST' or not scope['path'].startswith(('/api/ai/', '/api/product-images/')):
            return await self.app(scope, receive, send)
        content = bytearray()
        while True:
            message = await receive()
            if message['type'] == 'http.disconnect':
                return
            chunk = message.get('body', b'')
            if len(content) + len(chunk) > 64 * 1024:
                return await JSONResponse({'detail': 'AI 请求内容过大，请精简文字和参考图数量'}, status_code=413)(scope, receive, send)
            content.extend(chunk)
            if not message.get('more_body'):
                break
        sent = False

        async def replay():
            nonlocal sent
            if not sent:
                sent = True
                return {'type': 'http.request', 'body': bytes(content), 'more_body': False}
            return await receive()
        await self.app(scope, replay, send)


def init_db():
    """单行锁串行化预算分配；SQLite 采用写事务，PostgreSQL 采用行锁。"""
    schema = """
    CREATE TABLE IF NOT EXISTS ai_guard_lock (id INTEGER PRIMARY KEY);
    INSERT INTO ai_guard_lock (id) VALUES (1) ON CONFLICT(id) DO NOTHING;
    CREATE TABLE IF NOT EXISTS ai_rate_buckets (
        scope TEXT NOT NULL, bucket INTEGER NOT NULL, hits INTEGER NOT NULL,
        PRIMARY KEY(scope,bucket)
    );
    CREATE TABLE IF NOT EXISTS ai_operations (
        id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL,
        units INTEGER NOT NULL, slots INTEGER NOT NULL, status TEXT NOT NULL,
        created_at REAL NOT NULL, expires_at REAL NOT NULL,
        provider_id TEXT, result TEXT, fingerprint TEXT NOT NULL DEFAULT '',
        polled_at REAL NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_ai_ops_user ON ai_operations(user_id,kind,created_at);
    CREATE INDEX IF NOT EXISTS idx_ai_ops_active ON ai_operations(status,expires_at);
    CREATE INDEX IF NOT EXISTS idx_ai_ops_provider ON ai_operations(provider_id);
    """
    with db.conn() as c:
        c.executescript(schema.replace(" REAL", " DOUBLE PRECISION") if db.IS_PG else schema)


def lock(c):
    """每次限制检查与额度写入必须在持有此锁的同一事务内完成。"""
    if db.IS_PG:
        c.execute("SELECT id FROM ai_guard_lock WHERE id=1 FOR UPDATE").fetchone()
    else:
        c.execute("BEGIN IMMEDIATE")


def deny(message, retry=60):
    raise HTTPException(429, message, headers={"Retry-After": str(max(1, int(retry)))})


def rate(uid, ip, paid=True, upload=False):
    """滑动窗口覆盖当前及前一分钟；不读取任意 X-Forwarded-For，使用服务器解析的可信 client IP。"""
    now = time.time()
    bucket = int(now // 60)
    ip_hash = hashlib.sha256(ip.encode()).hexdigest()[:32]
    scopes = [(f"poll:{uid}", config.AI_POLL_RPM)] if not paid else [(f"user:{uid}", config.AI_USER_RPM), (f"ip:{ip_hash}", config.AI_IP_RPM), ("global", config.AI_GLOBAL_RPM)]
    if upload:
        scopes = [(f'upload:{uid}', config.UPLOAD_USER_RPM), (f'upload-ip:{ip_hash}', config.UPLOAD_USER_RPM * 3)]
    with db.conn() as c:
        lock(c)
        for scope, limit in scopes:
            rows = c.execute("SELECT bucket,hits FROM ai_rate_buckets WHERE scope=? AND bucket>=?", (scope, bucket - 1))
            # 前一分钟按剩余窗口占比折算，避免整点前后连续打满两倍额度。
            hits = sum(r["hits"] * (1 if r["bucket"] == bucket else 1 - (now % 60) / 60) for r in rows)
            if hits + 1 > limit:
                deny("上传过于频繁，请稍后重试" if upload else "AI 请求过于频繁，请稍后重试")
        for scope, _ in scopes:
            c.execute("INSERT INTO ai_rate_buckets VALUES (?,?,1) ON CONFLICT(scope,bucket) DO UPDATE SET hits=ai_rate_buckets.hits+1", (scope, bucket))
        c.execute("DELETE FROM ai_rate_buckets WHERE bucket<?", (bucket - 2,))


def _day_start():
    # 固定东八区自然日，部署宿主机时区变化不会改变配额边界。
    return datetime.now(timezone(timedelta(hours=8))).replace(hour=0, minute=0, second=0, microsecond=0).timestamp()


def reserve(c, oid, uid, kind, units=1, slots=1, fingerprint=""):
    """在调用付费接口前预占额度；失败不自动返还，以免失败请求成为绕过预算的通道。"""
    existing = c.execute("SELECT * FROM ai_operations WHERE id=? AND user_id=?", (oid, uid)).fetchone()
    if existing:
        if existing["fingerprint"] != fingerprint:
            raise HTTPException(409, "相同请求编号不能用于不同的创作内容")
        return dict(existing)
    now, day = time.time(), _day_start()
    daily_user = config.AI_IMAGE_DAILY if kind == "image" else config.AI_TEXT_DAILY
    daily_global = config.AI_GLOBAL_IMAGE_DAILY if kind == "image" else config.AI_GLOBAL_TEXT_DAILY
    slots_user = config.AI_USER_IMAGE_CONCURRENCY if kind == "image" else config.AI_USER_TEXT_CONCURRENCY
    slots_global = config.AI_GLOBAL_IMAGE_CONCURRENCY if kind == "image" else config.AI_GLOBAL_TEXT_CONCURRENCY
    for scoped, daily, concurrent in ((True, daily_user, slots_user), (False, daily_global, slots_global)):
        where = " AND user_id=?" if scoped else ""
        args = (kind, uid) if scoped else (kind,)
        used = c.execute("SELECT COALESCE(SUM(units),0) FROM ai_operations WHERE kind=?" + where + " AND created_at>=?", (*args, day)).fetchone()[0]
        if used + units > daily:
            deny("今日 AI 图片额度已用完，请明天再试" if kind == "image" else "今日 AI 文本额度已用完，请明天再试", day + 86400 - now)
        active = c.execute("SELECT COALESCE(SUM(slots),0) FROM ai_operations WHERE kind=?" + where + " AND status='active' AND expires_at>?", (*args, now)).fetchone()[0]
        if active + slots > concurrent:
            deny("AI 任务正在处理中，请等待已有任务完成后再试", 15)
    c.execute("INSERT INTO ai_operations (id,user_id,kind,units,slots,status,created_at,expires_at,fingerprint) VALUES (?,?,?,?,?,'active',?,?,?)", (oid, uid, kind, units, slots, now, now + (7200 if kind == "image" else 300), fingerprint))
    return None


def image_units(size, count):
    """服务端按实际方案数和分辨率折算，禁止客户端自报所需额度。"""
    return {"1K": 1, "2K": 2, "4K": 4}[size] * count


def fingerprint(body):
    """生成稳定摘要，用于校验重试请求的参数一致性，不在数据库保存密钥。"""
    return hashlib.sha256(json.dumps(body, ensure_ascii=False, sort_keys=True).encode()).hexdigest()


def finish(oid, result=None):
    """终态释放并发槽，但保留已经预占的日额度和审计记录。"""
    with db.conn() as c:
        c.execute("UPDATE ai_operations SET status='done',result=? WHERE id=?", (json.dumps(result) if result is not None else None, oid))


def acquire_text(uid):
    """为一次文本调用分配日额度与并发租约，由鉴权依赖在请求结束时释放。"""
    oid = "text-" + uuid.uuid4().hex
    with db.conn() as c:
        lock(c)
        reserve(c, oid, uid, "text")
    return oid


def usage(uid):
    """仅返回当前用户的用量，不暴露其他账号或全站的内部消耗。"""
    day = _day_start()
    with db.conn() as c:
        counts = {r['kind']: r['units'] for r in c.execute('SELECT kind,SUM(units) AS units FROM ai_operations WHERE user_id=? AND created_at>=? GROUP BY kind', (uid, day))}
    return {'image_used': counts.get('image', 0), 'image_limit': config.AI_IMAGE_DAILY,
            'text_used': counts.get('text', 0), 'text_limit': config.AI_TEXT_DAILY, 'resets_at': day + 86400}


def reserve_upload(uid, size):
    """参考图复用平台上传，因此所有平台素材上传统一限制日流量，防止绕过生图配额刷存储。"""
    now, day = time.time(), _day_start()
    with db.conn() as c:
        lock(c)
        for scoped, limit in ((True, config.UPLOAD_DAILY_MB), (False, config.UPLOAD_GLOBAL_DAILY_MB)):
            clause = ' AND user_id=?' if scoped else ''
            args = (day, uid) if scoped else (day,)
            used = c.execute("SELECT COALESCE(SUM(units),0) FROM ai_operations WHERE kind='upload' AND created_at>=?" + clause, args).fetchone()[0]
            if used + size > limit * 1024 * 1024:
                deny('今日上传流量已达到上限，请明天再试', day + 86400 - now)
        c.execute("INSERT INTO ai_operations (id,user_id,kind,units,slots,status,created_at,expires_at) VALUES (?,?,'upload',?,0,'done',?,?)", (uuid.uuid4().hex, uid, size, now, now))
