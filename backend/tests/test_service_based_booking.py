from datetime import datetime, timedelta


def open_future_date(days_ahead: int = 8) -> str:
    """بازگرداندن یک تاریخ آینده در روز غیرتعطیل (پیشنهاد پیش‌فرض: غیر از جمعه)"""
    dt = datetime.now() + timedelta(days=days_ahead)
    while dt.weekday() == 4:
        dt += timedelta(days=1)
    return dt.strftime("%Y-%m-%d")


def _service_map(client) -> dict[str, dict]:
    res = client.get("/api/services")
    assert res.status_code == 200
    return {s["name"]: s for s in res.json()}


def test_multi_service_booking_totals_and_validation_r8(client, admin_headers):
    """انتخاب هم‌زمان چند خدمت: محاسبه جمع مدت و هزینه، فیلتر اسلات و اعتبارسنجی ۴۲۲"""
    target_date = open_future_date()
    services = _service_map(client)
    haircut = services["اصلاح مو"]           # 30m, 250000
    beard = services["اصلاح مو و ریش"]      # 60m, 350000

    # استعلام با دو خدمت (جمع: ۹۰ دقیقه، ۶۰۰۰۰۰ تومان) با هر دو فرمت query param
    slots_res = client.get(
        "/api/available-slots",
        params={"date": target_date, "service_ids": f"{haircut['id']},{beard['id']}"},
    )
    assert slots_res.status_code == 200
    data = slots_res.json()
    assert data["total_duration"] == 90
    assert data["total_price"] == 600000
    assert data["working_hours"] == {"start_time": "10:00", "end_time": "20:00"}

    times = [s["time"] for s in data["slots"]]
    assert "18:30" in times
    assert "19:00" not in times
    assert "19:30" not in times

    # ثبت نوبت چندخدمتی
    book_res = client.post(
        "/api/appointments",
        json={
            "name": "سهراب سپهری",
            "phone": "09123456789",
            "service_ids": [haircut["id"], beard["id"]],
            "date": target_date,
            "time": "10:00",
        },
    )
    assert book_res.status_code == 201
    apt = book_res.json()["appointment"]
    assert apt["duration"] == 90
    assert apt["total_price"] == 600000
    assert apt["end_time"] == "11:30"
    assert apt["service_name"] == "اصلاح مو + اصلاح مو و ریش"
    assert len(apt["services"]) == 2

    # بررسی در لیست مدیریت نوبت‌ها
    admin_list = client.get(
        "/api/appointments",
        params={"date": target_date},
        headers=admin_headers,
    ).json()
    assert admin_list[0]["duration"] == 90
    assert admin_list[0]["end_time"] == "11:30"
    assert admin_list[0]["total_price"] == 600000

    # خدمتی که در نوبت ترکیبی استفاده شده نباید حذف شود (409)
    del_res = client.delete(f"/api/admin/services/{beard['id']}", headers=admin_headers)
    assert del_res.status_code == 409

    # ارسال لیست خالی خدمات باید با 422 رد شود
    empty_res = client.post(
        "/api/appointments",
        json={
            "name": "سهراب سپهری",
            "phone": "09123456789",
            "service_ids": [],
            "date": target_date,
            "time": "12:00",
        },
    )
    assert empty_res.status_code == 422
    assert "service_ids" in empty_res.json()["errors"]


