import logging
import os
import sys
import time

# افزودن مسیر پوشه backend به sys.path جهت امکان اجرای منعطف از ریشه یا داخل backend
current_dir = os.path.dirname(os.path.abspath(__file__))
if current_dir not in sys.path:
    sys.path.insert(0, current_dir)

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from config import ALLOWED_HEADERS, ALLOWED_METHODS, ALLOWED_ORIGINS
from database import get_db_connection, init_db
from logging_config import setup_logging
from routers import (
    appointments_router,
    auth_router,
    booking_router,
    services_router,
    settings_router,
    working_hours_router,
)
from services import ServiceError

logger = setup_logging()

# مقداردهی اولیه دیتابیس
init_db()

app = FastAPI(
    title="Amir Style Studio API",
    description="سامانه مدرن نوبت‌دهی آرایشگاه توسعه‌یافته با FastAPI بر اساس استانداردهای مهندسی نرم‌افزار",
    version="2.0.0",
)

# محدودسازی CORS به آدرس‌های مجاز فرانت‌اند
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=ALLOWED_METHODS,
    allow_headers=ALLOWED_HEADERS,
)


@app.middleware("http")
async def log_http_requests(request: Request, call_next):
    """ثبت لاگ تمام درخواست‌های ورودی همراه با کد وضعیت و زمان پردازش"""
    start = time.perf_counter()
    try:
        response = await call_next(request)
    except Exception:
        duration_ms = (time.perf_counter() - start) * 1000
        logger.exception(
            "Unhandled error | %s %s | %.1fms",
            request.method,
            request.url.path,
            duration_ms,
        )
        return JSONResponse(
            status_code=500,
            content={"status": "error", "message": "مشکل موقتی در سرور پیش آمده است. لطفاً کمی بعد دوباره تلاش کنید."},
        )

    duration_ms = (time.perf_counter() - start) * 1000
    if response.status_code >= 500:
        logger.error(
            "HTTP %s | %s %s | %.1fms",
            response.status_code,
            request.method,
            request.url.path,
            duration_ms,
        )
    else:
        logger.info(
            "HTTP %s | %s %s | %.1fms",
            response.status_code,
            request.method,
            request.url.path,
            duration_ms,
        )
    return response


def _translate_pydantic_message(err: dict) -> str:
    """تبدیل پیام‌های پیش‌فرض Pydantic به پیام فارسی خوانا"""
    raw_msg = str(err.get("msg", "داده‌های ارسالی نامعتبر است."))
    if raw_msg.startswith("Value error, "):
        return raw_msg.replace("Value error, ", "", 1)

    err_type = err.get("type", "")
    if err_type == "missing" or raw_msg == "Field required":
        return "تکمیل این فیلد الزامی است."
    if err_type == "string_type":
        return "مقدار واردشده باید به صورت متن باشد."
    if err_type == "int_parsing":
        return "شناسه عددی معتبر نیست."
    if err_type == "json_invalid":
        return "ساختار JSON ارسالی معتبر نیست."
    return raw_msg


# ----------------- مدیریت یکپارچه خطاها -----------------


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request, exc: RequestValidationError):
    errors: dict[str, str] = {}
    for err in exc.errors():
        loc = err.get("loc") or ()
        field_name = str(loc[-1]) if loc else "body"
        if field_name not in errors:
            errors[field_name] = _translate_pydantic_message(err)

    first_message = next(iter(errors.values()), "داده‌های ارسالی نامعتبر است.")
    return JSONResponse(
        status_code=422,
        content={
            "status": "error",
            "message": first_message,
            "errors": errors,
        },
    )


@app.exception_handler(ValueError)
async def value_error_handler(request, exc: ValueError):
    return JSONResponse(
        status_code=422,
        content={"status": "error", "message": str(exc)},
    )


@app.exception_handler(ServiceError)
async def service_error_handler(request, exc: ServiceError):
    if exc.status_code >= 500:
        logger.error("ServiceError %s | %s", exc.status_code, exc.message)
    content: dict = {"status": "error", "message": exc.message}
    if exc.field:
        content["errors"] = {exc.field: exc.message}
    return JSONResponse(
        status_code=exc.status_code,
        content=content,
    )


# ----------------- اتصال مسیرهای API (Routers) -----------------

app.include_router(auth_router)
app.include_router(services_router)
app.include_router(booking_router)
app.include_router(appointments_router)
app.include_router(working_hours_router)
app.include_router(settings_router)


if __name__ == "__main__":
    import uvicorn

    # اجرای مستقیم سرور روی پورت ۵۰۰۰ سازگار با فرانت‌اند
    uvicorn.run("app:app", host="127.0.0.1", port=5000, reload=True)
