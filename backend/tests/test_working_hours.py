from datetime import datetime, timedelta


def next_weekday_date(python_weekday: int, min_days_ahead: int = 2) -> str:
    """یافتن اولین تاریخ آینده با روز هفته مشخص پایتون (0=دوشنبه ... 4=جمعه، 5=شنبه)"""
    dt = datetime.now() + timedelta(days=min_days_ahead)
    while dt.weekday() != python_weekday:
        dt += timedelta(days=1)
    return dt.strftime("%Y-%m-%d")


def test_working_hours_endpoints_require_auth(client):
    """مسیرهای مدیریتی ساعات کاری و مرخصی بدون توکن باید با 401 رد شوند"""
    assert client.get("/api/admin/working-hours").status_code == 401
    assert client.put("/api/admin/working-hours", json={"days": []}).status_code == 401
    assert client.get("/api/admin/time-off").status_code == 401
    assert client.post("/api/admin/time-off", json={"date": "2027-01-01", "is_full_day": True}).status_code == 401
    assert client.delete("/api/admin/time-off/1").status_code == 401


def test_default_schedule_sat_to_thu_open_and_friday_closed_r7(client, admin_headers):
    """پیش‌فرض: شنبه تا پنج‌شنبه ۱۰-۲۰ باز و جمعه تعطیل؛ رزرو در جمعه باید رد شود"""
    wh_res = client.get("/api/admin/working-hours", headers=admin_headers)
    assert wh_res.status_code == 200
    days = wh_res.json()
    assert len(days) == 7
    assert all(not d["is_closed"] and d["start_time"] == "10:00" and d["end_time"] == "20:00" for d in days[:6])
    assert days[6]["day_name"] == "جمعه"
    assert days[6]["is_closed"] is True

    friday_date = next_weekday_date(4)
    slots_res = client.get("/api/available-slots", params={"date": friday_date})
    assert slots_res.status_code == 200
    assert slots_res.json()["is_closed"] is True
    assert slots_res.json()["slots"] == []

    book_res = client.post(
        "/api/appointments",
        json={
            "name": "سجاد رضایی",
            "phone": "09123456789",
            "service_name": "اصلاح مو",
            "date": friday_date,
            "time": "11:00",
        },
    )
    assert book_res.status_code == 400
    assert "جمعه" in book_res.json()["message"]


def test_shorten_thursday_working_hours_blocks_after_14(client, admin_headers):
    """اگر پنج‌شنبه ۱۰ تا ۱۴ شود، بعد از ۱۴ نوبتی نباید دیده یا ثبت شود"""
    # پنج‌شنبه در تقویم ایرانی = day_of_week 5، و در پایتون weekday = 3
    put_res = client.put(
        "/api/admin/working-hours",
        headers=admin_headers,
        json={
            "days": [
                {"day_of_week": 5, "start_time": "10:00", "end_time": "14:00", "is_closed": False}
            ]
        },
    )
    assert put_res.status_code == 200

    thursday_date = next_weekday_date(3)
    slots_res = client.get("/api/available-slots", params={"date": thursday_date})
    times = [s["time"] for s in slots_res.json()["slots"]]
    assert "13:30" in times
    assert "14:00" not in times

    rejected = client.post(
        "/api/appointments",
        json={
            "name": "مهدی کریمی",
            "phone": "09123456789",
            "service_name": "اصلاح مو",
            "date": thursday_date,
            "time": "14:00",
        },
    )
    assert rejected.status_code == 400
    assert "خارج از ساعات کاری" in rejected.json()["message"]