def test_scenario_near_closing_time_r6_and_r8(client, admin_headers):
    """سناریو ۱ FRD: نزدیک ساعت پایان کار (۲۰:۰۰) با مدت‌های ۳۰، ۶۰، ۹۰، ۴۵ و ۲۰ دقیقه"""
    target_date = open_future_date(9)
    services = _service_map(client)
    s30 = services["اصلاح مو"]         # 30m
    s60 = services["اصلاح مو و ریش"]    # 60m
    s90 = services["رنگ مو"]           # 90m

    # ساخت خدمت ۴۵ دقیقه‌ای و ۲۰ دقیقه‌ای توسط مدیر
    s45 = client.post(
        "/api/admin/services",
        headers=admin_headers,
        json={"name": "پاکسازی ۴۵ دقیقه‌ای", "price": 400000, "duration": 45},
    ).json()["service"]
    s20 = client.post(
        "/api/admin/services",
        headers=admin_headers,
        json={"name": "مرتب‌سازی ۲۰ دقیقه‌ای", "price": 120000, "duration": 20},
    ).json()["service"]

    # برای ۶۰ دقیقه: ۱۹:۰۰ آزاد است، ۱۹:۳۰ جا نمی‌شود
    times_60 = [
        s["time"]
        for s in client.get(
            "/api/available-slots",
            params={"date": target_date, "service_ids": str(s60["id"])},
        ).json()["slots"]
    ]
    assert "19:00" in times_60
    assert "19:30" not in times_60

    reject_60 = client.post(
        "/api/appointments",
        json={
            "name": "کیانوش عیاری",
            "phone": "09121112233",
            "service_ids": [s60["id"]],
            "date": target_date,
            "time": "19:30",
        },
    )
    assert reject_60.status_code == 400
    assert "پایان کاری" in reject_60.json()["message"]

    # برای ۹۰ دقیقه: ۱۸:۳۰ آزاد است، ۱۹:۰۰ جا نمی‌شود
    times_90 = [
        s["time"]
        for s in client.get(
            "/api/available-slots",
            params={"date": target_date, "service_ids": str(s90["id"])},
        ).json()["slots"]
    ]
    assert "18:30" in times_90
    assert "19:00" not in times_90

    reject_90 = client.post(
        "/api/appointments",
        json={
            "name": "کیانوش عیاری",
            "phone": "09121112233",
            "service_ids": [s90["id"]],
            "date": target_date,
            "time": "19:00",
        },
    )
    assert reject_90.status_code == 400

    # برای ۴۵ دقیقه: ۱۹:۳۰ -> ۲۰:۱۵ (خارج از ساعت کار)، ۱۹:۰۰ -> ۱۹:۴۵ (مجاز)
    times_45 = [
        s["time"]
        for s in client.get(
            "/api/available-slots",
            params={"date": target_date, "service_ids": str(s45["id"])},
        ).json()["slots"]
    ]
    assert "19:15" in times_45
    assert "19:30" not in times_45

    # برای ۲۰ دقیقه: ۱۹:۳۰ -> ۱۹:۵۰ مجاز است، ولی ۱۹:۴۵ -> ۲۰:۰۵ از ۲۰:۰۰ عبور می‌کند
    times_20 = [
        s["time"]
        for s in client.get(
            "/api/available-slots",
            params={"date": target_date, "service_ids": str(s20["id"])},
        ).json()["slots"]
    ]
    assert "19:30" in times_20
    assert "19:45" not in times_20

    ok_30 = client.post(
        "/api/appointments",
        json={
            "name": "پویا امینی",
            "phone": "09129998877",
            "service_ids": [s30["id"]],
            "date": target_date,
            "time": "19:30",
        },
    )
    assert ok_30.status_code == 201


def test_scenario_gap_between_two_appointments_r5_and_r8(client, admin_headers):
    """سناریو ۲ FRD: فضای خالی بین دو نوبت، مسدود شدن نیمه دوم نوبت طولانی، و آزادسازی پس از لغو R4"""
    target_date = open_future_date(11)
    services = _service_map(client)
    s30 = services["اصلاح مو"]         # 30m
    s60 = services["اصلاح مو و ریش"]    # 60m

    # نوبت اول: ۱۰:۰۰ تا ۱۰:۳۰
    a1 = client.post(
        "/api/appointments",
        json={
            "name": "مشتری اول",
            "phone": "09120001111",
            "service_ids": [s30["id"]],
            "date": target_date,
            "time": "10:00",
        },
    )
    assert a1.status_code == 201

    # نوبت دوم: ۱۱:۰۰ تا ۱۲:۰۰ (۶۰ دقیقه‌ای)
    a2 = client.post(
        "/api/appointments",
        json={
            "name": "مشتری دوم",
            "phone": "09120002222",
            "service_ids": [s60["id"]],
            "date": target_date,
            "time": "11:00",
        },
    )
    assert a2.status_code == 201
    a2_id = a2.json()["appointment"]["id"]

    # فاصله بین ۱۰:۳۰ تا ۱۱:۰۰ دقیقاً ۳۰ دقیقه است:
    # - برای خدمت ۳۰ دقیقه‌ای: ۱۰:۳۰ آزاد است، اما ۱۱:۰۰ و ۱۱:۳۰ هر دو پر هستند
    times_30 = [
        s["time"]
        for s in client.get(
            "/api/available-slots",
            params={"date": target_date, "service_ids": str(s30["id"])},
        ).json()["slots"]
    ]
    assert "10:00" not in times_30
    assert "10:30" in times_30
    assert "11:00" not in times_30
    assert "11:30" not in times_30
    assert "12:00" in times_30

    # - برای خدمت ۶۰ دقیقه‌ای: ۱۰:۳۰ با ۱۱:۰۰-۱۲:۰۰ تداخل دارد پس نمایش داده نمی‌شود
    times_60 = [
        s["time"]
        for s in client.get(
            "/api/available-slots",
            params={"date": target_date, "service_ids": str(s60["id"])},
        ).json()["slots"]
    ]
    assert "10:30" not in times_60
    assert "12:00" in times_60

    # تلاش مستقیم در بک‌اند برای ۶۰ دقیقه در ۱۰:۳۰ باید با 409 رد شود (R5 و R8)
    overlap_gap = client.post(
        "/api/appointments",
        json={
            "name": "مشتری متداخل",
            "phone": "09120003333",
            "service_ids": [s60["id"]],
            "date": target_date,
            "time": "10:30",
        },
    )
    assert overlap_gap.status_code == 409

    # تلاش مستقیم برای ۳۰ دقیقه در ۱۱:۳۰ (نیمه دوم نوبت ۱۱:۰۰-۱۲:۰۰) باید با 409 رد شود
    overlap_mid = client.post(
        "/api/appointments",
        json={
            "name": "مشتری متداخل ۲",
            "phone": "09120004444",
            "service_ids": [s30["id"]],
            "date": target_date,
            "time": "11:30",
        },
    )
    assert overlap_mid.status_code == 409

    # ثبت نوبت ۳۰ دقیقه‌ای دقیقاً در گپ ۱۰:۳۰ تا ۱۱:۰۰ باید موفق شود
    fit_gap = client.post(
        "/api/appointments",
        json={
            "name": "مشتری گپ",
            "phone": "09120005555",
            "service_ids": [s30["id"]],
            "date": target_date,
            "time": "10:30",
        },
    )
    assert fit_gap.status_code == 201

    # با لغو نوبت ۶۰ دقیقه‌ای (قانون R4)، بازه ۱۱:۰۰-۱۲:۰۰ برای خدمت ۶۰ دقیقه‌ای آزاد می‌شود
    cancel_res = client.post(f"/api/appointments/{a2_id}/cancel", headers=admin_headers)
    assert cancel_res.status_code == 200
    times_60_after_cancel = [
        s["time"]
        for s in client.get(
            "/api/available-slots",
            params={"date": target_date, "service_ids": str(s60["id"])},
        ).json()["slots"]
    ]
    assert "11:00" in times_60_after_cancel


