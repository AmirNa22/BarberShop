import logging
from datetime import datetime
from schemas.appointments import AppointmentCreate, parse_iso_date
from services import ServiceError, open_db_connection
from services.working_hours_service import get_date_schedule, validate_slot_for_booking

logger = logging.getLogger("barbershop.booking")


def validate_query_date(date: str) -> str:
    """اعتبارسنجی تاریخ ارسالی در Query Parameter"""
    date_str = (date or "").strip()
    if not date_str:
        raise ServiceError("پارامتر date الزامی است.", status_code=400, field="date")
    try:
        return parse_iso_date(date_str)
    except ValueError as exc:
        raise ServiceError(str(exc), status_code=422, field="date")


def get_slots_availability(date: str) -> dict:
    """محاسبه پویا اسلات‌های آزاد بر اساس ساعات کاری هفته، تعطیلات، مرخصی و نوبت‌های فعال"""
    date_str = validate_query_date(date)

    conn = open_db_connection()
    try:
        schedule = get_date_schedule(conn, date_str)
        if schedule["is_closed"]:
            return {
                "date": date_str,
                "is_closed": True,
                "closure_reason": schedule["closure_reason"],
                "slots": [],
            }

        cursor = conn.cursor()
        cursor.execute(
            "SELECT time FROM appointments WHERE date = ? AND status = 'active'",
            (date_str,),
        )
        booked_times = {row["time"] for row in cursor.fetchall()}
    finally:
        conn.close()

    slots = [
        {
            "time": slot,
            "available": (slot not in booked_times) and (slot not in schedule["blocked_by_leave"]),
        }
        for slot in schedule["day_slots"]
    ]
    return {
        "date": date_str,
        "is_closed": False,
        "closure_reason": None,
        "slots": slots,
    }


def create_new_appointment(payload: AppointmentCreate) -> dict:
    """اعتبارسنجی قوانین کسب‌وکار (از جمله ساعات کاری، تعطیلی و مرخصی R7) و ثبت نوبت"""
    try:
        appointment_datetime = datetime.strptime(f"{payload.date} {payload.time}", "%Y-%m-%d %H:%M")
    except ValueError:
        raise ServiceError("فرمت تاریخ یا ساعت صحیح نمی‌باشد.", status_code=422, field="date")

    # قانون R3: ممانعت از رزرو در گذشته
    if appointment_datetime < datetime.now():
        raise ServiceError("امکان رزرو برای تاریخ یا ساعت گذشته وجود ندارد.", status_code=400, field="time")

    conn = open_db_connection()
    try:
        # بررسی ساعات کاری روز، تعطیلات و مرخصی‌های ساعتی (قوانین R6 و R7)
        validate_slot_for_booking(conn, payload.date, payload.time)

        cursor = conn.cursor()

        # بررسی وجود واقعی و فعال بودن خدمت در پایگاه‌داده
        cursor.execute(
            "SELECT id, is_active FROM services WHERE name = ?",
            (payload.service_name,),
        )
        service_row = cursor.fetchone()
        if not service_row:
            raise ServiceError(
                "خدمت انتخاب‌شده در فهرست خدمات سامانه وجود ندارد.",
                status_code=422,
                field="service_name",
            )
        if not service_row["is_active"]:
            raise ServiceError(
                "این خدمت در حال حاضر غیرفعال است و امکان رزرو آن وجود ندارد.",
                status_code=422,
                field="service_name",
            )

        # قانون R2: بررسی عدم تداخل نوبت در همان اسلات فعال
        cursor.execute(
            "SELECT id FROM appointments WHERE date = ? AND time = ? AND status = 'active'",
            (payload.date, payload.time),
        )
        existing_appointment = cursor.fetchone()
        if existing_appointment:
            raise ServiceError(
                "این ساعت قبلاً رزرو شده است. لطفاً بازه زمانی دیگری را انتخاب نمایید.",
                status_code=409,
                field="time",
            )

        cursor.execute(
            """
            INSERT INTO appointments (name, phone, service_name, date, time, status)
            VALUES (?, ?, ?, ?, ?, 'active')
            """,
            (payload.name, payload.phone, payload.service_name, payload.date, payload.time),
        )
        conn.commit()
        appointment_id = cursor.lastrowid
    finally:
        conn.close()

    logger.info(
        "نوبت جدید ثبت شد | id=%s date=%s time=%s service=%s",
        appointment_id,
        payload.date,
        payload.time,
        payload.service_name,
    )

    return {
        "status": "success",
        "message": "نوبت شما با موفقیت ثبت شد.",
        "appointment": {
            "id": appointment_id,
            "name": payload.name,
            "phone": payload.phone,
            "service_name": payload.service_name,
            "date": payload.date,
            "time": payload.time,
            "status": "active",
        },
    }
