import sys
from typing import Optional
import database


class ServiceError(Exception):
    """خطای منطق کسب‌وکار مستقل از لایه HTTP"""

    def __init__(self, message: str, status_code: int = 400, field: Optional[str] = None):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.field = field


def open_db_connection():
    """ایجاد اتصال به دیتابیس با حفظ سازگاری کامل با ماژول app و تست‌ها"""
    app_mod = sys.modules.get("app")
    conn_fn = getattr(app_mod, "get_db_connection", database.get_db_connection)
    return conn_fn()