def test_scenario_adjacent_to_hourly_leave_r7_and_r8(client, admin_headers):
    """سناریو ۳ FRD: کنار مرخصی ۱۴:۰۰ تا ۱۶:۰۰ — ۱۳:۳۰ برای ۳۰ دقیقه آزاد ولی برای ۶۰ دقیقه ممنوع"""
    target_date = open_future_date(13)
    services = _service_map(client)
    s30 = services["اصلاح مو"]         # 30m
    s60 = services["اصلاح مو و ریش"]    # 60m

    # ثبت مرخصی ۱۴:۰۰ تا ۱۶:۰۰
    leave_res = client.post(
        "/api/admin/time-off",
        headers=admin_headers,
        json={
            "date": target_date,
            "is_full_day": False,
            "start_time": "14:00",
            "end_time": "16:00",
            "reason": "مرخصی میان‌روز",
        },
    )
    assert leave_res.status_code == 201

    # برای ۳۰ دقیقه: ۱۳:۳۰ (تا ۱۴:۰۰) مجاز است؛ ۱۴:۰۰ تا ۱۵:۳۰ حذف؛ ۱۶:۰۰ مجاز
    times_30 = [
        s["time"]
        for s in client.get(
            "/api/available-slots",
            params={"date": target_date, "service_ids": str(s30["id"])},
        ).json()["slots"]
    ]
    assert "13:30" in times_30
    assert "14:00" not in times_30
    assert "15:30" not in times_30
    assert "16:00" in times_30

    # برای ۶۰ دقیقه: ۱۳:۰۰ (تا ۱۴:۰۰) مجاز، اما ۱۳:۳۰ (تا ۱۴:۳۰) به‌دلیل برخورد با مرخصی حذف می‌شود
    times_60 = [
        s["time"]
        for s in client.get(
            "/api/available-slots",
            params={"date": target_date, "service_ids": str(s60["id"])},
        ).json()["slots"]
    ]
    assert "13:00" in times_60
    assert "13:30" not in times_60
    assert "16:00" in times_60

    # تلاش مستقیم در بک‌اند برای ۶۰ دقیقه از ۱۳:۳۰ باید با 400 رد شود
    rejected = client.post(
        "/api/appointments",
        json={
            "name": "رضا کیانی",
            "phone": "09128887766",
            "service_ids": [s60["id"]],
            "date": target_date,
            "time": "13:30",
        },
    )
    assert rejected.status_code == 400
    assert "مرخصی" in rejected.json()["message"]

    # ثبت نوبت ۶۰ دقیقه‌ای در ۱۳:۰۰ (پایان دقیقاً در ۱۴:۰۰) باید موفق شود
    ok_before_leave = client.post(
        "/api/appointments",
        json={
            "name": "رضا کیانی",
            "phone": "09128887766",
            "service_ids": [s60["id"]],
            "date": target_date,
            "time": "13:00",
        },
    )
    assert ok_before_leave.status_code == 201


