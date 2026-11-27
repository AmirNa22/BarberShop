import logging
from logging.handlers import RotatingFileHandler
from pathlib import Path

from config import LOG_FILE

LOG_FORMAT = "%(asctime)s | %(levelname)s | %(name)s | %(message)s"
DATE_FORMAT = "%Y-%m-%d %H:%M:%S"


def create_file_handler(log_file: str | Path) -> RotatingFileHandler:
    """ساخت هندلر چرخشی فایل لاگ با کدگذاری UTF-8"""
    path = Path(log_file)
    path.parent.mkdir(parents=True, exist_ok=True)
    handler = RotatingFileHandler(
        path,
        maxBytes=2_000_000,
        backupCount=3,
        encoding="utf-8",
    )
    handler.setFormatter(logging.Formatter(LOG_FORMAT, datefmt=DATE_FORMAT))
    return handler


def setup_logging(log_file: str | Path = LOG_FILE) -> logging.Logger:
    """پیکربندی استاندارد سیستم لاگینگ روی فایل و کنسول بدون تکرار هندلرها"""
    root_logger = logging.getLogger()
    root_logger.setLevel(logging.INFO)

    target_path = str(Path(log_file).resolve())
    has_same_file_handler = any(
        isinstance(h, RotatingFileHandler) and getattr(h, "baseFilename", None) == target_path
        for h in root_logger.handlers
    )
    if not has_same_file_handler:
        root_logger.addHandler(create_file_handler(target_path))

    has_stream_handler = any(
        type(h) is logging.StreamHandler for h in root_logger.handlers
    )
    if not has_stream_handler:
        stream_handler = logging.StreamHandler()
        stream_handler.setFormatter(logging.Formatter(LOG_FORMAT, datefmt=DATE_FORMAT))
        root_logger.addHandler(stream_handler)

    return logging.getLogger("barbershop")
