import os
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent
LOG_DIR = BACKEND_DIR / "logs"
LOG_FILE = Path(os.getenv("APP_LOG_FILE", str(LOG_DIR / "app.log")))

_DEFAULT_ORIGINS = "http://127.0.0.1:3000,http://localhost:3000"
ALLOWED_ORIGINS: list[str] = [
    origin.strip()
    for origin in os.getenv("ALLOWED_ORIGINS", _DEFAULT_ORIGINS).split(",")
    if origin.strip()
]

ALLOWED_METHODS: list[str] = ["GET", "POST", "PUT", "OPTIONS"]
ALLOWED_HEADERS: list[str] = ["Content-Type", "Authorization"]
