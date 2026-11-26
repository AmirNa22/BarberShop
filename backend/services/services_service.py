from services import open_db_connection


def get_health_status() -> dict:
    """وضعیت سلامت سرویس بک‌اند"""
    return {
        "status": "success",
        "message": "سلام، بک‌اند با FastAPI کار می‌کند",
    }


def list_all_services() -> list[dict]:
    """دریافت تمام خدمات آرایشگاه از دیتابیس"""
    conn = open_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT id, name, price, duration FROM services")
        rows = cursor.fetchall()
        return [
            {
                "id": row["id"],
                "name": row["name"],
                "price": row["price"],
                "duration": row["duration"],
            }
            for row in rows
        ]
    finally:
        conn.close()
