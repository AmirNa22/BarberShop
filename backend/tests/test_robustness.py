import logging
from datetime import datetime, timedelta

import app as app_module
from logging_config import create_file_handler


def future_date_str(days_ahead: int = 5) -> str:
    dt = datetime.now() + timedelta(days=days_ahead)
    if dt.weekday() == 4:  # جمعه پیش‌فرض تعطیل است
        dt += timedelta(days=1)
    return dt.strftime("%Y-%m-%d")


def test_cors_allows_configured_frontend_origins(client):
    """مبدأهای مجاز فرانت‌اند (پورت 3000) باید هدر Access-Control-Allow-Origin دریافت کنند"""
    for origin in ("http://127.0.0.1:3000", "http://localhost:3000"):
        response = client.get("/api/test", headers={"Origin": origin})
        assert response.status_code == 200
        assert response.headers.get("access-control-allow-origin") == origin


def test_cors_blocks_untrusted_origin(client):
    """مبدأ غیرمجاز نباید اجازه دسترسی CORS یا هدر Allow-Origin دریافت کند"""
    untrusted_origin = "http://evil.example.com"

    get_res = client.get("/api/test", headers={"Origin": untrusted_origin})
    assert get_res.status_code == 200
    assert "access-control-allow-origin" not in get_res.headers

    preflight_res = client.options(
        "/api/appointments",
        headers={
            "Origin": untrusted_origin,
            "Access-Control-Request-Method": "POST",
        },
    )
    assert preflight_res.status_code == 400
    assert "access-control-allow-origin" not in preflight_res.headers


def test_logging_records_requests_bookings_and_server_errors(client, tmp_path, monkeypatch):
    """درخواست‌ها، ثبت موفق نوبت و خطاهای 500 باید در فایل لاگ ثبت شوند"""
    log_path = tmp_path / "robustness.log"
    root_logger = logging.getLogger()
    file_handler = create_file_handler(log_path)
    root_logger.addHandler(file_handler)

    try:
        # 1. درخواست عادی
        health_res = client.get("/api/test")
        assert health_res.status_code == 200

        # 2. رزرو موفق
        target_date = future_date_str()
        book_res = client.post(
            "/api/appointments",
            json={
                "name": "آرش فرهادی",
                "phone": "09123456789",
                "service_name": "اصلاح مو",
                "date": target_date,
                "time": "12:00",
            },
        )
        assert book_res.status_code == 201

        # 3. خطای 500 سرور (شبیه‌سازی قطع دیتابیس)
        def broken_db():
            raise RuntimeError("database connection lost")

        monkeypatch.setattr(app_module, "get_db_connection", broken_db)
        err_res = client.get("/api/services")
        assert err_res.status_code == 500

        file_handler.flush()
    finally:
        root_logger.removeHandler(file_handler)
        file_handler.close()

    log_text = log_path.read_text(encoding="utf-8")
    assert "HTTP 200 | GET /api/test" in log_text
    assert "نوبت جدید ثبت شد" in log_text
    assert "HTTP 201 | POST /api/appointments" in log_text
    assert "HTTP 500 | GET /api/services" in log_text
    assert "database connection lost" in log_text
