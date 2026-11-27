from datetime import datetime, timedelta

import services.appointments_service as appointments_service
from tests.conftest import TEST_ADMIN_PASSWORD, TEST_ADMIN_PHONE


def open_future_date(days_ahead: int = 9) -> str:
    dt = datetime.now() + timedelta(days=days_ahead)
    while dt.weekday() == 4:  # جمعه پیش‌فرض تعطیل است
        dt += timedelta(days=1)
    return dt.strftime("%Y-%m-%d")


def test_settings_public_and_admin_auth_guards(client):
    """دریافت تنظیمات عمومی آزاد است، اما ویرایش تنظیمات و حساب مدیر نیازمند توکن است"""
    public_res = client.get("/api/settings/public")
    assert public_res.status_code == 200
    data = public_res.json()
    assert data["shop_name"]
    assert data["cancellation_deadline_hours"] == 2

    assert client.get("/api/admin/settings").status_code == 401
    assert client.put(
        "/api/admin/settings",
        json={"shop_name": "تست", "cancellation_deadline_hours": 3},
    ).status_code == 401
    assert client.put(
        "/api/admin/account",
        json={
            "phone": "09123456789",
            "current_password": TEST_ADMIN_PASSWORD,
            "new_password": "newpassword123",
        },
    ).status_code == 401


def test_admin_update_general_settings_and_dynamic_r9_deadline(client, admin_headers, monkeypatch):
    """تغییر نام آرایشگاه و مهلت لغو مشتری باید بلافاصله در API عمومی و قانون R9 اعمال شود"""
    update_res = client.put(
        "/api/admin/settings",
        headers=admin_headers,
        json={
            "shop_name": "استودیو پیرایش مدرن",
            "cancellation_deadline_hours": 4,
        },
    )
    assert update_res.status_code == 200
    updated = update_res.json()["settings"]
    assert updated["shop_name"] == "استودیو پیرایش مدرن"
    assert updated["cancellation_deadline_hours"] == 4

    public_after = client.get("/api/settings/public").json()
    assert public_after["shop_name"] == "استودیو پیرایش مدرن"
    assert public_after["cancellation_deadline_hours"] == 4

    # ثبت نوبت در آینده برای ساعت ۱۵:۰۰
    target_date = open_future_date(11)
    services = client.get("/api/services").json()
    book_res = client.post(
        "/api/appointments",
        json={
            "name": "میلاد کی‌مرام",
            "phone": "09123456789",
            "service_ids": [services[0]["id"]],
            "date": target_date,
            "time": "15:00",
        },
    )
    assert book_res.status_code == 201
    tracking_code = book_res.json()["appointment"]["tracking_code"]
    apt_start = datetime.strptime(f"{target_date} 15:00", "%Y-%m-%d %H:%M")

    # در ۳ ساعت مانده به نوبت: با مهلت ۲ ساعته قبلی مجاز بود، اما با مهلت داینامیک ۴ ساعته باید رد شود
    class ThreeHoursBefore(datetime):
        @classmethod
        def now(cls, tz=None):
            return apt_start - timedelta(hours=3)

    monkeypatch.setattr(appointments_service, "datetime", ThreeHoursBefore)

    track_res = client.get(
        "/api/appointments/track",
        params={"phone": "09123456789", "tracking_code": tracking_code},
    )
    assert track_res.status_code == 200
    assert track_res.json()["appointment"]["can_cancel"] is False
    assert track_res.json()["appointment"]["cancellation_deadline_hours"] == 4
    assert "4 ساعت" in track_res.json()["appointment"]["cancel_disabled_reason"]

    late_cancel = client.post(
        "/api/appointments/track/cancel",
        json={"phone": "09123456789", "tracking_code": tracking_code},
    )
    assert late_cancel.status_code == 400

    # در ۴ ساعت و ۱ دقیقه مانده به نوبت باید لغو موفق شود
    class FourHoursBefore(datetime):
        @classmethod
        def now(cls, tz=None):
            return apt_start - timedelta(hours=4, minutes=1)

    monkeypatch.setattr(appointments_service, "datetime", FourHoursBefore)
    ok_cancel = client.post(
        "/api/appointments/track/cancel",
        json={"phone": "09123456789", "tracking_code": tracking_code},
    )
    assert ok_cancel.status_code == 200
    assert ok_cancel.json()["appointment"]["status"] == "cancelled"