def test_full_day_closure_and_hourly_leave_rules_r7(client, admin_headers):
    """تعطیلی کل تاریخ خاص و مرخصی چندساعته (۱۴ تا ۱۶) باید رزرو را مسدود کنند"""
    tuesday_date = next_weekday_date(1)
    wednesday_date = next_weekday_date(2)

    # ۱. تعطیلی کل روز سه‌شنبه
    full_off = client.post(
        "/api/admin/time-off",
        headers=admin_headers,
        json={"date": tuesday_date, "is_full_day": True, "reason": "تعطیلی خاص"},
    )
    assert full_off.status_code == 201
    tue_slots = client.get("/api/available-slots", params={"date": tuesday_date}).json()
    assert tue_slots["is_closed"] is True
    assert tue_slots["slots"] == []

    tue_book = client.post(
        "/api/appointments",
        json={
            "name": "علی مرادی",
            "phone": "09123456789",
            "service_name": "اصلاح مو",
            "date": tuesday_date,
            "time": "11:00",
        },
    )
    assert tue_book.status_code == 400

    # ۲. مرخصی ساعتی ۱۴ تا ۱۶ روی چهارشنبه
    hourly_off = client.post(
        "/api/admin/time-off",
        headers=admin_headers,
        json={
            "date": wednesday_date,
            "is_full_day": False,
            "start_time": "14:00",
            "end_time": "16:00",
            "reason": "کار بانکی",
        },
    )
    assert hourly_off.status_code == 201
    time_off_id = hourly_off.json()["time_off"]["id"]

    wed_slots = {
        s["time"]: s["available"]
        for s in client.get("/api/available-slots", params={"date": wednesday_date}).json()["slots"]
    }
    assert wed_slots["13:30"] is True
    assert wed_slots["14:00"] is False
    assert wed_slots["15:30"] is False
    assert wed_slots["16:00"] is True

    leave_book = client.post(
        "/api/appointments",
        json={
            "name": "امید نوری",
            "phone": "09123456789",
            "service_name": "اصلاح مو",
            "date": wednesday_date,
            "time": "14:30",
        },
    )
    assert leave_book.status_code == 400
    assert "مرخصی" in leave_book.json()["message"]

    # ساعت‌های خارج از مرخصی باید آزاد باشند
    ok_book = client.post(
        "/api/appointments",
        json={
            "name": "امید نوری",
            "phone": "09123456789",
            "service_name": "اصلاح مو",
            "date": wednesday_date,
            "time": "16:00",
        },
    )
    assert ok_book.status_code == 201

    # حذف مرخصی باید ساعت‌های ۱۴ تا ۱۵:۳۰ را دوباره آزاد کند
    del_res = client.delete(f"/api/admin/time-off/{time_off_id}", headers=admin_headers)
    assert del_res.status_code == 200
    wed_slots_after = {
        s["time"]: s["available"]
        for s in client.get("/api/available-slots", params={"date": wednesday_date}).json()["slots"]
    }
    assert wed_slots_after["14:30"] is True


def test_time_off_warns_without_auto_cancelling_existing_appointments(client, admin_headers):
    """اگر روی نوبت فعال قبلی تعطیلی یا مرخصی ثبت شود، هشدار بدهد ولی نوبت را خودکار لغو نکند"""
    monday_date = next_weekday_date(0)

    book_res = client.post(
        "/api/appointments",
        json={
            "name": "آرمان تهرانی",
            "phone": "09123456789",
            "service_name": "اصلاح مو",
            "date": monday_date,
            "time": "15:00",
        },
    )
    assert book_res.status_code == 201
    apt_id = book_res.json()["appointment"]["id"]

    leave_res = client.post(
        "/api/admin/time-off",
        headers=admin_headers,
        json={
            "date": monday_date,
            "is_full_day": False,
            "start_time": "14:00",
            "end_time": "16:00",
        },
    )
    assert leave_res.status_code == 201
    leave_data = leave_res.json()
    assert leave_data["affected_appointments_count"] == 1
    assert leave_data["affected_appointments"][0]["id"] == apt_id
    assert leave_data["warning"] is not None
    assert "خودکار لغو نشد" in leave_data["warning"]

    # اطمینان از اینکه نوبت در دیتابیس همچنان فعال مانده است
    apts = client.get("/api/appointments", params={"date": monday_date}, headers=admin_headers).json()
    assert len(apts) == 1
    assert apts[0]["id"] == apt_id
    assert apts[0]["status"] == "active"
