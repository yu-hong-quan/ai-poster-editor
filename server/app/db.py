"""数据存储：用户、登录会话、作品、模板、分组、素材、访问统计。

支持两种数据库，业务 SQL 只写一份：
- 配置了 DATABASE_URL（postgresql://…）时使用 PostgreSQL（线上推荐，可用 Navicat 等远程管理）；
- 未配置时使用 SQLite 文件 data/poster.db（本地开发零配置）。

除用户与会话外，所有数据都按 user_id 隔离：每个账号只能看到和修改自己的内容。
"""
import atexit
import json
import sqlite3
import time
import uuid
from contextlib import contextmanager

from .config import DATABASE_URL, DB_PATH

IS_PG = bool(DATABASE_URL)

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    phone TEXT UNIQUE,
    email TEXT UNIQUE,
    password_hash TEXT NOT NULL,
    nickname TEXT NOT NULL,
    avatar TEXT,
    created_at REAL NOT NULL,
    last_login_at REAL
);
CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,     -- 只保存 token 的哈希，数据库泄露也无法直接冒用
    user_id TEXT NOT NULL,
    created_at REAL NOT NULL,
    expires_at REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS visit_log (
    day TEXT NOT NULL,               -- YYYY-MM-DD（服务器时区）
    visitor TEXT NOT NULL,           -- 浏览器生成的匿名访客 ID
    first_at REAL NOT NULL,
    last_at REAL NOT NULL,
    PRIMARY KEY (day, visitor)
);
CREATE TABLE IF NOT EXISTS daily_pv (
    day TEXT PRIMARY KEY,
    pv INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS shares (
    token TEXT PRIMARY KEY,          -- 分享链接中的随机串
    poster_id TEXT NOT NULL UNIQUE,  -- 每个作品最多一个有效分享链接
    user_id TEXT NOT NULL,
    views INTEGER NOT NULL DEFAULT 0,
    created_at REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS posters (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    data TEXT NOT NULL,
    thumbnail TEXT,
    created_at REAL NOT NULL,
    updated_at REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS folders (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL,              -- poster | asset
    name TEXT NOT NULL,
    created_at REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS assets (
    url TEXT PRIMARY KEY,            -- /uploads/xxx.png
    folder_id TEXT,
    ai INTEGER NOT NULL DEFAULT 0,
    created_at REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS templates (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT '我的模板',
    data TEXT NOT NULL,
    thumbnail TEXT,
    created_at REAL NOT NULL
);
"""

OWNED_TABLES = ("posters", "folders", "assets", "templates")


class Row(tuple):
    """与 sqlite3.Row 用法一致的行对象：既能按下标 r[0] 取值，也能按列名 r["col"] 取值，dict(r) 得到字典"""

    _keys: tuple = ()

    def __getitem__(self, k):
        if isinstance(k, str):
            return tuple.__getitem__(self, self._keys.index(k))
        return tuple.__getitem__(self, k)

    def keys(self):
        return self._keys


class _PgCursor:
    def __init__(self, cur):
        self._cur = cur
        self.rowcount = cur.rowcount

    def _wrap(self, r):
        if r is None:
            return None
        row = Row(r)
        row._keys = tuple(d.name for d in self._cur.description)
        return row

    def fetchone(self):
        return self._wrap(self._cur.fetchone())

    def fetchall(self):
        return [self._wrap(r) for r in self._cur.fetchall()]

    def __iter__(self):
        return iter(self.fetchall())


class _PgConn:
    """把 PostgreSQL 连接包装成 sqlite3 连接的用法：? 占位符、execute 返回游标、executemany"""

    def __init__(self, c):
        self._c = c

    @staticmethod
    def _sql(sql: str) -> str:
        return sql.replace("%", "%%").replace("?", "%s")

    def execute(self, sql: str, args=()):
        cur = self._c.cursor()
        cur.execute(self._sql(sql), args)
        return _PgCursor(cur)

    def executemany(self, sql: str, seq):
        cur = self._c.cursor()
        cur.executemany(self._sql(sql), list(seq))
        return _PgCursor(cur)

    def executescript(self, script: str):
        for stmt in script.split(";"):
            if stmt.strip():
                self._c.execute(stmt)


_pool = None

if IS_PG:
    import psycopg
    from psycopg_pool import ConnectionPool

    IntegrityError: tuple = (sqlite3.IntegrityError, psycopg.IntegrityError)
else:
    IntegrityError = (sqlite3.IntegrityError,)


def _get_pool():
    global _pool
    if _pool is None:
        # 连接池：最少 1 个、最多 10 个连接；check 保证取出的连接仍可用（云数据库会断开空闲连接）
        _pool = ConnectionPool(
            DATABASE_URL,
            min_size=1,
            max_size=10,
            kwargs={"connect_timeout": 10, "application_name": "huijing"},
            check=ConnectionPool.check_connection,
            open=True,
        )
        atexit.register(close)  # 进程退出时关闭连接池（脚本场景）
    return _pool


@contextmanager
def conn():
    if IS_PG:
        # 退出时自动提交；出错自动回滚
        with _get_pool().connection() as c:
            yield _PgConn(c)
        return
    c = sqlite3.connect(DB_PATH)
    c.row_factory = sqlite3.Row
    try:
        yield c
        c.commit()
    finally:
        c.close()


def close() -> None:
    global _pool
    if _pool is not None:
        _pool.close()
        _pool = None


def _cols(c, table: str) -> set[str]:
    if IS_PG:
        rows = c.execute("SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = ?", (table,))
        return {r[0] for r in rows}
    return {r["name"] for r in c.execute(f"PRAGMA table_info({table})")}


def _schema() -> str:
    # PostgreSQL 的 REAL 是单精度，时间戳会丢精度，改用双精度
    return SCHEMA.replace(" REAL", " DOUBLE PRECISION") if IS_PG else SCHEMA


def init_db() -> None:
    with conn() as c:
        c.executescript(_schema())
        # 旧库迁移
        cols = _cols(c, "posters")
        if "folder_id" not in cols:
            c.execute("ALTER TABLE posters ADD COLUMN folder_id TEXT")
        if "doc_type" not in cols:
            c.execute("ALTER TABLE posters ADD COLUMN doc_type TEXT NOT NULL DEFAULT 'poster'")
        if "doc_type" not in _cols(c, "templates"):
            c.execute("ALTER TABLE templates ADD COLUMN doc_type TEXT NOT NULL DEFAULT 'poster'")
        # 数据归属：增加 user_id（旧数据为 NULL，由第一个注册的账号认领）
        for t in OWNED_TABLES:
            if "user_id" not in _cols(c, t):
                c.execute(f"ALTER TABLE {t} ADD COLUMN user_id TEXT")
            c.execute(f"CREATE INDEX IF NOT EXISTS idx_{t}_user ON {t}(user_id)")
        c.execute("DELETE FROM sessions WHERE expires_at < ?", (time.time(),))


def doc_type_of(data: dict) -> str:
    t = data.get("type") if isinstance(data, dict) else None
    return t if t in ("poster", "ppt", "flowchart") else "poster"


def _row(r, with_data: bool = True) -> dict | None:
    if r is None:
        return None
    d = dict(r)
    d.pop("user_id", None)
    if "data" in d:
        if with_data:
            d["data"] = json.loads(d["data"])
        else:
            d.pop("data")
    return d


# ---------- 用户 ----------

def public_user(u: dict | None) -> dict | None:
    """返回给前端的用户信息（不含密码哈希）"""
    if not u:
        return None
    return {k: u.get(k) for k in ("id", "phone", "email", "nickname", "avatar", "created_at", "last_login_at")}


def get_user(uid: str) -> dict | None:
    with conn() as c:
        r = c.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone()
    return dict(r) if r else None


def find_user(field: str, value: str) -> dict | None:
    assert field in ("phone", "email")
    with conn() as c:
        r = c.execute(f"SELECT * FROM users WHERE {field}=?", (value,)).fetchone()
    return dict(r) if r else None


def create_user(field: str, account: str, password_hash: str, nickname: str) -> dict:
    """创建账号；系统中的第一个账号会认领升级前没有归属的旧数据"""
    assert field in ("phone", "email")
    uid, now = uuid.uuid4().hex, time.time()
    with conn() as c:
        first = c.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 0
        c.execute(
            f"INSERT INTO users (id, {field}, password_hash, nickname, created_at) VALUES (?,?,?,?,?)",
            (uid, account, password_hash, nickname, now),
        )
        if first:
            for t in OWNED_TABLES:
                c.execute(f"UPDATE {t} SET user_id=? WHERE user_id IS NULL", (uid,))
    return get_user(uid)


def update_user(uid: str, fields: dict) -> dict | None:
    allowed = {k: v for k, v in fields.items() if k in ("nickname", "avatar", "last_login_at")}
    if allowed:
        with conn() as c:
            sets = ", ".join(f"{k}=?" for k in allowed)
            c.execute(f"UPDATE users SET {sets} WHERE id=?", (*allowed.values(), uid))
    return get_user(uid)


def user_stats(uid: str) -> dict:
    with conn() as c:
        works = dict(c.execute("SELECT doc_type, COUNT(*) FROM posters WHERE user_id=? GROUP BY doc_type", (uid,)).fetchall())
        assets = c.execute("SELECT COUNT(*) FROM assets WHERE user_id=?", (uid,)).fetchone()[0]
        templates = c.execute("SELECT COUNT(*) FROM templates WHERE user_id=?", (uid,)).fetchone()[0]
    return {"works": sum(works.values()), "worksByType": works, "assets": assets, "templates": templates}


# ---------- 访问统计 ----------

PV_GAP = 30 * 60  # 同一访客 30 分钟内重复打开 / 刷新只算一次浏览


def record_visit(visitor: str) -> None:
    now = time.time()
    day = time.strftime("%Y-%m-%d", time.localtime(now))
    with conn() as c:
        r = c.execute("SELECT last_at FROM visit_log WHERE day=? AND visitor=?", (day, visitor)).fetchone()
        if r is None:
            c.execute("INSERT INTO visit_log (day, visitor, first_at, last_at) VALUES (?,?,?,?)", (day, visitor, now, now))
            count = True
        else:
            count = now - r["last_at"] >= PV_GAP
            c.execute("UPDATE visit_log SET last_at=? WHERE day=? AND visitor=?", (now, day, visitor))
        if count:
            c.execute("INSERT INTO daily_pv (day, pv) VALUES (?, 1) ON CONFLICT (day) DO UPDATE SET pv = daily_pv.pv + 1", (day,))


def visit_stats(days: int = 7) -> dict:
    today = time.strftime("%Y-%m-%d")
    with conn() as c:
        total_pv = int(c.execute("SELECT COALESCE(SUM(pv), 0) FROM daily_pv").fetchone()[0])
        total_uv = c.execute("SELECT COUNT(DISTINCT visitor) FROM visit_log").fetchone()[0]
        pv = dict(c.execute("SELECT day, pv FROM daily_pv ORDER BY day DESC LIMIT ?", (days,)).fetchall())
        uv = dict(c.execute("SELECT day, COUNT(*) FROM visit_log GROUP BY day ORDER BY day DESC LIMIT ?", (days,)).fetchall())
        users = c.execute("SELECT COUNT(*) FROM users").fetchone()[0]
    recent = []
    for i in range(days - 1, -1, -1):
        d = time.strftime("%Y-%m-%d", time.localtime(time.time() - i * 86400))
        recent.append({"day": d, "pv": pv.get(d, 0), "uv": uv.get(d, 0)})
    return {
        "totalPv": total_pv,
        "totalUv": total_uv,
        "todayPv": pv.get(today, 0),
        "todayUv": uv.get(today, 0),
        "users": users,
        "recent": recent,
    }


# ---------- 会话 ----------

def create_session(token_hash: str, uid: str, ttl: float) -> None:
    now = time.time()
    with conn() as c:
        c.execute("INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?,?,?,?)", (token_hash, uid, now, now + ttl))


def session_user(token_hash: str) -> dict | None:
    with conn() as c:
        r = c.execute(
            "SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash=? AND s.expires_at > ?",
            (token_hash, time.time()),
        ).fetchone()
    return dict(r) if r else None


def delete_session(token_hash: str) -> None:
    with conn() as c:
        c.execute("DELETE FROM sessions WHERE token_hash=?", (token_hash,))


# ---------- posters ----------

def list_posters(uid: str) -> list[dict]:
    with conn() as c:
        rows = c.execute(
            "SELECT id, title, thumbnail, folder_id, doc_type, created_at, updated_at FROM posters WHERE user_id=? ORDER BY updated_at DESC",
            (uid,),
        ).fetchall()
    return [dict(r) for r in rows]


def get_poster(uid: str, pid: str) -> dict | None:
    with conn() as c:
        return _row(c.execute("SELECT * FROM posters WHERE id=? AND user_id=?", (pid, uid)).fetchone())


def create_poster(uid: str, title: str, data: dict, thumbnail: str | None, folder_id: str | None = None) -> dict:
    pid, now = uuid.uuid4().hex, time.time()
    with conn() as c:
        c.execute(
            "INSERT INTO posters (id, title, data, thumbnail, folder_id, doc_type, created_at, updated_at, user_id) VALUES (?,?,?,?,?,?,?,?,?)",
            (pid, title, json.dumps(data, ensure_ascii=False), thumbnail, folder_id, doc_type_of(data), now, now, uid),
        )
    return get_poster(uid, pid)


def update_poster(uid: str, pid: str, title: str, data: dict, thumbnail: str | None) -> dict | None:
    with conn() as c:
        cur = c.execute(
            "UPDATE posters SET title=?, data=?, doc_type=?, thumbnail=COALESCE(?, thumbnail), updated_at=? WHERE id=? AND user_id=?",
            (title, json.dumps(data, ensure_ascii=False), doc_type_of(data), thumbnail, time.time(), pid, uid),
        )
        if cur.rowcount == 0:
            return None
    return get_poster(uid, pid)


def patch_poster(uid: str, pid: str, fields: dict) -> dict | None:
    """只修改元信息（标题 / 分组），不动内容与更新时间"""
    allowed = {k: v for k, v in fields.items() if k in ("title", "folder_id")}
    if allowed:
        with conn() as c:
            sets = ", ".join(f"{k}=?" for k in allowed)
            c.execute(f"UPDATE posters SET {sets} WHERE id=? AND user_id=?", (*allowed.values(), pid, uid))
    p = get_poster(uid, pid)
    if p:
        p.pop("data", None)
    return p


def delete_poster(uid: str, pid: str) -> bool:
    with conn() as c:
        ok = c.execute("DELETE FROM posters WHERE id=? AND user_id=?", (pid, uid)).rowcount > 0
        if ok:
            c.execute("DELETE FROM shares WHERE poster_id=?", (pid,))
        return ok


# ---------- 分享链接 ----------

def get_share(uid: str, pid: str) -> dict | None:
    with conn() as c:
        r = c.execute("SELECT token, views, created_at FROM shares WHERE poster_id=? AND user_id=?", (pid, uid)).fetchone()
    return dict(r) if r else None


def create_share(uid: str, pid: str, token: str) -> dict | None:
    """为自己的作品开启分享；已开启则返回原链接"""
    if not get_poster(uid, pid):
        return None
    existing = get_share(uid, pid)
    if existing:
        return existing
    with conn() as c:
        c.execute("INSERT INTO shares (token, poster_id, user_id, created_at) VALUES (?,?,?,?)", (token, pid, uid, time.time()))
    return get_share(uid, pid)


def delete_share(uid: str, pid: str) -> bool:
    with conn() as c:
        return c.execute("DELETE FROM shares WHERE poster_id=? AND user_id=?", (pid, uid)).rowcount > 0


def get_shared(token: str, count_view: bool = True) -> dict | None:
    """通过分享链接读取作品（公开，只读）"""
    with conn() as c:
        r = c.execute(
            "SELECT p.id, p.title, p.data, p.doc_type, p.thumbnail, p.updated_at, u.nickname AS author, u.avatar AS author_avatar, s.views "
            "FROM shares s JOIN posters p ON p.id = s.poster_id JOIN users u ON u.id = s.user_id WHERE s.token=?",
            (token,),
        ).fetchone()
        if r and count_view:
            c.execute("UPDATE shares SET views = views + 1 WHERE token=?", (token,))
    if not r:
        return None
    d = dict(r)
    d["data"] = json.loads(d["data"])
    d.pop("id", None)  # 不暴露作品 ID
    return d


# ---------- templates ----------

def list_templates(uid: str) -> list[dict]:
    with conn() as c:
        rows = c.execute("SELECT * FROM templates WHERE user_id=? ORDER BY created_at DESC", (uid,)).fetchall()
    return [_row(r) for r in rows]


def create_template(uid: str, title: str, category: str, data: dict, thumbnail: str | None) -> dict:
    tid, now = uuid.uuid4().hex, time.time()
    with conn() as c:
        c.execute(
            "INSERT INTO templates (id, title, category, data, thumbnail, doc_type, created_at, user_id) VALUES (?,?,?,?,?,?,?,?)",
            (tid, title, category, json.dumps(data, ensure_ascii=False), thumbnail, doc_type_of(data), now, uid),
        )
        return _row(c.execute("SELECT * FROM templates WHERE id=?", (tid,)).fetchone())


def delete_template(uid: str, tid: str) -> bool:
    with conn() as c:
        return c.execute("DELETE FROM templates WHERE id=? AND user_id=?", (tid, uid)).rowcount > 0


def patch_template(uid: str, tid: str, fields: dict) -> dict | None:
    allowed = {k: v for k, v in fields.items() if k in ("title", "category") and v}
    with conn() as c:
        if allowed:
            sets = ", ".join(f"{k}=?" for k in allowed)
            c.execute(f"UPDATE templates SET {sets} WHERE id=? AND user_id=?", (*allowed.values(), tid, uid))
        return _row(c.execute("SELECT * FROM templates WHERE id=? AND user_id=?", (tid, uid)).fetchone())


def rename_template_category(uid: str, old: str, new: str) -> int:
    with conn() as c:
        return c.execute("UPDATE templates SET category=? WHERE category=? AND user_id=?", (new, old, uid)).rowcount


# ---------- folders（作品 / 素材分组） ----------

def list_folders(uid: str, kind: str) -> dict:
    """返回分组列表及「全部」「未分组」计数"""
    with conn() as c:
        rows = c.execute("SELECT * FROM folders WHERE kind=? AND user_id=? ORDER BY created_at", (kind, uid)).fetchall()
        table = "posters" if kind == "poster" else "assets"
        counts = dict(c.execute(f"SELECT folder_id, COUNT(*) FROM {table} WHERE user_id=? GROUP BY folder_id", (uid,)).fetchall())
    ids = {r["id"] for r in rows}
    return {
        "folders": [{**_row(r), "count": counts.get(r["id"], 0)} for r in rows],
        "total": sum(counts.values()),
        # 指向已删除分组的记录也算未分组
        "ungrouped": sum(n for k, n in counts.items() if k is None or k not in ids),
    }


def create_folder(uid: str, kind: str, name: str) -> dict:
    fid, now = uuid.uuid4().hex, time.time()
    with conn() as c:
        c.execute("INSERT INTO folders (id, kind, name, created_at, user_id) VALUES (?,?,?,?,?)", (fid, kind, name, now, uid))
    return {"id": fid, "kind": kind, "name": name, "created_at": now, "count": 0}


def rename_folder(uid: str, fid: str, name: str) -> bool:
    with conn() as c:
        return c.execute("UPDATE folders SET name=? WHERE id=? AND user_id=?", (name, fid, uid)).rowcount > 0


def delete_folder(uid: str, fid: str) -> bool:
    """删除分组，组内内容移到「未分组」，不会删除内容本身"""
    with conn() as c:
        row = c.execute("SELECT kind FROM folders WHERE id=? AND user_id=?", (fid, uid)).fetchone()
        if not row:
            return False
        table = "posters" if row["kind"] == "poster" else "assets"
        c.execute(f"UPDATE {table} SET folder_id=NULL WHERE folder_id=? AND user_id=?", (fid, uid))
        c.execute("DELETE FROM folders WHERE id=?", (fid,))
    return True


def folder_exists(uid: str, fid: str, kind: str) -> bool:
    with conn() as c:
        return c.execute("SELECT 1 FROM folders WHERE id=? AND kind=? AND user_id=?", (fid, kind, uid)).fetchone() is not None


# ---------- assets（素材库图片） ----------

def add_asset(uid: str | None, url: str, ai: bool = False, folder_id: str | None = None) -> None:
    with conn() as c:
        c.execute(
            "INSERT INTO assets (url, folder_id, ai, created_at, user_id) VALUES (?,?,?,?,?) ON CONFLICT (url) DO NOTHING",
            (url, folder_id, int(ai), time.time(), uid),
        )


def sync_assets(files: list[tuple[str, bool, float]]) -> None:
    """启动时把磁盘上已有、但数据库里没有记录的图片补登记（兼容旧数据，归属待认领）"""
    with conn() as c:
        known = {r[0] for r in c.execute("SELECT url FROM assets")}
        new = [(u, None, int(ai), t) for u, ai, t in files if u not in known]
        if new:
            c.executemany("INSERT INTO assets (url, folder_id, ai, created_at) VALUES (?,?,?,?)", new)
        existing = {u for u, _, _ in files}
        gone = [(u,) for u in known if u not in existing]
        if gone:
            c.executemany("DELETE FROM assets WHERE url=?", gone)


def list_assets(uid: str, folder: str | None, ai_only: bool, limit: int = 300) -> list[dict]:
    sql, args = "SELECT url, folder_id, ai, created_at FROM assets WHERE user_id=?", [uid]
    if folder == "none":
        sql += " AND folder_id IS NULL"
    elif folder and folder != "all":
        sql += " AND folder_id=?"
        args.append(folder)
    if ai_only:
        sql += " AND ai=1"
    sql += " ORDER BY created_at DESC LIMIT ?"
    args.append(limit)
    with conn() as c:
        return [{**dict(r), "ai": bool(r["ai"])} for r in c.execute(sql, args).fetchall()]


def move_assets(uid: str, urls: list[str], folder_id: str | None) -> int:
    with conn() as c:
        return c.executemany("UPDATE assets SET folder_id=? WHERE url=? AND user_id=?", [(folder_id, u, uid) for u in urls]).rowcount


def owned_assets(uid: str, urls: list[str]) -> list[str]:
    with conn() as c:
        return [u for u in urls if c.execute("SELECT 1 FROM assets WHERE url=? AND user_id=?", (u, uid)).fetchone()]


def delete_assets(uid: str, urls: list[str]) -> list[str]:
    with conn() as c:
        c.executemany("DELETE FROM assets WHERE url=? AND user_id=?", [(u, uid) for u in urls])
    return urls
