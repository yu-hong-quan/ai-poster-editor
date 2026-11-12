"""极简 SQLite 存储：海报与用户模板。"""
import json
import sqlite3
import time
import uuid
from contextlib import contextmanager

from .config import DB_PATH

SCHEMA = """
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


@contextmanager
def conn():
    c = sqlite3.connect(DB_PATH)
    c.row_factory = sqlite3.Row
    try:
        yield c
        c.commit()
    finally:
        c.close()


def init_db() -> None:
    with conn() as c:
        c.executescript(SCHEMA)
        # 旧库迁移：posters 增加 folder_id
        cols = {r["name"] for r in c.execute("PRAGMA table_info(posters)")}
        if "folder_id" not in cols:
            c.execute("ALTER TABLE posters ADD COLUMN folder_id TEXT")
        # 文档类型：poster / ppt / flowchart
        if "doc_type" not in cols:
            c.execute("ALTER TABLE posters ADD COLUMN doc_type TEXT NOT NULL DEFAULT 'poster'")
        tcols = {r["name"] for r in c.execute("PRAGMA table_info(templates)")}
        if "doc_type" not in tcols:
            c.execute("ALTER TABLE templates ADD COLUMN doc_type TEXT NOT NULL DEFAULT 'poster'")


def doc_type_of(data: dict) -> str:
    t = data.get("type") if isinstance(data, dict) else None
    return t if t in ("poster", "ppt", "flowchart") else "poster"


def _row(r: sqlite3.Row | None, with_data: bool = True) -> dict | None:
    if r is None:
        return None
    d = dict(r)
    if "data" in d:
        if with_data:
            d["data"] = json.loads(d["data"])
        else:
            d.pop("data")
    return d


# ---------- posters ----------

def list_posters() -> list[dict]:
    with conn() as c:
        rows = c.execute(
            "SELECT id, title, thumbnail, folder_id, doc_type, created_at, updated_at FROM posters ORDER BY updated_at DESC"
        ).fetchall()
    return [dict(r) for r in rows]


def get_poster(pid: str) -> dict | None:
    with conn() as c:
        return _row(c.execute("SELECT * FROM posters WHERE id=?", (pid,)).fetchone())


def create_poster(title: str, data: dict, thumbnail: str | None, folder_id: str | None = None) -> dict:
    pid, now = uuid.uuid4().hex, time.time()
    with conn() as c:
        c.execute(
            "INSERT INTO posters (id, title, data, thumbnail, folder_id, doc_type, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)",
            (pid, title, json.dumps(data, ensure_ascii=False), thumbnail, folder_id, doc_type_of(data), now, now),
        )
    return get_poster(pid)


def update_poster(pid: str, title: str, data: dict, thumbnail: str | None) -> dict | None:
    with conn() as c:
        cur = c.execute(
            "UPDATE posters SET title=?, data=?, doc_type=?, thumbnail=COALESCE(?, thumbnail), updated_at=? WHERE id=?",
            (title, json.dumps(data, ensure_ascii=False), doc_type_of(data), thumbnail, time.time(), pid),
        )
        if cur.rowcount == 0:
            return None
    return get_poster(pid)


def patch_poster(pid: str, fields: dict) -> dict | None:
    """只修改元信息（标题 / 分组），不动内容与更新时间"""
    allowed = {k: v for k, v in fields.items() if k in ("title", "folder_id")}
    if allowed:
        with conn() as c:
            sets = ", ".join(f"{k}=?" for k in allowed)
            c.execute(f"UPDATE posters SET {sets} WHERE id=?", (*allowed.values(), pid))
    p = get_poster(pid)
    if p:
        p.pop("data", None)
    return p


def delete_poster(pid: str) -> bool:
    with conn() as c:
        return c.execute("DELETE FROM posters WHERE id=?", (pid,)).rowcount > 0


# ---------- templates ----------

def list_templates() -> list[dict]:
    with conn() as c:
        rows = c.execute("SELECT * FROM templates ORDER BY created_at DESC").fetchall()
    return [_row(r) for r in rows]


def create_template(title: str, category: str, data: dict, thumbnail: str | None) -> dict:
    tid, now = uuid.uuid4().hex, time.time()
    with conn() as c:
        c.execute(
            "INSERT INTO templates (id, title, category, data, thumbnail, doc_type, created_at) VALUES (?,?,?,?,?,?,?)",
            (tid, title, category, json.dumps(data, ensure_ascii=False), thumbnail, doc_type_of(data), now),
        )
        return _row(c.execute("SELECT * FROM templates WHERE id=?", (tid,)).fetchone())


def delete_template(tid: str) -> bool:
    with conn() as c:
        return c.execute("DELETE FROM templates WHERE id=?", (tid,)).rowcount > 0


def patch_template(tid: str, fields: dict) -> dict | None:
    allowed = {k: v for k, v in fields.items() if k in ("title", "category") and v}
    with conn() as c:
        if allowed:
            sets = ", ".join(f"{k}=?" for k in allowed)
            c.execute(f"UPDATE templates SET {sets} WHERE id=?", (*allowed.values(), tid))
        return _row(c.execute("SELECT * FROM templates WHERE id=?", (tid,)).fetchone())


def rename_template_category(old: str, new: str) -> int:
    with conn() as c:
        return c.execute("UPDATE templates SET category=? WHERE category=?", (new, old)).rowcount


# ---------- folders（海报 / 素材分组） ----------

def list_folders(kind: str) -> dict:
    """返回分组列表及「全部」「未分组」计数"""
    with conn() as c:
        rows = c.execute("SELECT * FROM folders WHERE kind=? ORDER BY created_at", (kind,)).fetchall()
        table = "posters" if kind == "poster" else "assets"
        counts = dict(c.execute(f"SELECT folder_id, COUNT(*) FROM {table} GROUP BY folder_id").fetchall())
    ids = {r["id"] for r in rows}
    return {
        "folders": [{**dict(r), "count": counts.get(r["id"], 0)} for r in rows],
        "total": sum(counts.values()),
        # 指向已删除分组的记录也算未分组
        "ungrouped": sum(n for k, n in counts.items() if k is None or k not in ids),
    }


def create_folder(kind: str, name: str) -> dict:
    fid, now = uuid.uuid4().hex, time.time()
    with conn() as c:
        c.execute("INSERT INTO folders (id, kind, name, created_at) VALUES (?,?,?,?)", (fid, kind, name, now))
    return {"id": fid, "kind": kind, "name": name, "created_at": now, "count": 0}


def rename_folder(fid: str, name: str) -> bool:
    with conn() as c:
        return c.execute("UPDATE folders SET name=? WHERE id=?", (name, fid)).rowcount > 0


def delete_folder(fid: str) -> bool:
    """删除分组，组内内容移到「未分组」，不会删除内容本身"""
    with conn() as c:
        row = c.execute("SELECT kind FROM folders WHERE id=?", (fid,)).fetchone()
        if not row:
            return False
        table = "posters" if row["kind"] == "poster" else "assets"
        c.execute(f"UPDATE {table} SET folder_id=NULL WHERE folder_id=?", (fid,))
        c.execute("DELETE FROM folders WHERE id=?", (fid,))
    return True


def folder_exists(fid: str, kind: str) -> bool:
    with conn() as c:
        return c.execute("SELECT 1 FROM folders WHERE id=? AND kind=?", (fid, kind)).fetchone() is not None


# ---------- assets（素材库图片） ----------

def add_asset(url: str, ai: bool = False, folder_id: str | None = None) -> None:
    with conn() as c:
        c.execute(
            "INSERT OR IGNORE INTO assets (url, folder_id, ai, created_at) VALUES (?,?,?,?)",
            (url, folder_id, int(ai), time.time()),
        )


def sync_assets(files: list[tuple[str, bool, float]]) -> None:
    """把磁盘上已有、但数据库里没有记录的图片补登记（兼容旧数据）"""
    with conn() as c:
        known = {r[0] for r in c.execute("SELECT url FROM assets")}
        new = [(u, None, int(ai), t) for u, ai, t in files if u not in known]
        if new:
            c.executemany("INSERT INTO assets (url, folder_id, ai, created_at) VALUES (?,?,?,?)", new)
        existing = {u for u, _, _ in files}
        gone = [(u,) for u in known if u not in existing]
        if gone:
            c.executemany("DELETE FROM assets WHERE url=?", gone)


def list_assets(folder: str | None, ai_only: bool, limit: int = 300) -> list[dict]:
    sql, args = "SELECT url, folder_id, ai, created_at FROM assets WHERE 1=1", []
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


def move_assets(urls: list[str], folder_id: str | None) -> int:
    with conn() as c:
        return c.executemany("UPDATE assets SET folder_id=? WHERE url=?", [(folder_id, u) for u in urls]).rowcount


def delete_assets(urls: list[str]) -> list[str]:
    with conn() as c:
        c.executemany("DELETE FROM assets WHERE url=?", [(u,) for u in urls])
    return urls
