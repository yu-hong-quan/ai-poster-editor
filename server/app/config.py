import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

DATA_DIR = BASE_DIR / "data"
UPLOAD_DIR = DATA_DIR / "uploads"
DB_PATH = DATA_DIR / "poster.db"
# PostgreSQL 连接串（postgresql://用户:密码@地址:5432/库名）；留空则使用上面的 SQLite 文件
DATABASE_URL = os.getenv("DATABASE_URL", "").strip()
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

GRSAI_API_KEY = os.getenv("GRSAI_API_KEY", "").strip()
if GRSAI_API_KEY.startswith("sk-your"):  # .env.example 里的占位符
    GRSAI_API_KEY = ""
GRSAI_BASE_URL = os.getenv("GRSAI_BASE_URL", "https://grsai.dakka.com.cn").rstrip("/")
GRSAI_CHAT_MODEL = os.getenv("GRSAI_CHAT_MODEL", "gemini-3-flash")
GRSAI_IMAGE_MODEL = os.getenv("GRSAI_IMAGE_MODEL", "nano-banana-2")
GRSAI_IMAGE_MODELS = [
    m.strip()
    for m in os.getenv("GRSAI_IMAGE_MODELS", GRSAI_IMAGE_MODEL).split(",")
    if m.strip()
]
if GRSAI_IMAGE_MODEL not in GRSAI_IMAGE_MODELS:
    GRSAI_IMAGE_MODELS.insert(0, GRSAI_IMAGE_MODEL)

# AI 功能开关：未开放时所有 AI 接口返回“内测中”提示。
# AI_BETA_ACCOUNTS 为内测账号（手机号或邮箱，逗号分隔），即使总开关关闭，这些账号也能使用 AI。
AI_ENABLED = os.getenv("AI_ENABLED", "false").strip().lower() in ("1", "true", "yes", "on")
AI_BETA_ACCOUNTS = {a.strip().lower() for a in os.getenv("AI_BETA_ACCOUNTS", "").split(",") if a.strip()}
AI_BETA_MESSAGE = "AI 功能还在内测中，敬请期待！"

CORS_ORIGINS = [o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",") if o.strip()]

MAX_UPLOAD_BYTES = 20 * 1024 * 1024
