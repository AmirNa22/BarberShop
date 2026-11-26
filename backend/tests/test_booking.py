from datetime import datetime, timedelta


def future_date_str(days_ahead: int = 7) -> str:
    return (datetime.now() + timedelta(days=days_ahead)).strftime("%Y-%m-%d")


def past_date_str(days_ago: int = 7) -> str:
    return (datetime.now() - timedelta(days=days_ago)).strftime("%Y-%m-%d")


def test_get_available_slots_success_and_marks_booked_slot(client):
    """حالت درست GET /api/available-slots: نمایش ۲۰ اسلات و تغییر وضعیت ساعت رزروشده"""
    target_date = future_date_str()

    initial_res = client.get("/api/available-slots", params={"date": target_date})
    assert initial_res.status_code == 200
    body = initial_res.json()
    assert body["date"] == target_date
    assert len(body["slots"]) == 20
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
    slots_by_time = {s["time"]: s["available"] for s in updated_res.json()["slots"]}
    assert slots_by_time["11:00"] is False
    assert slots_by_time["11:30"] is True


def test_get_available_slots_empty_date_error(client):
    """حالت خطا GET /api/available-slots: ارسال پارامتر تاریخ خالی"""
    response = client.get("/api/available-slots", params={"date": "   "})
    assert response.status_code == 400
    data = response.json()
    assert data["status"] == "error"
    assert "date" in data["message"]


def test_create_appointment_success_with_persian_digits(client):
    """حالت درست POST /api/appointments: ثبت نوبت معتبر همراه با نرمال‌سازی ارقام فارسی موبایل"""
    target_date = future_date_str()
    response = client.post(
        "/api/appointments",
        json={
            "name": "محمد محمدی",
            "phone": "۰۹۱۲۱۱۱۲۲۳۳",
            "service_name": "اصلاح مو و ریش",
            "date": target_date,
            "time": "10:30",
        },
    )
    assert response.status_code == 201
    data = response.json()
    assert data["status"] == "success"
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
    """حالت خطا POST /api/appointments (قانون R1): رد کردن ساعت خارج از اسلات‌های ۳۰ دقیقه‌ای"""
    response = client.post(
        "/api/appointments",
        json={
            "name": "رضا حسینی",
            "phone": "09127778899",
            "service_name": "اصلاح مو",
            "date": future_date_str(),
            "time": "09:15",
        },
    )
    assert response.status_code == 400
    assert response.json()["status"] == "error"


def test_create_appointment_invalid_phone_or_short_name_error(client):
    """حالت خطا POST /api/appointments: رد شماره موبایل نامعتبر یا نام کوتاه‌تر از ۲ کاراکتر"""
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
    assert bad_phone_res.status_code == 400
    assert bad_phone_res.json()["status"] == "error"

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
    assert short_name_res.status_code == 400
    assert short_name_res.json()["status"] == "error"
