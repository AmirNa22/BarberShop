import logging
from datetime import datetime
from database import generate_unique_tracking_code
from schemas.appointments import AppointmentCreate, parse_iso_date
from services import ServiceError, open_db_connection
from services.working_hours_service import (
    DEFAULT_DURATION_MINUTES,
    generate_slot_grid,
    get_date_schedule,
    intervals_overlap,
    minutes_to_time,
    time_to_minutes,
    validate_interval_for_booking,
)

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


def _parse_service_ids_param(raw_service_ids: list[str] | None) -> list[int] | None:
    """پارس و یکتاسازی شناسه خدمات ارسالی در Query Parameter (فرمت لیست یا کاما)"""
    if raw_service_ids is None:
        return None

    parsed_ids: list[int] = []
    for raw_item in raw_service_ids:
        for token in (raw_item or "").split(","):
            cleaned = token.strip()
            if not cleaned:
                continue
            try:
                val = int(cleaned)
            except ValueError:
                raise ServiceError(
                    "شناسه خدمات انتخاب‌شده باید عدد صحیح مثبت باشد.",
                    status_code=422,
                    field="service_ids",
                )
            if val <= 0:
                raise ServiceError(
                    "شناسه خدمات انتخاب‌شده باید بزرگ‌تر از صفر باشد.",
                    status_code=422,
                    field="service_ids",
                )
            parsed_ids.append(val)

    if not parsed_ids:
        raise ServiceError(
            "انتخاب حداقل یک خدمت الزامی است.",
            status_code=422,
            field="service_ids",
        )

    return list(dict.fromkeys(parsed_ids))


def _row_to_service_dict(row) -> dict:
    return {
        "id": row["id"],
        "name": row["name"],
        "price": row["price"],
        "duration": row["duration"],
        "is_active": bool(row["is_active"]),
    }


def _resolve_services_by_ids(conn, service_ids: list[int]) -> list[dict]:
    """واکشی و بررسی فعال بودن تمام خدمات انتخاب‌شده بر اساس شناسه"""
    placeholders = ",".join("?" for _ in service_ids)
    cursor = conn.cursor()
    cursor.execute(
        f"SELECT id, name, price, duration, is_active FROM services WHERE id IN ({placeholders})",
        tuple(service_ids),
    )
    rows_by_id = {row["id"]: row for row in cursor.fetchall()}

    resolved: list[dict] = []
    for sid in service_ids:
        row = rows_by_id.get(sid)
        if not row:
            raise ServiceError(
                "برخی از خدمات انتخاب‌شده در فهرست خدمات سامانه وجود ندارد.",
                status_code=422,
                field="service_ids",
            )
        if not row["is_active"]:
            raise ServiceError(
                f"خدمت «{row['name']}» در حال حاضر غیرفعال است و امکان رزرو آن وجود ندارد.",
                status_code=422,
                field="service_ids",
            )
        resolved.append(_row_to_service_dict(row))
    return resolved


def _resolve_service_by_name(conn, service_name: str) -> list[dict]:
    """واکشی و بررسی فعال بودن یک خدمت بر اساس نام (سازگاری با درخواست‌های تک‌خدمت)"""
    cursor = conn.cursor()
    cursor.execute(
        "SELECT id, name, price, duration, is_active FROM services WHERE name = ?",
        (service_name,),
    )
    row = cursor.fetchone()
    if not row:
        raise ServiceError(
            "خدمت انتخاب‌شده در فهرست خدمات سامانه وجود ندارد.",
            status_code=422,
            field="service_name",
        )
    if not row["is_active"]:
        raise ServiceError(
            "این خدمت در حال حاضر غیرفعال است و امکان رزرو آن وجود ندارد.",
            status_code=422,
            field="service_name",
        )
    return [_row_to_service_dict(row)]


def get_slots_availability(date: str, raw_service_ids: list[str] | None = None) -> dict:
    """محاسبه نقاط شروع آزاد با رعایت قوانین R3، R5 (همپوشانی مدت واقعی)، R6 (ساعت کاری) و R7 (تعطیلی/مرخصی)"""
    date_str = validate_query_date(date)
    parsed_ids = _parse_service_ids_param(raw_service_ids)

    conn = open_db_connection()
    try:
        if parsed_ids is not None:
            selected_services = _resolve_services_by_ids(conn, parsed_ids)
            total_duration = sum(s["duration"] for s in selected_services)
            total_price = sum(s["price"] for s in selected_services)
        else:
            total_duration = DEFAULT_DURATION_MINUTES
            total_price = 0

        schedule = get_date_schedule(conn, date_str)
        if schedule["is_closed"]:
            return {
                "date": date_str,
                "is_closed": True,
                "closure_reason": schedule["closure_reason"],
                "total_duration": total_duration,
                "total_price": total_price,
                "working_hours": None,
                "slots": [],
            }

        cursor = conn.cursor()
        cursor.execute(
            "SELECT time, duration FROM appointments WHERE date = ? AND status = 'active'",
            (date_str,),
        )
        booked_ranges = [
            (
                time_to_minutes(row["time"]),
                time_to_minutes(row["time"]) + (row["duration"] or DEFAULT_DURATION_MINUTES),
            )
            for row in cursor.fetchall()
        ]
    finally:
        conn.close()

    work_end_mins = time_to_minutes(schedule["end_time"])
    leave_ranges = schedule["leave_ranges"]
    now = datetime.now()

    slots: list[dict] = []
    for start_mins in generate_slot_grid(schedule["start_time"], schedule["end_time"]):
        end_mins = start_mins + total_duration
        # قانون R6: نوبت باید به‌طور کامل تا قبل از ساعت پایان کار تمام شود
        if end_mins > work_end_mins:
            continue

        slot_str = minutes_to_time(start_mins)
        # قانون R3 و R8: نمایش ندادن ساعت‌های گذشته در روز جاری
        if datetime.strptime(f"{date_str} {slot_str}", "%Y-%m-%d %H:%M") < now:
            continue

        # قانون R7: بررسی تداخل بازه کامل [start_mins, end_mins) با مرخصی‌های ساعتی
        if any(intervals_overlap(start_mins, end_mins, l_start, l_end) for l_start, l_end in leave_ranges):
            continue

        # قانون R5: بررسی تداخل بازه کامل [start_mins, end_mins) با نوبت‌های فعال دیگر
        if any(intervals_overlap(start_mins, end_mins, b_start, b_end) for b_start, b_end in booked_ranges):
            continue

        slots.append(
            {
                "time": slot_str,
                "end_time": minutes_to_time(end_mins),
                "available": True,
            }
        )

    return {
        "date": date_str,
        "is_closed": False,
        "closure_reason": None,
        "total_duration": total_duration,
        "total_price": total_price,
        "working_hours": {
            "start_time": schedule["start_time"],
            "end_time": schedule["end_time"],
        },
        "slots": slots,
    }


