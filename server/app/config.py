import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

DATA_DIR = BASE_DIR / "data"
UPLOAD_DIR = DATA_DIR / "uploads"
DB_PATH = DATA_DIR / "poster.db"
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

CORS_ORIGINS = [o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",") if o.strip()]

MAX_UPLOAD_BYTES = 20 * 1024 * 1024
