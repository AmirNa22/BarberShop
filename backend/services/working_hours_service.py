import logging
from datetime import datetime
from schemas.working_hours import TimeOffCreateRequest, WorkingHoursUpdateRequest
from services import ServiceError, open_db_connection

logger = logging.getLogger("barbershop.working_hours")

PERSIAN_DAY_NAMES = [
    "شنبه",
    "یکشنبه",
    "دوشنبه",
    "سه‌شنبه",
    "چهارشنبه",
    "پنج‌شنبه",
    "جمعه",
]

SLOT_MINUTES = 15
DEFAULT_DURATION_MINUTES = 30


def get_persian_day_of_week(date_str: str) -> int:
    """تبدیل تاریخ YYYY-MM-DD به شماره روز هفته ایرانی (۰=شنبه تا ۶=جمعه)"""
    dt = datetime.strptime(date_str, "%Y-%m-%d")
    return (dt.weekday() + 2) % 7


def time_to_minutes(time_str: str) -> int:
    hours, minutes = map(int, time_str.split(":"))
    return hours * 60 + minutes


def minutes_to_time(total_minutes: int) -> str:
    return f"{total_minutes // 60:02d}:{total_minutes % 60:02d}"


def generate_slot_grid(start_time: str, end_time: str) -> list[int]:
    """تولید نقاط شروع ۱۵ دقیقه‌ای (:00، :15، :30، :45) که درون [start_time, end_time) قرار دارند"""
    start_mins = time_to_minutes(start_time)
    end_mins = time_to_minutes(end_time)
    # گرد کردن رو به بالا به اولین مضرب ۱۵ دقیقه
    cur = ((start_mins + SLOT_MINUTES - 1) // SLOT_MINUTES) * SLOT_MINUTES
    points: list[int] = []
    while cur < end_mins:
        points.append(cur)
        cur += SLOT_MINUTES
    return points


def generate_slots_for_window(start_time: str, end_time: str) -> list[str]:
    """تولید تمام نقاط شروع ۱۵ دقیقه‌ای که حداقل ۱۵ دقیقه تا پایان بازه [start_time, end_time] جا دارند"""
    end_mins = time_to_minutes(end_time)
    return [
        minutes_to_time(cur)
        for cur in generate_slot_grid(start_time, end_time)
        if cur + SLOT_MINUTES <= end_mins
    ]


def intervals_overlap(a_start: int, a_end: int, b_start: int, b_end: int) -> bool:
    return a_start < b_end and a_end > b_start


def get_date_schedule(conn, date_str: str) -> dict:
    """محاسبه وضعیت باز/تعطیل، ساعت کاری، اسلات‌ها و بازه‌های مرخصی برای یک تاریخ مشخص"""
    day_index = get_persian_day_of_week(date_str)
    day_name = PERSIAN_DAY_NAMES[day_index]

    cursor = conn.cursor()
    cursor.execute(
        "SELECT day_of_week, start_time, end_time, is_closed FROM working_hours WHERE day_of_week = ?",
        (day_index,),
    )
    wh_row = cursor.fetchone()

    if not wh_row:
        start_time, end_time, weekday_closed = "10:00", "20:00", (day_index == 6)
    else:
        start_time = wh_row["start_time"]
        end_time = wh_row["end_time"]
        weekday_closed = bool(wh_row["is_closed"])

    cursor.execute(
        "SELECT id, is_full_day, start_time, end_time, reason FROM time_off WHERE date = ? ORDER BY id ASC",
        (date_str,),
    )
    time_off_rows = cursor.fetchall()

    full_day_off = next((r for r in time_off_rows if r["is_full_day"]), None)
    if weekday_closed:
        return {
            "day_of_week": day_index,
            "day_name": day_name,
            "is_closed": True,
            "closure_reason": f"روزهای {day_name} تعطیل است.",
            "start_time": None,
            "end_time": None,
            "leave_ranges": [],
            "day_slots": [],
            "blocked_by_leave": set(),
        }

    if full_day_off:
        reason_suffix = f" ({full_day_off['reason']})" if full_day_off["reason"] else ""
        return {
            "day_of_week": day_index,
            "day_name": day_name,
            "is_closed": True,
            "closure_reason": f"این تاریخ تعطیل اعلام شده است{reason_suffix}.",
            "start_time": None,
            "end_time": None,
            "leave_ranges": [],
            "day_slots": [],
            "blocked_by_leave": set(),
        }

    day_slots = generate_slots_for_window(start_time, end_time)
    leave_ranges = [
        (time_to_minutes(r["start_time"]), time_to_minutes(r["end_time"]))
        for r in time_off_rows
        if not r["is_full_day"] and r["start_time"] and r["end_time"]
    ]

    blocked_by_leave: set[str] = set()
    for slot in day_slots:
        s_start = time_to_minutes(slot)
        s_end = s_start + SLOT_MINUTES
        if any(intervals_overlap(s_start, s_end, l_start, l_end) for l_start, l_end in leave_ranges):
            blocked_by_leave.add(slot)

    return {
        "day_of_week": day_index,
        "day_name": day_name,
        "is_closed": False,
        "closure_reason": None,
        "start_time": start_time,
        "end_time": end_time,
        "leave_ranges": leave_ranges,
        "day_slots": day_slots,
        "blocked_by_leave": blocked_by_leave,
    }


def validate_interval_for_booking(conn, date_str: str, time_str: str, duration_minutes: int) -> dict:
    """اعتبارسنجی بازه کامل نوبت [start, start + duration) در برابر قوانین R6 و R7"""
    schedule = get_date_schedule(conn, date_str)
    if schedule["is_closed"]:
        raise ServiceError(schedule["closure_reason"], status_code=400, field="time")

    start_mins = time_to_minutes(time_str)
    end_mins = start_mins + duration_minutes
    work_start = time_to_minutes(schedule["start_time"])
    work_end = time_to_minutes(schedule["end_time"])

    if start_mins < work_start or start_mins >= work_end:
        raise ServiceError(
            "ساعت انتخابی خارج از ساعات کاری این روز است.",
            status_code=400,
            field="time",
        )

    if end_mins > work_end:
        raise ServiceError(
            f"مدت‌زمان خدمات انتخاب‌شده ({duration_minutes} دقیقه) از ساعت پایان کاری این روز ({schedule['end_time']}) عبور می‌کند.",
            status_code=400,
            field="time",
        )

    if any(intervals_overlap(start_mins, end_mins, l_start, l_end) for l_start, l_end in schedule["leave_ranges"]):
        raise ServiceError(
            "بازه زمانی این نوبت با ساعت مرخصی آرایشگر تداخل دارد و امکان رزرو وجود ندارد.",
            status_code=400,
            field="time",
        )

    return schedule


def validate_slot_for_booking(conn, date_str: str, time_str: str) -> None:
    """اعتبارسنجی قانون R6 و R7 برای یک اسلات پیش‌فرض ۳۰ دقیقه‌ای"""
    validate_interval_for_booking(conn, date_str, time_str, DEFAULT_DURATION_MINUTES)


def _format_affected(rows) -> list[dict]:
    return [
        {
            "id": r["id"],
            "name": r["name"],
            "date": r["date"],
            "time": r["time"],
            "service_name": r["service_name"],
        }
        for r in rows
    ]


def _build_conflict_warning(affected: list[dict]) -> str | None:
    if not affected:
        return None
    return (
        f"هشدار: {len(affected)} نوبت فعال از قبل در این بازه ثبت شده است. "
        "هیچ نوبتی به‌صورت خودکار لغو نشد؛ در صورت نیاز از بخش مدیریت نوبت‌ها با مشتریان هماهنگ و لغو کنید."
    )


def list_working_hours() -> list[dict]:
    """دریافت برنامه ساعات کاری ۷ روز هفته به ترتیب از شنبه تا جمعه"""
    conn = open_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT day_of_week, start_time, end_time, is_closed FROM working_hours ORDER BY day_of_week ASC"
        )
        rows = cursor.fetchall()
        return [
            {
                "day_of_week": r["day_of_week"],
                "day_name": PERSIAN_DAY_NAMES[r["day_of_week"]],
                "start_time": r["start_time"],
                "end_time": r["end_time"],
                "is_closed": bool(r["is_closed"]),
            }
            for r in rows
        ]
    finally:
        conn.close()


