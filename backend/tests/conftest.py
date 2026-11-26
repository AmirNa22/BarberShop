import os
import sys
import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

import database
from app import app


@pytest.fixture()
def client(tmp_path, monkeypatch):
    """ساخت کلاینت تست FastAPI متصل به دیتابیس موقت و مجزا برای هر تست"""
    test_db_path = str(tmp_path / "test_barbershop.db")
    monkeypatch.setattr(database, "DB_PATH", test_db_path)
    database.init_db()
    with TestClient(app) as test_client:
        yield test_client