def test_admin_settings_validation_errors(client, admin_headers):
    """مقادیر نامعتبر برای نام آرایشگاه یا مهلت لغو باید با کد 422 رد شوند"""
    bad_hours = client.put(
        "/api/admin/settings",
        headers=admin_headers,
        json={"shop_name": "آرایشگاه خوب", "cancellation_deadline_hours": -1},
    )
    assert bad_hours.status_code == 422
    assert "cancellation_deadline_hours" in bad_hours.json()["errors"]

    bad_name = client.put(
        "/api/admin/settings",
        headers=admin_headers,
        json={"shop_name": "ا", "cancellation_deadline_hours": 2},
    )
    assert bad_name.status_code == 422
    assert "shop_name" in bad_name.json()["errors"]


def test_admin_change_password_fails_with_wrong_current_password(client, admin_headers):
    """اگر رمز عبور فعلی اشتباه باشد، تغییر رمز با کد 400 رد شود و رمز قبلی پابرجا بماند"""
    res = client.put(
        "/api/admin/account",
        headers=admin_headers,
        json={
            "phone": "09128887766",
            "current_password": "wrong-current-password",
            "new_password": "new-secret-password",
        },
    )
    assert res.status_code == 400
    data = res.json()
    assert data["status"] == "error"
    assert "current_password" in data["errors"]

    # ورود با اطلاعات قبلی همچنان برقرار است و با اطلاعات جدید ناموفق است
    old_login = client.post(
        "/api/auth/login",
        json={"phone": TEST_ADMIN_PHONE, "password": TEST_ADMIN_PASSWORD},
    )
    assert old_login.status_code == 200

    rejected_new_login = client.post(
        "/api/auth/login",
        json={"phone": "09128887766", "password": "new-secret-password"},
    )
    assert rejected_new_login.status_code == 401


def test_admin_change_phone_and_password_success(client, admin_headers):
    """تغییر موفق شماره موبایل و رمز عبور مدیر با رمز فعلی صحیح و ورود با اطلاعات جدید"""
    res = client.put(
        "/api/admin/account",
        headers=admin_headers,
        json={
            "phone": "۰۹۱۲۷۷۷۶۶۵۵",
            "current_password": TEST_ADMIN_PASSWORD,
            "new_password": "brand-new-password-2026",
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "success"
    assert body["password_changed"] is True
    assert body["admin"]["phone"] == "09127776655"

    # ورود با رمز و موبایل قدیمی دیگر کار نمی‌کند
    old_login = client.post(
        "/api/auth/login",
        json={"phone": TEST_ADMIN_PHONE, "password": TEST_ADMIN_PASSWORD},
    )
    assert old_login.status_code == 401

    # ورود با شماره موبایل و رمز عبور جدید موفق است
    new_login = client.post(
        "/api/auth/login",
        json={"phone": "09127776655", "password": "brand-new-password-2026"},
    )
    assert new_login.status_code == 200
    new_token = new_login.json()["access_token"]
    me_res = client.get("/api/auth/me", headers={"Authorization": f"Bearer {new_token}"})
    assert me_res.status_code == 200
    assert me_res.json()["admin"]["phone"] == "09127776655"


def test_unified_settings_endpoints_integration(client, admin_headers):
    """تمام بخش‌های تنظیمات یکپارچه (/admin/settings) شامل عمومی، خدمات، ساعت کاری و مرخصی با یک نشست مدیر کار می‌کنند"""
    # ۱. تنظیمات عمومی
    assert client.get("/api/admin/settings", headers=admin_headers).status_code == 200
    # ۲. مدیریت خدمات داخل تنظیمات
    svc_res = client.post(
        "/api/admin/services",
        headers=admin_headers,
        json={"name": "اصلاح VIP تنظیمات", "price": 500000, "duration": 45},
    )
    assert svc_res.status_code == 201
    # ۳. مدیریت ساعات کاری و مرخصی داخل تنظیمات
    wh_res = client.put(
        "/api/admin/working-hours",
        headers=admin_headers,
        json={"days": [{"day_of_week": 0, "start_time": "09:00", "end_time": "21:00", "is_closed": False}]},
    )
    assert wh_res.status_code == 200
    target_date = open_future_date(20)
    to_res = client.post(
        "/api/admin/time-off",
        headers=admin_headers,
        json={"date": target_date, "is_full_day": False, "start_time": "14:00", "end_time": "15:00"},
    )
    assert to_res.status_code == 201
