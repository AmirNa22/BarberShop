import database
from tests.conftest import TEST_ADMIN_PASSWORD, TEST_ADMIN_PHONE


def test_admin_login_success_and_me_endpoint(client):
    """ورود درست مدیر (حتی با ارقام فارسی) و بررسی دسترسی با توکن JWT"""
    login_res = client.post(
        "/api/auth/login",
        json={"phone": "۰۹۱۲۰۰۰۹۹۹۹", "password": TEST_ADMIN_PASSWORD},
    )
    assert login_res.status_code == 200
    data = login_res.json()
    assert data["status"] == "success"
    assert data["token_type"] == "bearer"
    assert data["access_token"]
    assert data["admin"]["phone"] == TEST_ADMIN_PHONE

    me_res = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {data['access_token']}"},
    )
    assert me_res.status_code == 200
    assert me_res.json()["admin"]["phone"] == TEST_ADMIN_PHONE


def test_admin_login_wrong_password_returns_401(client):
    """ورود با رمز غلط باید با کد 401 و پیام فارسی رد شود"""
    res = client.post(
        "/api/auth/login",
        json={"phone": TEST_ADMIN_PHONE, "password": "wrong-password"},
    )
    assert res.status_code == 401
    assert res.json()["status"] == "error"


def test_admin_login_wrong_phone_returns_401(client):
    """ورود با شماره موبایل ثبت‌نشده باید با کد 401 رد شود"""
    res = client.post(
        "/api/auth/login",
        json={"phone": "09350000000", "password": TEST_ADMIN_PASSWORD},
    )
    assert res.status_code == 401
    assert res.json()["status"] == "error"


def test_admin_login_invalid_phone_format_returns_422(client):
    """فرمت نامعتبر شماره موبایل در ورود مدیر باید با کد 422 رد شود"""
    res = client.post(
        "/api/auth/login",
        json={"phone": "12345", "password": TEST_ADMIN_PASSWORD},
    )
    assert res.status_code == 422
    assert "phone" in res.json()["errors"]


def test_admin_password_is_stored_hashed_in_database(client):
    """رمز مدیر در دیتابیس باید به‌صورت هش‌شده ذخیره شود، نه متن ساده"""
    conn = database.get_db_connection()
    try:
        row = conn.execute(
            "SELECT phone, password_hash FROM admin_users WHERE phone = ?",
            (TEST_ADMIN_PHONE,),
        ).fetchone()
    finally:
        conn.close()

    assert row is not None
    assert row["password_hash"].startswith("pbkdf2_sha256$")
    assert TEST_ADMIN_PASSWORD not in row["password_hash"]


def test_admin_endpoints_reject_unauthenticated_and_invalid_tokens(client):
    """هر درخواست مدیریتی بدون ورود یا با توکن نامعتبر باید با کد 401 رد شود"""
    bad_headers = {"Authorization": "Bearer invalid.jwt.token"}

    for headers in ({}, bad_headers):
        assert client.get("/api/auth/me", headers=headers).status_code == 401
        assert client.get("/api/appointments", params={"date": "2027-01-01"}, headers=headers).status_code == 401
        assert client.post("/api/appointments/1/cancel", headers=headers).status_code == 401
        assert client.put("/api/appointments/1/cancel", headers=headers).status_code == 401
