from datetime import datetime, timedelta


def future_date_str(days_ahead: int = 10) -> str:
    dt = datetime.now() + timedelta(days=days_ahead)
    if dt.weekday() == 4:  # جمعه پیش‌فرض تعطیل است
        dt += timedelta(days=1)
    return dt.strftime("%Y-%m-%d")


def test_get_appointments_sorted_by_time_success(client, admin_headers):
    """حالت درست GET /api/appointments: دریافت نوبت‌های روز به ترتیب صعودی ساعت"""
    target_date = future_date_str()

    client.post(
        "/api/appointments",
        json={
            "name": "نوبت عصر",
            "phone": "09121112233",
            "service_name": "رنگ مو",
            "date": target_date,
            "time": "17:30",
        },
    )
    client.post(
        "/api/appointments",
        json={
            "name": "نوبت صبح",
            "phone": "09124445566",
            "service_name": "اصلاح مو",
            "date": target_date,
            "time": "10:00",
        },
    )

    response = client.get("/api/appointments", params={"date": target_date}, headers=admin_headers)
    assert response.status_code == 200
    items = response.json()
    assert len(items) == 2
    assert items[0]["time"] == "10:00"
    assert items[1]["time"] == "17:30"


def test_get_appointments_empty_date_error(client, admin_headers):
    """حالت خطا GET /api/appointments: ارسال تاریخ خالی"""
    response = client.get("/api/appointments", params={"date": "   "}, headers=admin_headers)
    assert response.status_code == 400
    assert response.json()["status"] == "error"


def test_get_appointments_invalid_date_format_error(client, admin_headers):
    """حالت خطا GET /api/appointments: ارسال تاریخ با فرمت اشتباه با کد 422"""
    response = client.get("/api/appointments", params={"date": "1405-13-40"}, headers=admin_headers)
    assert response.status_code == 422
    data = response.json()
    assert data["status"] == "error"
    assert "date" in data["errors"]


def test_cancel_appointment_preserves_record_and_frees_slot_r4(client, admin_headers):
    """حالت درست POST /api/appointments/{id}/cancel (قانون R4): حفظ رکورد با وضعیت cancelled و آزاد شدن اسلات"""
    target_date = future_date_str()
    create_res = client.post(
        "/api/appointments",
        json={
            "name": "مهدی نوری",
            "phone": "09129998877",
            "service_name": "اصلاح مو",
            "date": target_date,
            "time": "15:00",
        },
    )
    apt_id = create_res.json()["appointment"]["id"]

    cancel_res = client.post(f"/api/appointments/{apt_id}/cancel", headers=admin_headers)
    assert cancel_res.status_code == 200
    cancel_data = cancel_res.json()
    assert cancel_data["status"] == "success"
    assert cancel_data["status_code"] == "cancelled"

    # رکورد نباید حذف فیزیکی شود
    list_res = client.get("/api/appointments", params={"date": target_date}, headers=admin_headers)
    items = list_res.json()
    assert len(items) == 1
    assert items[0]["id"] == apt_id
    assert items[0]["status"] == "cancelled"

    # بازه زمانی باید دوباره آزاد شده باشد
    slots_res = client.get("/api/available-slots", params={"date": target_date})
    slots_by_time = {s["time"]: s["available"] for s in slots_res.json()["slots"]}
    assert slots_by_time["15:00"] is True

    rebook_res = client.post(
        "/api/appointments",
        json={
            "name": "مشتری جایگزین",
            "phone": "09350001122",
            "service_name": "اصلاح مو",
            "date": target_date,
            "time": "15:00",
        },
    )
    assert rebook_res.status_code == 201


def test_cancel_appointment_put_method_success(client, admin_headers):
    """حالت درست PUT /api/appointments/{id}/cancel: پشتیبانی از متد PUT برای لغو نوبت"""
    target_date = future_date_str()
    create_res = client.post(
        "/api/appointments",
        json={
            "name": "بهرام رادان",
            "phone": "09125556677",
            "service_name": "اصلاح مو",
            "date": target_date,
            "time": "18:00",
        },
    )
    apt_id = create_res.json()["appointment"]["id"]

    put_res = client.put(f"/api/appointments/{apt_id}/cancel", headers=admin_headers)
    assert put_res.status_code == 200
    assert put_res.json()["status_code"] == "cancelled"


def test_cancel_nonexistent_appointment_not_found_error(client, admin_headers):
    """حالت خطا POST /api/appointments/{id}/cancel: شناسه ناموجود با کد 404"""
    response = client.post("/api/appointments/999999/cancel", headers=admin_headers)
    assert response.status_code == 404
    assert response.json()["status"] == "error"


def test_cancel_already_cancelled_appointment_error(client, admin_headers):
    """حالت خطا POST /api/appointments/{id}/cancel: جلوگیری از لغو مجدد نوبت لغوشده"""
    target_date = future_date_str()
    create_res = client.post(
        "/api/appointments",
        json={
            "name": "کاوه آفاق",
            "phone": "09126667788",
            "service_name": "اصلاح مو",
            "date": target_date,
            "time": "19:00",
        },
    )
    apt_id = create_res.json()["appointment"]["id"]

    first_cancel = client.post(f"/api/appointments/{apt_id}/cancel", headers=admin_headers)
    assert first_cancel.status_code == 200

    second_cancel = client.post(f"/api/appointments/{apt_id}/cancel", headers=admin_headers)
    assert second_cancel.status_code == 400
    assert second_cancel.json()["status"] == "error"


def test_cancel_invalid_appointment_id_type_returns_422(client, admin_headers):
    """حالت خطا POST /api/appointments/{id}/cancel: شناسه غیرعددی با کد 422"""
    response = client.post("/api/appointments/abc/cancel", headers=admin_headers)
    assert response.status_code == 422
    assert response.json()["status"] == "error"
