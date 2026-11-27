import logging
from datetime import datetime, timedelta
from schemas.appointments import parse_iranian_phone, parse_tracking_code
from services import ServiceError, open_db_connection
from services.booking_service import validate_query_date
from services.settings_service import get_settings_from_conn
from services.working_hours_service import DEFAULT_DURATION_MINUTES, minutes_to_time, time_to_minutes

logger = logging.getLogger("barbershop.appointments")


def _fetch_services_map(cursor, apt_ids: list[int]) -> dict[int, list[dict]]:
    services_by_apt: dict[int, list[dict]] = {aid: [] for aid in apt_ids}
    if not apt_ids:
        return services_by_apt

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
    return services_by_apt


def _format_appointment_row(row, services: list[dict]) -> dict:
    duration = row["duration"] or DEFAULT_DURATION_MINUTES
    end_time = minutes_to_time(time_to_minutes(row["time"]) + duration)
    return {
        "id": row["id"],
        "tracking_code": row["tracking_code"],
        "name": row["name"],
        "phone": row["phone"],
        "service_name": row["service_name"],
        "date": row["date"],
        "time": row["time"],
        "end_time": end_time,
        "duration": duration,
        "total_price": row["total_price"] or 0,
        "services": services,
        "status": row["status"],
        "created_at": row["created_at"],
    }


def _evaluate_customer_cancellation(row, deadline_hours: int) -> tuple[bool, str | None, str, int]:
    """بررسی امکان لغو نوبت توسط مشتری بر اساس وضعیت و مهلت داینامیک قانون R9"""
    apt_start = datetime.strptime(f"{row['date']} {row['time']}", "%Y-%m-%d %H:%M")
    deadline_dt = apt_start - timedelta(hours=deadline_hours)
    deadline_str = deadline_dt.strftime("%Y-%m-%d %H:%M")

    if row["status"] == "cancelled":
        return False, "این نوبت قبلاً لغو شده است.", deadline_str, deadline_hours

    if datetime.now() > deadline_dt:
        return (
            False,
            f"مهلت لغو نوبت توسط مشتری (حداکثر تا {deadline_hours} ساعت پیش از ساعت حضور) به پایان رسیده است. لطفاً با آرایشگاه تماس بگیرید.",
            deadline_str,
            deadline_hours,
        )

    return True, None, deadline_str, deadline_hours


def _validate_lookup_inputs(phone: str, tracking_code: str) -> tuple[str, str]:
    try:
        clean_phone = parse_iranian_phone(phone)
    except ValueError as exc:
        raise ServiceError(str(exc), status_code=422, field="phone")

    try:
        clean_code = parse_tracking_code(tracking_code)
    except ValueError as exc:
        raise ServiceError(str(exc), status_code=422, field="tracking_code")

    return clean_phone, clean_code


def _get_appointment_by_phone_and_code(conn, clean_phone: str, clean_code: str):
    cursor = conn.cursor()
    cursor.execute(
        """
        SELECT id, name, phone, service_name, date, time, status, created_at, duration, total_price, tracking_code
        FROM appointments
        WHERE phone = ? AND tracking_code = ?
        """,
        (clean_phone, clean_code),
    )
    row = cursor.fetchone()
    if not row:
        raise ServiceError("نوبتی با این شماره موبایل و کد پیگیری یافت نشد.", status_code=404)
    return row


def list_appointments_by_date(date: str) -> list[dict]:
    """دریافت لیست نوبت‌های یک تاریخ مشخص به ترتیب ساعت حضور همراه با مدت، هزینه کل و کد پیگیری"""
    date_str = validate_query_date(date)

    conn = open_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT id, name, phone, service_name, date, time, status, created_at, duration, total_price, tracking_code
            FROM appointments
            WHERE date = ?
            ORDER BY time ASC
            """,
            (date_str,),
        )
        rows = cursor.fetchall()
        services_by_apt = _fetch_services_map(cursor, [row["id"] for row in rows])
        return [_format_appointment_row(row, services_by_apt.get(row["id"], [])) for row in rows]
    finally:
        conn.close()


def track_customer_appointment(phone: str, tracking_code: str) -> dict:
    """رهگیری اختصاصی یک نوبت با شماره موبایل و کد پیگیری ۶ رقمی همراه با وضعیت مهلت لغو R9"""
    clean_phone, clean_code = _validate_lookup_inputs(phone, tracking_code)

    conn = open_db_connection()
    try:
        row = _get_appointment_by_phone_and_code(conn, clean_phone, clean_code)
        deadline_hours = get_settings_from_conn(conn)["cancellation_deadline_hours"]
        cursor = conn.cursor()
        services_by_apt = _fetch_services_map(cursor, [row["id"]])
        formatted = _format_appointment_row(row, services_by_apt.get(row["id"], []))
    finally:
        conn.close()

    can_cancel, cancel_reason, deadline_str, deadline_hours = _evaluate_customer_cancellation(row, deadline_hours)
    return {
        "status": "success",
        "appointment": {
            **formatted,
            "can_cancel": can_cancel,
            "cancel_disabled_reason": cancel_reason,
            "cancellation_deadline": deadline_str,
            "cancellation_deadline_hours": deadline_hours,
        },
    }


def cancel_customer_appointment(phone: str, tracking_code: str) -> dict:
    """لغو نوبت توسط مشتری در صورت تطابق موبایل/کد پیگیری و رعایت مهلت قانون R9"""
    clean_phone, clean_code = _validate_lookup_inputs(phone, tracking_code)

    conn = open_db_connection()
    try:
        row = _get_appointment_by_phone_and_code(conn, clean_phone, clean_code)
        deadline_hours = get_settings_from_conn(conn)["cancellation_deadline_hours"]
        can_cancel, cancel_reason, _, _ = _evaluate_customer_cancellation(row, deadline_hours)
        if not can_cancel:
            raise ServiceError(cancel_reason or "امکان لغو این نوبت وجود ندارد.", status_code=400)

        cursor = conn.cursor()
        cursor.execute(
            "UPDATE appointments SET status = 'cancelled' WHERE id = ?",
            (row["id"],),
        )
        conn.commit()
    finally:
        conn.close()

    logger.info(
        "نوبت توسط مشتری لغو شد | id=%s code=%s date=%s time=%s",
        row["id"],
        clean_code,
        row["date"],
        row["time"],
    )

    tracked = track_customer_appointment(clean_phone, clean_code)
    return {
        "status": "success",
        "message": "نوبت شما با موفقیت لغو شد و بازه زمانی آن آزاد گردید.",
        "appointment": tracked["appointment"],
    }


def cancel_appointment_by_id(appointment_id: int) -> dict:
    """لغو نوبت توسط مدیر بر اساس قانون R4: تغییر وضعیت به cancelled بدون حذف رکورد"""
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
