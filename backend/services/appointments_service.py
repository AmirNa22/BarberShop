import logging
from services import ServiceError, open_db_connection
from services.booking_service import validate_query_date
from services.working_hours_service import DEFAULT_DURATION_MINUTES, minutes_to_time, time_to_minutes

logger = logging.getLogger("barbershop.appointments")


def list_appointments_by_date(date: str) -> list[dict]:
    """دریافت لیست نوبت‌های یک تاریخ مشخص به ترتیب ساعت حضور همراه با مدت و هزینه کل"""
    date_str = validate_query_date(date)

    conn = open_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT id, name, phone, service_name, date, time, status, created_at, duration, total_price
            FROM appointments
            WHERE date = ?
            ORDER BY time ASC
            """,
            (date_str,),
        )
        rows = cursor.fetchall()

        apt_ids = [row["id"] for row in rows]
        services_by_apt: dict[int, list[dict]] = {aid: [] for aid in apt_ids}
        if apt_ids:
            placeholders = ",".join("?" for _ in apt_ids)
            cursor.execute(
                f"""
                SELECT appointment_id, service_id, service_name, price, duration
                FROM appointment_services
                WHERE appointment_id IN ({placeholders})
                ORDER BY id ASC
                """,
                tuple(apt_ids),
            )
            for srow in cursor.fetchall():
                services_by_apt[srow["appointment_id"]].append(
                    {
                        "id": srow["service_id"],
                        "name": srow["service_name"],
                        "price": srow["price"],
                        "duration": srow["duration"],
                    }
                )

        result: list[dict] = []
        for row in rows:
            duration = row["duration"] or DEFAULT_DURATION_MINUTES
            end_time = minutes_to_time(time_to_minutes(row["time"]) + duration)
            result.append(
                {
                    "id": row["id"],
                    "name": row["name"],
                    "phone": row["phone"],
                    "service_name": row["service_name"],
                    "date": row["date"],
                    "time": row["time"],
                    "end_time": end_time,
                    "duration": duration,
                    "total_price": row["total_price"] or 0,
                    "services": services_by_apt.get(row["id"], []),
                    "status": row["status"],
                    "created_at": row["created_at"],
                }
            )
        return result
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
