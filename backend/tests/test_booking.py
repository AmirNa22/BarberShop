from datetime import datetime, timedelta


def future_date_str(days_ahead: int = 7) -> str:
    dt = datetime.now() + timedelta(days=days_ahead)
    if dt.weekday() == 4:  # جمعه پیش‌فرض تعطیل است
        dt += timedelta(days=1)
    return dt.strftime("%Y-%m-%d")


def past_date_str(days_ago: int = 7) -> str:
    return (datetime.now() - timedelta(days=days_ago)).strftime("%Y-%m-%d")


def test_get_available_slots_success_and_filters_booked_slot(client):
    """حالت درست GET /api/available-slots: تولید نقاط شروع ۱۵ دقیقه‌ای و حذف بازه‌های متداخل"""
    target_date = future_date_str()

    initial_res = client.get("/api/available-slots", params={"date": target_date})
    assert initial_res.status_code == 200
    body = initial_res.json()
    assert body["date"] == target_date
    # از ۱۰:۰۰ تا ۱۹:۳۰ با گام ۱۵ دقیقه (برای مدت پیش‌فرض ۳۰ دقیقه) = ۳۹ نقطه شروع
    assert len(body["slots"]) == 39
    assert all(slot["available"] is True for slot in body["slots"])

    create_res = client.post(
        "/api/appointments",
        json={
            "name": "علی رضایی",
            "phone": "09123456789",
            "service_name": "اصلاح مو",
            "date": target_date,
            "time": "11:00",
        },
    )
    assert create_res.status_code == 201

    updated_res = client.get("/api/available-slots", params={"date": target_date})
    assert updated_res.status_code == 200
    available_times = [s["time"] for s in updated_res.json()["slots"]]
    assert "10:30" in available_times
    assert "10:45" not in available_times
    assert "11:00" not in available_times
    assert "11:15" not in available_times
    assert "11:30" in available_times


def test_get_available_slots_empty_date_error(client):
    """حالت خطا GET /api/available-slots: ارسال پارامتر تاریخ خالی"""
    response = client.get("/api/available-slots", params={"date": "   "})
    assert response.status_code == 400
    data = response.json()
    assert data["status"] == "error"
    assert "date" in data["message"]


def test_get_available_slots_invalid_date_format_error(client):
    """حالت خطا GET /api/available-slots: ارسال تاریخ با فرمت نامعتبر با کد 422"""
    response = client.get("/api/available-slots", params={"date": "2026-99-99"})
    assert response.status_code == 422
    data = response.json()
    assert data["status"] == "error"
    assert "date" in data["errors"]


def test_create_appointment_success_with_persian_digits(client):
    """حالت درست POST /api/appointments: ثبت نوبت معتبر همراه با نرمال‌سازی ارقام فارسی موبایل"""
    target_date = future_date_str()
    response = client.post(
        "/api/appointments",
        json={
            "name": "  محمد   محمدی  ",
            "phone": "۰۹۱۲۱۱۱۲۲۳۳",
            "service_name": "اصلاح مو و ریش",
            "date": target_date,
            "time": "10:30",
        },
    )
    assert response.status_code == 201
    data = response.json()
    assert data["status"] == "success"
    assert data["appointment"]["name"] == "محمد محمدی"
    assert data["appointment"]["phone"] == "09121112233"
    assert data["appointment"]["status"] == "active"
    assert data["appointment"]["id"] >= 1


def test_create_appointment_duplicate_slot_conflict_r2(client):
    """حالت خطا POST /api/appointments (قانون R2): جلوگیری از رزرو مجدد ساعت پرشده با کد 409"""
    target_date = future_date_str()
    payload = {
        "name": "سعید کریمی",
        "phone": "09120001122",
        "service_name": "اصلاح مو",
        "date": target_date,
        "time": "14:00",
    }

    first_res = client.post("/api/appointments", json=payload)
    assert first_res.status_code == 201

    second_res = client.post(
        "/api/appointments",
        json={**payload, "name": "مشتری دوم", "phone": "09351112233"},
    )
    assert second_res.status_code == 409
    assert second_res.json()["status"] == "error"