def create_new_appointment(payload: AppointmentCreate) -> dict:
    """اعتبارسنجی قطعی قوانین R3 و R5 تا R8 و ثبت نوبت یک یا چندخدمتی در پایگاه‌داده"""
    try:
        appointment_datetime = datetime.strptime(f"{payload.date} {payload.time}", "%Y-%m-%d %H:%M")
    except ValueError:
        raise ServiceError("فرمت تاریخ یا ساعت صحیح نمی‌باشد.", status_code=422, field="date")

    # قانون R3: ممانعت از رزرو در گذشته
    if appointment_datetime < datetime.now():
        raise ServiceError("امکان رزرو برای تاریخ یا ساعت گذشته وجود ندارد.", status_code=400, field="time")

    conn = open_db_connection()
    try:
        # قفل نوشتن تراکنش برای جلوگیری از ثبت هم‌زمان نوبت‌های متداخل (Race Condition)
        conn.execute("BEGIN IMMEDIATE")

        # واکشی خدمات انتخاب‌شده (پشتیبانی از service_ids و همچنین service_name تکی)
        if payload.service_ids:
            selected_services = _resolve_services_by_ids(conn, payload.service_ids)
        elif payload.service_name:
            selected_services = _resolve_service_by_name(conn, payload.service_name)
        else:
            raise ServiceError("انتخاب حداقل یک خدمت الزامی است.", status_code=422, field="service_ids")

        total_duration = sum(s["duration"] for s in selected_services)
        total_price = sum(s["price"] for s in selected_services)
        combined_service_name = " + ".join(s["name"] for s in selected_services)

        # بررسی ساعات کاری روز، تعطیلات و مرخصی‌های ساعتی برای بازه کامل نوبت (قوانین R6 و R7)
        validate_interval_for_booking(conn, payload.date, payload.time, total_duration)

        start_mins = time_to_minutes(payload.time)
        end_mins = start_mins + total_duration
        end_time_str = minutes_to_time(end_mins)

        # قانون R5: بررسی همپوشانی با تمام نوبت‌های فعال آن روز
        cursor = conn.cursor()
        cursor.execute(
            "SELECT id, time, duration FROM appointments WHERE date = ? AND status = 'active'",
            (payload.date,),
        )
        for existing in cursor.fetchall():
            existing_start = time_to_minutes(existing["time"])
            existing_end = existing_start + (existing["duration"] or DEFAULT_DURATION_MINUTES)
            if intervals_overlap(start_mins, end_mins, existing_start, existing_end):
                raise ServiceError(
                    "این بازه زمانی با نوبت دیگری تداخل دارد. لطفاً ساعت دیگری را انتخاب نمایید.",
                    status_code=409,
                    field="time",
                )

        tracking_code = generate_unique_tracking_code(cursor)
        cursor.execute(
            """
            INSERT INTO appointments (name, phone, service_name, date, time, status, duration, total_price, tracking_code)
            VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?)
            """,
            (
                payload.name,
                payload.phone,
                combined_service_name,
                payload.date,
                payload.time,
                total_duration,
                total_price,
                tracking_code,
            ),
        )
        appointment_id = cursor.lastrowid

        cursor.executemany(
            """
            INSERT INTO appointment_services (appointment_id, service_id, service_name, price, duration)
            VALUES (?, ?, ?, ?, ?)
            """,
            [
                (appointment_id, s["id"], s["name"], s["price"], s["duration"])
                for s in selected_services
            ],
        )
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

    logger.info(
        "نوبت جدید ثبت شد | id=%s code=%s date=%s time=%s end=%s duration=%s services=%s",
        appointment_id,
        tracking_code,
        payload.date,
        payload.time,
        end_time_str,
        total_duration,
        combined_service_name,
    )

    return {
        "status": "success",
        "message": "نوبت شما با موفقیت ثبت شد.",
        "appointment": {
            "id": appointment_id,
            "tracking_code": tracking_code,
            "name": payload.name,
            "phone": payload.phone,
            "service_name": combined_service_name,
            "date": payload.date,
            "time": payload.time,
            "end_time": end_time_str,
            "duration": total_duration,
            "total_price": total_price,
            "services": [
                {
                    "id": s["id"],
                    "name": s["name"],
                    "price": s["price"],
                    "duration": s["duration"],
                }
                for s in selected_services
            ],
            "status": "active",
        },
    }
