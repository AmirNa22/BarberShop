import os
import secrets
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BACKEND_DIR.parent
MIGRATIONS_DIR = BACKEND_DIR / "migrations"


def _load_env_file(env_path: Path) -> None:
    """بارگذاری متغیرهای فایل .env بدون بازنویسی متغیرهای محیطیِ از قبل تنظیم‌شده"""
    if not env_path.is_file():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key:
            os.environ.setdefault(key, value)


_load_env_file(PROJECT_ROOT / ".env")
_load_env_file(BACKEND_DIR / ".env")

LOG_DIR = BACKEND_DIR / "logs"
LOG_FILE = Path(os.getenv("APP_LOG_FILE", str(LOG_DIR / "app.log")))

_DEFAULT_ORIGINS = "http://127.0.0.1:3000,http://localhost:3000"
ALLOWED_ORIGINS: list[str] = [
    origin.strip()
    for origin in os.getenv("ALLOWED_ORIGINS", _DEFAULT_ORIGINS).split(",")
    if origin.strip()
]

ALLOWED_METHODS: list[str] = ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]
ALLOWED_HEADERS: list[str] = ["Content-Type", "Authorization"]

# تنظیمات احراز هویت مدیر از .env (در صورت نبود AUTH_SECRET، یک کلید تصادفی موقت در حافظه ساخته می‌شود)
_RUNTIME_FALLBACK_SECRET = secrets.token_hex(32)


def get_admin_seed_credentials() -> tuple[str, str]:
    phone = os.getenv("ADMIN_PHONE", "").strip()
    password = os.getenv("ADMIN_PASSWORD", "").strip()
    return phone, password


def get_auth_secret() -> str:
    return os.getenv("AUTH_SECRET", "").strip() or _RUNTIME_FALLBACK_SECRET


def get_auth_expire_minutes() -> int:
    raw = os.getenv("AUTH_TOKEN_EXPIRE_MINUTES", "480").strip()
    try:
        minutes = int(raw)
        return minutes if minutes > 0 else 480
    except ValueError:
        return 480


def get_cancellation_deadline_hours() -> int:
    """حداقل مهلت مجاز لغو نوبت توسط مشتری پیش از ساعت شروع (قانون R9، پیش‌فرض ۲ ساعت)"""
    raw = os.getenv("CANCELLATION_DEADLINE_HOURS", "2").strip()
    try:
        hours = int(raw)
        return hours if hours >= 0 else 2
    except ValueError:
        return 2


def get_default_shop_name() -> str:
    """نام پیش‌فرض آرایشگاه هنگام راه‌اندازی اولیه جدول تنظیمات"""
    return os.getenv("DEFAULT_SHOP_NAME", "Amir Style Studio").strip() or "Amir Style Studio"