def test_create_appointment_past_date_rejected_r3(client):
    """حالت خطا POST /api/appointments (قانون R3): ممانعت از رزرو برای تاریخ گذشته"""
    response = client.post(
        "/api/appointments",
        json={
            "name": "حسین علوی",
            "phone": "09123334455",
            "service_name": "اصلاح مو",
            "date": past_date_str(),
            "time": "12:00",
        },
    )
    assert response.status_code == 400
    data = response.json()
    assert data["status"] == "error"
    assert "گذشته" in data["message"]


def test_create_appointment_invalid_slot_rejected_r1(client):
    """حالت خطا POST /api/appointments: رد کردن ساعت خارج از گام ۱۵ دقیقه‌ای با کد ۴۲۲ و خارج از ساعت کار با ۴۰۰"""
    bad_step_res = client.post(
        "/api/appointments",
        json={
            "name": "رضا حسینی",
            "phone": "09127778899",
            "service_name": "اصلاح مو",
            "date": future_date_str(),
            "time": "10:10",
        },
    )
    assert bad_step_res.status_code == 422
    assert bad_step_res.json()["status"] == "error"
    assert "time" in bad_step_res.json()["errors"]

    outside_hours_res = client.post(
        "/api/appointments",
        json={
            "name": "رضا حسینی",
            "phone": "09127778899",
            "service_name": "اصلاح مو",
            "date": future_date_str(),
            "time": "09:15",
        },
    )
    assert outside_hours_res.status_code == 400
    assert "خارج از ساعات کاری" in outside_hours_res.json()["message"]


def test_create_appointment_invalid_phone_or_short_name_error(client):
    """حالت خطا POST /api/appointments: رد شماره موبایل نامعتبر یا نام کوتاه‌تر از ۲ کاراکتر با کد 422"""
    bad_phone_res = client.post(
        "/api/appointments",
        json={
            "name": "امیر امیری",
            "phone": "08123456789",
            "service_name": "اصلاح مو",
            "date": future_date_str(),
            "time": "16:00",
        },
    )
    assert bad_phone_res.status_code == 422
    assert bad_phone_res.json()["status"] == "error"
    assert "phone" in bad_phone_res.json()["errors"]

    short_name_res = client.post(
        "/api/appointments",
        json={
            "name": "ا",
            "phone": "09123456789",
            "service_name": "اصلاح مو",
            "date": future_date_str(),
            "time": "16:30",
        },
    )
    assert short_name_res.status_code == 422
    assert short_name_res.json()["status"] == "error"
    assert "name" in short_name_res.json()["errors"]


def test_create_appointment_whitespace_name_and_bad_phone_variants_422(client):
    """حالت خطا POST /api/appointments: رد نام فقط با فاصله و فرمت‌های غلط موبایل"""
    blank_name_res = client.post(
        "/api/appointments",
        json={
            "name": "     ",
            "phone": "09123456789",
            "service_name": "اصلاح مو",
            "date": future_date_str(),
            "time": "17:00",
        },
    )
    assert blank_name_res.status_code == 422
    assert "name" in blank_name_res.json()["errors"]

    for bad_phone in ["0912345", "0912345678a", "9123456789"]:
        res = client.post(
            "/api/appointments",
            json={
                "name": "علی رضایی",
                "phone": bad_phone,
                "service_name": "اصلاح مو",
                "date": future_date_str(),
                "time": "17:00",
            },
        )
        assert res.status_code == 422
        assert "phone" in res.json()["errors"]


def test_create_appointment_invalid_date_and_unknown_service_422(client):
    """حالت خطا POST /api/appointments: رد فرمت تاریخ اشتباه و خدمت ناموجود در دیتابیس"""
    for bad_date in ["2026-5-1", "2026/12/01", "2026-02-30"]:
        bad_date_res = client.post(
            "/api/appointments",
            json={
                "name": "علی رضایی",
                "phone": "09123456789",
                "service_name": "اصلاح مو",
                "date": bad_date,
                "time": "17:00",
            },
        )
        assert bad_date_res.status_code == 422
        assert "date" in bad_date_res.json()["errors"]

    unknown_service_res = client.post(
        "/api/appointments",
        json={
            "name": "علی رضایی",
            "phone": "09123456789",
            "service_name": "خدمت خیالی",
            "date": future_date_str(),
            "time": "17:00",
        },
    )
    assert unknown_service_res.status_code == 422
    assert "service_name" in unknown_service_res.json()["errors"]