def update_working_hours(payload: WorkingHoursUpdateRequest) -> dict:
    """به‌روزرسانی برنامه هفتگی و هشدار در صورت تداخل با نوبت‌های فعال آینده (بدون لغو خودکار)"""
    today_str = datetime.now().strftime("%Y-%m-%d")
    affected_rows = []

    conn = open_db_connection()
    try:
        cursor = conn.cursor()
        for day in payload.days:
            cursor.execute(
                """
                INSERT INTO working_hours (day_of_week, start_time, end_time, is_closed)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(day_of_week) DO UPDATE SET
                    start_time = excluded.start_time,
                    end_time = excluded.end_time,
                    is_closed = excluded.is_closed
                """,
                (day.day_of_week, day.start_time, day.end_time, 1 if day.is_closed else 0),
            )
        conn.commit()

        # بررسی نوبت‌های فعال آینده روی روزهای تغییریافته (با در نظر گرفتن مدت واقعی هر نوبت)
        updated_by_day = {d.day_of_week: d for d in payload.days}
        cursor.execute(
            "SELECT id, name, date, time, service_name, duration FROM appointments WHERE status = 'active' AND date >= ? ORDER BY date ASC, time ASC",
            (today_str,),
        )
        for apt in cursor.fetchall():
            apt_day = get_persian_day_of_week(apt["date"])
            if apt_day not in updated_by_day:
                continue
            rule = updated_by_day[apt_day]
            if rule.is_closed:
                affected_rows.append(apt)
            else:
                apt_start = time_to_minutes(apt["time"])
                apt_end = apt_start + (apt["duration"] or DEFAULT_DURATION_MINUTES)
                wh_start = time_to_minutes(rule.start_time)
                wh_end = time_to_minutes(rule.end_time)
                if apt_start < wh_start or apt_end > wh_end:
                    affected_rows.append(apt)
    finally:
        conn.close()

    affected = _format_affected(affected_rows)
    logger.info("ساعات کاری هفتگی به‌روزرسانی شد | affected_appointments=%s", len(affected))
    return {
        "status": "success",
        "message": "برنامه ساعات کاری با موفقیت ذخیره شد.",
        "days": list_working_hours(),
        "affected_appointments_count": len(affected),
        "affected_appointments": affected,
        "warning": _build_conflict_warning(affected),
    }


