import app as app_module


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


def test_get_services_database_error(client, monkeypatch):
    """حالت خطا GET /api/services: بروز خطای داخلی هنگام اتصال به دیتابیس"""
    def broken_db():
        raise RuntimeError("خطای شبیه‌سازی‌شده دیتابیس")

    monkeypatch.setattr(app_module, "get_db_connection", broken_db)
    response = client.get("/api/services")
    assert response.status_code == 500
    data = response.json()
    assert data["status"] == "error"