def test_admin_leave_warning_detects_long_appointment_tail_overlap(client, admin_headers):
    """اگر نوبت ۶۰ دقیقه‌ای در ۱۳:۳۰ ثبت شده و بعد مدیر مرخصی ۱۴-۱۶ بگذارد، باید هشدار بگیرد"""
    target_date = open_future_date(15)
    services = _service_map(client)
    s60 = services["اصلاح مو و ریش"]  # 60m -> 13:30 تا 14:30

    book_res = client.post(
        "/api/appointments",
        json={
            "name": "نوید محمدزاده",
            "phone": "09127776655",
            "service_ids": [s60["id"]],
            "date": target_date,
            "time": "13:30",
        },
    )
    assert book_res.status_code == 201

    leave_res = client.post(
        "/api/admin/time-off",
        headers=admin_headers,
        json={
            "date": target_date,
            "is_full_day": False,
            "start_time": "14:00",
            "end_time": "16:00",
        },
    )
    assert leave_res.status_code == 201
    data = leave_res.json()
    assert data["affected_appointments_count"] == 1
    assert data["affected_appointments"][0]["time"] == "13:30"
    assert "خودکار لغو نشد" in data["warning"]


def test_fifteen_minute_grid_steps_evaluate_1015_and_1045_properly(client, admin_headers):
    """گام ۱۵ دقیقه‌ای: وجود ۱۰:۱۵ و ۱۰:۴۵ در اسلات‌ها و رزرو بلافاصله پس از خدمت ۴۵ دقیقه‌ای در ۱۰:۴۵"""
    target_date = open_future_date(17)
    s45 = client.post(
        "/api/admin/services",
        headers=admin_headers,
        json={"name": "اصلاح ویژه ۴۵ دقیقه‌ای", "price": 450000, "duration": 45},
    ).json()["service"]
    s20 = client.post(
        "/api/admin/services",
        headers=admin_headers,
        json={"name": "مرتب‌سازی سریع ۲۰ دقیقه‌ای", "price": 150000, "duration": 20},
    ).json()["service"]

    initial_times = [
        s["time"]
        for s in client.get(
            "/api/available-slots",
            params={"date": target_date, "service_ids": str(s20["id"])},
        ).json()["slots"]
    ]
    assert "10:00" in initial_times
    assert "10:15" in initial_times
    assert "10:30" in initial_times
    assert "10:45" in initial_times

    # رزرو یک خدمت ۴۵ دقیقه‌ای از ۱۰:۰۰ تا ۱۰:۴۵
    first_book = client.post(
        "/api/appointments",
        json={
            "name": "بهنام بانی",
            "phone": "09124445566",
            "service_ids": [s45["id"]],
            "date": target_date,
            "time": "10:00",
        },
    )
    assert first_book.status_code == 201
    assert first_book.json()["appointment"]["end_time"] == "10:45"

    # پس از ۱۰:۰۰ تا ۱۰:۴۵، نقاط ۱۰:۱۵ و ۱۰:۳۰ مسدود هستند ولی ۱۰:۴۵ دقیقاً آزاد است
    after_times = [
        s["time"]
        for s in client.get(
            "/api/available-slots",
            params={"date": target_date, "service_ids": str(s20["id"])},
        ).json()["slots"]
    ]
    assert "10:00" not in after_times
    assert "10:15" not in after_times
    assert "10:30" not in after_times
    assert "10:45" in after_times

    # ثبت نوبت در ۱۰:۴۵ باید با کد 201 موفق شود و در ۱۰:۳۰ با کد 409 رد شود
    reject_1030 = client.post(
        "/api/appointments",
        json={
            "name": "مشتری متداخل",
            "phone": "09123334455",
            "service_ids": [s20["id"]],
            "date": target_date,
            "time": "10:30",
        },
    )
    assert reject_1030.status_code == 409

    ok_1045 = client.post(
        "/api/appointments",
        json={
            "name": "مشتری دقیق",
            "phone": "09125556677",
            "service_ids": [s20["id"]],
            "date": target_date,
            "time": "10:45",
        },
    )
    assert ok_1045.status_code == 201
    assert ok_1045.json()["appointment"]["end_time"] == "11:05"
