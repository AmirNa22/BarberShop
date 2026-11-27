import logging
from services import ServiceError, open_db_connection
from services.booking_service import validate_query_date

logger = logging.getLogger("barbershop.appointments")


def list_appointments_by_date(date: str) -> list[dict]:
    """دریافت لیست نوبت‌های یک تاریخ مشخص به ترتیب ساعت حضور"""
    date_str = validate_query_date(date)

    conn = open_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT id, name, phone, service_name, date, time, status, created_at
            FROM appointments
            WHERE date = ?
            ORDER BY time ASC
            """,
            (date_str,),
        )
        rows = cursor.fetchall()
        return [
            {
                "id": row["id"],
                "name": row["name"],
                "phone": row["phone"],
                "service_name": row["service_name"],
                "date": row["date"],
                "time": row["time"],
                "status": row["status"],
                "created_at": row["created_at"],
            }
            for row in rows
        ]
    finally:
        conn.close()


def cancel_appointment_by_id(appointment_id: int) -> dict:
    """لغو نوبت بر اساس قانون R4: تغییر وضعیت به cancelled بدون حذف رکورد"""
    conn = open_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT id, status, date, time FROM appointments WHERE id = ?",
            (appointment_id,),
        )
        appointment = cursor.fetchone()

        if not appointment:
            raise ServiceError("نوبت مورد نظر یافت نشد.", status_code=404)

        if appointment["status"] == "cancelled":
            raise ServiceError("این نوبت قبلاً لغو شده است.", status_code=400)

        cursor.execute(
            "UPDATE appointments SET status = 'cancelled' WHERE id = ?",
            (appointment_id,),
        )
        conn.commit()
    finally:
        conn.close()

    logger.info(
        "نوبت لغو شد | id=%s date=%s time=%s",
        appointment_id,
        appointment["date"],
        appointment["time"],
    )

    return {
        "status": "success",
        "message": "نوبت با موفقیت لغو شد و بازه زمانی مجدداً آزاد گردید.",
        "appointment_id": appointment_id,
        "status_code": "cancelled",
    }
