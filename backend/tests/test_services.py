from datetime import datetime, timedelta
import app as app_module


def future_date_str(days_ahead: int = 12) -> str:
    dt = datetime.now() + timedelta(days=days_ahead)
    if dt.weekday() == 4:  # جمعه پیش‌فرض تعطیل است
        dt += timedelta(days=1)
    return dt.strftime("%Y-%m-%d")


def test_health_check_success(client):
    """حالت درست GET /api/test: بررسی پاسخ سلامت سرور"""
    response = client.get("/api/test")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "success"
    assert "FastAPI" in data["message"]


def test_health_check_wrong_method_error(client):
    """حالت خطا /api/test: ارسال متد غیرمجاز POST"""
    response = client.post("/api/test")
    assert response.status_code == 405


def test_get_services_success(client):
    """حالت درست GET /api/services: دریافت ۴ خدمت پیش‌فرض اولیه"""
    response = client.get("/api/services")
    assert response.status_code == 200
    services = response.json()
    assert isinstance(services, list)
    assert len(services) == 4

    names = {s["name"] for s in services}
    assert "اصلاح مو" in names
    haircut = next(s for s in services if s["name"] == "اصلاح مو")
    assert haircut["price"] == 250000
    assert haircut["duration"] == 30
    assert haircut["is_active"] is True


def test_get_services_database_error(client, monkeypatch):
    """حالت خطا GET /api/services: بروز خطای داخلی هنگام اتصال به دیتابیس"""
    def broken_db():
        raise RuntimeError("خطای شبیه‌سازی‌شده دیتابیس")

    monkeypatch.setattr(app_module, "get_db_connection", broken_db)
    response = client.get("/api/services")
    assert response.status_code == 500
    data = response.json()
    assert data["status"] == "error"


def test_admin_services_endpoints_require_auth(client):
    """مسیرهای مدیریتی خدمات بدون توکن باید با کد 401 رد شوند"""
    assert client.get("/api/admin/services").status_code == 401
    assert client.post("/api/admin/services", json={"name": "تست", "price": 100000, "duration": 20}).status_code == 401
    assert client.put("/api/admin/services/1", json={"name": "تست", "price": 100000, "duration": 20}).status_code == 401
    assert client.patch("/api/admin/services/1/status", json={"is_active": False}).status_code == 401
    assert client.delete("/api/admin/services/1").status_code == 401


def test_admin_create_and_update_service_with_custom_duration(client, admin_headers):
    """افزودن خدمت جدید با مدت دلخواه ۲۰ دقیقه، ویرایش آن و بررسی اعتبارسنجی ۴۲۲"""
    create_res = client.post(
        "/api/admin/services",
        headers=admin_headers,
        json={"name": "اصلاح سریع", "price": "۲۰۰۰۰۰", "duration": "۲۰"},
    )
    assert create_res.status_code == 201
    created = create_res.json()["service"]
    assert created["name"] == "اصلاح سریع"
    assert created["price"] == 200000
    assert created["duration"] == 20
    assert created["is_active"] is True

    # باید در لیست عمومی دیده شود
    public_res = client.get("/api/services")
    assert any(s["name"] == "اصلاح سریع" and s["duration"] == 20 for s in public_res.json())

    # ویرایش قیمت و مدت خدمت
    update_res = client.put(
        f"/api/admin/services/{created['id']}",
        headers=admin_headers,
        json={"name": "اصلاح مو سریع", "price": 220000, "duration": 25},
    )
    assert update_res.status_code == 200
    updated = update_res.json()["service"]
    assert updated["name"] == "اصلاح مو سریع"
    assert updated["price"] == 220000
    assert updated["duration"] == 25

    # تست خطاهای ۴۲۲ برای قیمت منفی/صفر و مدت نامعتبر
    bad_price = client.post(
        "/api/admin/services",
        headers=admin_headers,
        json={"name": "خدمت غلط", "price": 0, "duration": 20},
    )
    assert bad_price.status_code == 422
    assert "price" in bad_price.json()["errors"]

    bad_duration = client.post(
        "/api/admin/services",
        headers=admin_headers,
        json={"name": "خدمت غلط ۲", "price": 100000, "duration": 3},
    )
    assert bad_duration.status_code == 422
    assert "duration" in bad_duration.json()["errors"]


def test_admin_deactivate_service_hides_from_public_and_blocks_booking(client, admin_headers):
    """غیرفعال‌سازی خدمت: حذف از لیست عمومی و فرم رزرو و رد رزرو جدید آن با کد ۴۲۲"""
    services = client.get("/api/admin/services", headers=admin_headers).json()
    target = next(s for s in services if s["name"] == "رنگ مو")

    deactivate_res = client.patch(
        f"/api/admin/services/{target['id']}/status",
        headers=admin_headers,
        json={"is_active": False},
    )
    assert deactivate_res.status_code == 200
    assert deactivate_res.json()["service"]["is_active"] is False

    # در لیست عمومی نباید باشد ولی در پنل مدیریت باید بماند
    public_names = {s["name"] for s in client.get("/api/services").json()}
    assert "رنگ مو" not in public_names
    admin_names = {s["name"] for s in client.get("/api/admin/services", headers=admin_headers).json()}
    assert "رنگ مو" in admin_names

    # تلاش برای رزرو خدمت غیرفعال باید با ۴۲۲ رد شود
    book_res = client.post(
        "/api/appointments",
        json={
            "name": "کریم باقری",
            "phone": "09123456789",
            "service_name": "رنگ مو",
            "date": future_date_str(),
            "time": "12:00",
        },
    )
    assert book_res.status_code == 422
    assert "service_name" in book_res.json()["errors"]

    # فعال‌سازی مجدد
    reactivate_res = client.patch(
        f"/api/admin/services/{target['id']}/status",
        headers=admin_headers,
        json={"is_active": True},
    )
    assert reactivate_res.status_code == 200
    public_names_after = {s["name"] for s in client.get("/api/services").json()}
    assert "رنگ مو" in public_names_after


def test_admin_delete_service_blocked_with_appointments_and_allowed_when_unused(client, admin_headers):
    """خدمتی که نوبت دارد پاک نمی‌شود (409) و فقط خدمت بدون نوبت قابل حذف است"""
    services = client.get("/api/admin/services", headers=admin_headers).json()
    haircut = next(s for s in services if s["name"] == "اصلاح مو")

    # ثبت یک نوبت برای اصلاح مو
    book_res = client.post(
        "/api/appointments",
        json={
            "name": "امیر حسینی",
            "phone": "09123456789",
            "service_name": "اصلاح مو",
            "date": future_date_str(),
            "time": "13:00",
        },
    )
    assert book_res.status_code == 201

    # تلاش برای حذف خدمتِ دارای نوبت باید رد شود
    blocked_delete = client.delete(f"/api/admin/services/{haircut['id']}", headers=admin_headers)
    assert blocked_delete.status_code == 409
    assert "غیرفعال" in blocked_delete.json()["message"]

    # ساخت خدمت جدید بدون نوبت و حذف موفق آن
    created = client.post(
        "/api/admin/services",
        headers=admin_headers,
        json={"name": "خدمت موقت", "price": 90000, "duration": 15},
    ).json()["service"]

    ok_delete = client.delete(f"/api/admin/services/{created['id']}", headers=admin_headers)
    assert ok_delete.status_code == 200
    remaining_ids = {s["id"] for s in client.get("/api/admin/services", headers=admin_headers).json()}
    assert created["id"] not in remaining_ids
