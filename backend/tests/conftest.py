import os
import sys
import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

import database
from app import app

TEST_ADMIN_PHONE = "09120009999"
TEST_ADMIN_PASSWORD = "test-secret-password"
TEST_AUTH_SECRET = "test-jwt-secret-key-for-pytest"


@pytest.fixture()
def client(tmp_path, monkeypatch):
    """ساخت کلاینت تست FastAPI متصل به دیتابیس موقت و حساب مدیر آزمایشی مجزا"""
    monkeypatch.setenv("ADMIN_PHONE", TEST_ADMIN_PHONE)
    monkeypatch.setenv("ADMIN_PASSWORD", TEST_ADMIN_PASSWORD)
    monkeypatch.setenv("AUTH_SECRET", TEST_AUTH_SECRET)

    test_db_path = str(tmp_path / "test_barbershop.db")
    monkeypatch.setattr(database, "DB_PATH", test_db_path)
    database.init_db()
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture()
def admin_headers(client):
    """ورود مدیر آزمایشی و بازگرداندن هدر Authorization آماده برای تست‌های مدیریتی"""
    res = client.post(
        "/api/auth/login",
        json={"phone": TEST_ADMIN_PHONE, "password": TEST_ADMIN_PASSWORD},
    )
    assert res.status_code == 200
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}
