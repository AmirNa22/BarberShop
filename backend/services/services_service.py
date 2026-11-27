import logging
from services import ServiceError, open_db_connection

logger = logging.getLogger("barbershop.services")


def _row_to_service(row) -> dict:
    return {
        "id": row["id"],
        "name": row["name"],
        "price": row["price"],
        "duration": row["duration"],
        "is_active": bool(row["is_active"]),
    }


def get_health_status() -> dict:
    """وضعیت سلامت سرویس بک‌اند"""
    return {
        "status": "success",
        "message": "سلام، بک‌اند با FastAPI کار می‌کند",
    }


def list_all_services(include_inactive: bool = False) -> list[dict]:
    """دریافت لیست خدمات (در حالت عمومی فقط خدمات فعال برگردانده می‌شوند)"""
    conn = open_db_connection()
    try:
        cursor = conn.cursor()
        if include_inactive:
            cursor.execute("SELECT id, name, price, duration, is_active FROM services ORDER BY id ASC")
        else:
            cursor.execute(
                "SELECT id, name, price, duration, is_active FROM services WHERE is_active = 1 ORDER BY id ASC"
            )
        rows = cursor.fetchall()
        return [_row_to_service(row) for row in rows]
    finally:
        conn.close()


def create_service(name: str, price: int, duration: int) -> dict:
    """افزودن خدمت جدید با قیمت و مدت‌زمان دلخواه"""
    conn = open_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT id FROM services WHERE name = ?", (name,))
        if cursor.fetchone():
            raise ServiceError("خدمتی با این نام از قبل وجود دارد.", status_code=409, field="name")

        cursor.execute(
            "INSERT INTO services (name, price, duration, is_active) VALUES (?, ?, ?, 1)",
            (name, price, duration),
        )
        conn.commit()
        service_id = cursor.lastrowid
        cursor.execute("SELECT id, name, price, duration, is_active FROM services WHERE id = ?", (service_id,))
        created = _row_to_service(cursor.fetchone())
    finally:
        conn.close()

    logger.info("خدمت جدید ثبت شد | id=%s name=%s price=%s duration=%s", created["id"], name, price, duration)
    return {"status": "success", "message": "خدمت جدید با موفقیت اضافه شد.", "service": created}


def update_service(service_id: int, name: str, price: int, duration: int) -> dict:
    """ویرایش نام، قیمت و مدت خدمت و همگام‌سازی نام در نوبت‌های قبلی"""
    conn = open_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT id, name FROM services WHERE id = ?", (service_id,))
        existing = cursor.fetchone()
        if not existing:
            raise ServiceError("خدمت مورد نظر یافت نشد.", status_code=404)

        cursor.execute("SELECT id FROM services WHERE name = ? AND id != ?", (name, service_id))
        if cursor.fetchone():
            raise ServiceError("خدمت دیگری با این نام ثبت شده است.", status_code=409, field="name")

        old_name = existing["name"]
        cursor.execute(
            "UPDATE services SET name = ?, price = ?, duration = ? WHERE id = ?",
            (name, price, duration, service_id),
        )
        if old_name != name:
            cursor.execute(
                "UPDATE appointment_services SET service_name = ? WHERE service_id = ?",
                (name, service_id),
            )
            cursor.execute(
                "SELECT DISTINCT appointment_id FROM appointment_services WHERE service_id = ?",
                (service_id,),
            )
            linked_apt_ids = [r["appointment_id"] for r in cursor.fetchall()]
            for apt_id in linked_apt_ids:
                cursor.execute(
                    "SELECT service_name FROM appointment_services WHERE appointment_id = ? ORDER BY id ASC",
                    (apt_id,),
                )
                combined = " + ".join(r["service_name"] for r in cursor.fetchall())
                cursor.execute(
                    "UPDATE appointments SET service_name = ? WHERE id = ?",
                    (combined, apt_id),
                )
            cursor.execute(
                "UPDATE appointments SET service_name = ? WHERE service_name = ?",
                (name, old_name),
            )
        conn.commit()
        cursor.execute("SELECT id, name, price, duration, is_active FROM services WHERE id = ?", (service_id,))
        updated = _row_to_service(cursor.fetchone())
    finally:
        conn.close()

    logger.info("خدمت ویرایش شد | id=%s name=%s price=%s duration=%s", service_id, name, price, duration)
    return {"status": "success", "message": "اطلاعات خدمت با موفقیت به‌روزرسانی شد.", "service": updated}


def set_service_active(service_id: int, is_active: bool) -> dict:
    """فعال یا غیرفعال کردن یک خدمت"""
    conn = open_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT id FROM services WHERE id = ?", (service_id,))
        if not cursor.fetchone():
            raise ServiceError("خدمت مورد نظر یافت نشد.", status_code=404)

        cursor.execute(
            "UPDATE services SET is_active = ? WHERE id = ?",
            (1 if is_active else 0, service_id),
        )
        conn.commit()
        cursor.execute("SELECT id, name, price, duration, is_active FROM services WHERE id = ?", (service_id,))
        updated = _row_to_service(cursor.fetchone())
    finally:
        conn.close()

    action_label = "فعال" if is_active else "غیرفعال"
    logger.info("وضعیت خدمت تغییر کرد | id=%s is_active=%s", service_id, is_active)
    return {
        "status": "success",
        "message": f"خدمت با موفقیت {action_label} شد.",
        "service": updated,
    }


def delete_service(service_id: int) -> dict:
    """حذف خدمت فقط در صورت نداشتن نوبت؛ در صورت وجود سابقه نوبت حذف رد می‌شود"""
    conn = open_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT id, name FROM services WHERE id = ?", (service_id,))
        existing = cursor.fetchone()
        if not existing:
            raise ServiceError("خدمت مورد نظر یافت نشد.", status_code=404)

        cursor.execute(
            "SELECT COUNT(*) FROM appointment_services WHERE service_id = ?",
            (service_id,),
        )
        linked_count = cursor.fetchone()[0]
        cursor.execute(
            "SELECT COUNT(*) FROM appointments WHERE service_name = ?",
            (existing["name"],),
        )
        appointments_count = linked_count + cursor.fetchone()[0]
        if appointments_count > 0:
            raise ServiceError(
                "این خدمت دارای سابقه نوبت است و حذف نمی‌شود؛ فقط می‌توانید آن را غیرفعال کنید.",
                status_code=409,
            )

        cursor.execute("DELETE FROM services WHERE id = ?", (service_id,))
        conn.commit()
    finally:
        conn.close()

    logger.info("خدمت حذف شد | id=%s name=%s", service_id, existing["name"])
    return {"status": "success", "message": "خدمت با موفقیت حذف شد.", "service_id": service_id}
