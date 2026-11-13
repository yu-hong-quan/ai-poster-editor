"""一次性迁移：把 SQLite（data/poster.db）里的数据导入 PostgreSQL。

用法（需先在 .env 配置 DATABASE_URL）：
    本地：  cd server && python -m app.migrate_sqlite [sqlite 文件路径]
    容器：  docker compose exec ai-poster-editor python -m app.migrate_sqlite

- 会先在 PostgreSQL 中建表（已存在则跳过）；
- 按主键去重，已存在的记录不会被覆盖，可以重复执行；
- 不会修改或删除原来的 SQLite 文件。
"""
import sqlite3
import sys
from pathlib import Path

from . import db
from .config import DB_PATH

TABLES = ["users", "sessions", "posters", "templates", "folders", "assets", "visit_log", "daily_pv", "shares"]
KEYS = {"users": "id", "sessions": "token_hash", "posters": "id", "templates": "id", "folders": "id", "assets": "url", "visit_log": "day, visitor", "daily_pv": "day", "shares": "token"}


def main() -> None:
    if not db.IS_PG:
        sys.exit("未配置 DATABASE_URL，无法迁移到 PostgreSQL")
    src_path = Path(sys.argv[1]) if len(sys.argv) > 1 else DB_PATH
    if not src_path.is_file():
        sys.exit(f"找不到 SQLite 文件：{src_path}")

    db.init_db()  # 在 PostgreSQL 中建表
    src = sqlite3.connect(src_path)
    src.row_factory = sqlite3.Row
    with db.conn() as c:
        for t in TABLES:
            if not src.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (t,)).fetchone():
                continue
            rows = src.execute(f"SELECT * FROM {t}").fetchall()
            if not rows:
                print(f"{t:<10} 0 条")
                continue
            cols = [k for k in rows[0].keys() if k in db._cols(c, t)]
            sql = f"INSERT INTO {t} ({', '.join(cols)}) VALUES ({', '.join('?' * len(cols))}) ON CONFLICT ({KEYS[t]}) DO NOTHING"
            c.executemany(sql, [tuple(r[k] for k in cols) for r in rows])
            total = c.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
            print(f"{t:<10} 读取 {len(rows)} 条，PostgreSQL 现有 {total} 条")
    src.close()
    db.close()
    print("迁移完成。确认无误后，在 .env 中保留 DATABASE_URL 并重启服务即可。")


if __name__ == "__main__":
    main()