def list_time_off() -> list[dict]:
    """دریافت لیست تعطیلات و مرخصی‌های ساعتی ثبت‌شده"""
    conn = open_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT id, date, is_full_day, start_time, end_time, reason, created_at FROM time_off ORDER BY date ASC, id ASC"
        )
        return [
            {
                "id": r["id"],
                "date": r["date"],
                "day_name": PERSIAN_DAY_NAMES[get_persian_day_of_week(r["date"])],
                "is_full_day": bool(r["is_full_day"]),
                "start_time": r["start_time"],
                "end_time": r["end_time"],
                "reason": r["reason"],
                "created_at": r["created_at"],
            }
            for r in cursor.fetchall()
        ]
    finally:
        conn.close()


def create_time_off(payload: TimeOffCreateRequest) -> dict:
    """ثبت تعطیلی کل روز یا مرخصی چندساعته و هشدار در صورت وجود نوبت قبلی بدون لغو خودکار"""
    conn = open_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            INSERT INTO time_off (date, is_full_day, start_time, end_time, reason)
            VALUES (?, ?, ?, ?, ?)
            """,
            (
                payload.date,
                1 if payload.is_full_day else 0,
                payload.start_time,
                payload.end_time,
                payload.reason,
            ),
        )
        conn.commit()
        new_id = cursor.lastrowid

        cursor.execute(
            "SELECT id, name, date, time, service_name, duration FROM appointments WHERE status = 'active' AND date = ? ORDER BY time ASC",
            (payload.date,),
        )
        day_apts = cursor.fetchall()

        if payload.is_full_day:
            affected_rows = day_apts
        else:
            l_start = time_to_minutes(payload.start_time)
            l_end = time_to_minutes(payload.end_time)
            affected_rows = [
                apt
                for apt in day_apts
                if intervals_overlap(
                    time_to_minutes(apt["time"]),
                    time_to_minutes(apt["time"]) + (apt["duration"] or DEFAULT_DURATION_MINUTES),
                    l_start,
                    l_end,
                )
            ]

        cursor.execute(
            "SELECT id, date, is_full_day, start_time, end_time, reason, created_at FROM time_off WHERE id = ?",
            (new_id,),
        )
        row = cursor.fetchone()
        created = {
            "id": row["id"],
            "date": row["date"],
            "day_name": PERSIAN_DAY_NAMES[get_persian_day_of_week(row["date"])],
            "is_full_day": bool(row["is_full_day"]),
            "start_time": row["start_time"],
            "end_time": row["end_time"],
            "reason": row["reason"],
            "created_at": row["created_at"],
        }
    finally:
        conn.close()

    affected = _format_affected(affected_rows)
    logger.info(
        "تعطیلی/مرخصی ثبت شد | id=%s date=%s full_day=%s affected=%s",
        new_id,
        payload.date,
        payload.is_full_day,
        len(affected),
    )
    return {
        "status": "success",
        "message": "تعطیلی یا مرخصی با موفقیت ثبت شد.",
        "time_off": created,
        "affected_appointments_count": len(affected),
        "affected_appointments": affected,
        "warning": _build_conflict_warning(affected),
    }


def delete_time_off(time_off_id: int) -> dict:
    """حذف یک تعطیلی یا مرخصی ثبت‌شده"""
    conn = open_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT id, date FROM time_off WHERE id = ?", (time_off_id,))
        row = cursor.fetchone()
        if not row:
            raise ServiceError("رکورد تعطیلی یا مرخصی مورد نظر یافت نشد.", status_code=404)
        cursor.execute("DELETE FROM time_off WHERE id = ?", (time_off_id,))
        conn.commit()
    finally:
        conn.close()

    logger.info("تعطیلی/مرخصی حذف شد | id=%s date=%s", time_off_id, row["date"])
    return {"status": "success", "message": "تعطیلی یا مرخصی با موفقیت حذف شد.", "id": time_off_id}
