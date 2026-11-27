import logging
from config import get_cancellation_deadline_hours, get_default_shop_name
from schemas.settings import SettingsUpdateRequest
from services import open_db_connection

logger = logging.getLogger("barbershop.settings")


def get_settings_from_conn(conn) -> dict:
    """خواندن تنظیمات عمومی از دیتابیس با fallback به مقادیر پایه config"""
    cursor = conn.cursor()
    cursor.execute("SELECT key, value FROM settings")
    raw = {row["key"]: row["value"] for row in cursor.fetchall()}

    shop_name = (raw.get("shop_name") or "").strip() or get_default_shop_name()

    default_hours = get_cancellation_deadline_hours()
    raw_hours = raw.get("cancellation_deadline_hours")
    try:
        deadline_hours = int(raw_hours) if raw_hours is not None else default_hours
        if deadline_hours < 0 or deadline_hours > 72:
            deadline_hours = default_hours
    except (TypeError, ValueError):
        deadline_hours = default_hours

    return {
        "shop_name": shop_name,
        "cancellation_deadline_hours": deadline_hours,
    }


def get_all_settings() -> dict:
    """دریافت تمام تنظیمات عمومی سامانه برای صفحات مشتری و پنل مدیریت"""
    conn = open_db_connection()
    try:
        return get_settings_from_conn(conn)
    finally:
        conn.close()


def update_settings(payload: SettingsUpdateRequest) -> dict:
    """ذخیره نام آرایشگاه و مهلت لغو نوبت توسط مشتری در جدول settings"""
    entries = [
        ("shop_name", payload.shop_name),
        ("cancellation_deadline_hours", str(payload.cancellation_deadline_hours)),
    ]
    conn = open_db_connection()
    try:
        cursor = conn.cursor()
        cursor.executemany(
            """
            INSERT INTO settings (key, value, updated_at)
            VALUES (?, ?, CURRENT_TIMESTAMP)
            ON CONFLICT(key) DO UPDATE SET
                value = excluded.value,
                updated_at = CURRENT_TIMESTAMP
            """,
            entries,
        )
        conn.commit()
        updated = get_settings_from_conn(conn)
    finally:
        conn.close()

    logger.info(
        "تنظیمات عمومی به‌روزرسانی شد | shop_name=%s deadline_hours=%s",
        updated["shop_name"],
        updated["cancellation_deadline_hours"],
    )
    return {
        "status": "success",
        "message": "تنظیمات عمومی آرایشگاه با موفقیت ذخیره شد.",
        "settings": updated,
    }
