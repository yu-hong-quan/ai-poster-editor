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
# 文本与图片模型分开配置；未设置环境变量时也提供完整的图片模型白名单。
GRSAI_CHAT_MODEL = os.getenv("GRSAI_CHAT_MODEL", "gemini-3.8-flash")
# 主模型渠道抖动时换这个备用文本模型再试一次（留空则不切换）。
GRSAI_CHAT_FALLBACK_MODEL = os.getenv("GRSAI_CHAT_FALLBACK_MODEL", "gemini-3.7-flash").strip()
GRSAI_IMAGE_MODEL = os.getenv("GRSAI_IMAGE_MODEL", "nano-banana-2")
GRSAI_IMAGE_MODELS = [
    m.strip()
    for m in os.getenv("GRSAI_IMAGE_MODELS", "nano-banana-2,nano-banana-fast,nano-banana-pro,nano-banana-2.1").split(",")
    if m.strip()
]
if GRSAI_IMAGE_MODEL not in GRSAI_IMAGE_MODELS:
    GRSAI_IMAGE_MODELS.insert(0, GRSAI_IMAGE_MODEL)

# AI 功能开关：未开放时所有 AI 接口返回“内测中”提示。
# AI_BETA_ACCOUNTS 为内测账号（手机号或邮箱，逗号分隔），即使总开关关闭，这些账号也能使用 AI。
AI_ENABLED = os.getenv("AI_ENABLED", "false").strip().lower() in ("1", "true", "yes", "on")
AI_BETA_ACCOUNTS = {a.strip().lower() for a in os.getenv("AI_BETA_ACCOUNTS", "").split(",") if a.strip()}
AI_BETA_MESSAGE = "AI 功能还在内测中，敬请期待！"

# AI 防刷额度统一由服务端控制；图片按分辨率计单位：1K=1、2K=2、4K=4。
AI_USER_RPM = max(1, int(os.getenv("AI_USER_RPM", "6")))
AI_IP_RPM = max(1, int(os.getenv("AI_IP_RPM", "30")))
AI_GLOBAL_RPM = max(1, int(os.getenv("AI_GLOBAL_RPM", "120")))
AI_POLL_RPM = max(1, int(os.getenv("AI_POLL_RPM", "120")))
AI_TEXT_DAILY = max(1, int(os.getenv("AI_TEXT_DAILY", "60")))
AI_GLOBAL_TEXT_DAILY = max(1, int(os.getenv("AI_GLOBAL_TEXT_DAILY", "1000")))
AI_IMAGE_DAILY = max(1, int(os.getenv("AI_IMAGE_DAILY", "20")))
AI_GLOBAL_IMAGE_DAILY = max(1, int(os.getenv("AI_GLOBAL_IMAGE_DAILY", "500")))
AI_USER_IMAGE_CONCURRENCY = max(1, int(os.getenv("AI_USER_IMAGE_CONCURRENCY", "4")))
AI_GLOBAL_IMAGE_CONCURRENCY = max(1, int(os.getenv("AI_GLOBAL_IMAGE_CONCURRENCY", "16")))
AI_USER_TEXT_CONCURRENCY = max(1, int(os.getenv("AI_USER_TEXT_CONCURRENCY", "1")))
AI_GLOBAL_TEXT_CONCURRENCY = max(1, int(os.getenv("AI_GLOBAL_TEXT_CONCURRENCY", "8")))
UPLOAD_USER_RPM = max(1, int(os.getenv("UPLOAD_USER_RPM", "20")))
UPLOAD_DAILY_MB = max(1, int(os.getenv("UPLOAD_DAILY_MB", "200")))
UPLOAD_GLOBAL_DAILY_MB = max(1, int(os.getenv("UPLOAD_GLOBAL_DAILY_MB", "2048")))

CORS_ORIGINS = [o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",") if o.strip()]

MAX_UPLOAD_BYTES = 20 * 1024 * 1024
