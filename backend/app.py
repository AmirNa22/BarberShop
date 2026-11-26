import os
import sys

# افزودن مسیر پوشه backend به sys.path جهت امکان اجرای منعطف از ریشه یا داخل backend
current_dir = os.path.dirname(os.path.abspath(__file__))
if current_dir not in sys.path:
    sys.path.insert(0, current_dir)

from fastapi import FastAPI, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from database import get_db_connection, init_db
from routers import appointments_router, booking_router, services_router
from services import ServiceError

# مقداردهی اولیه دیتابیس
init_db()

app = FastAPI(
    title="Amir Style Studio API",
    description="سامانه مدرن نوبت‌دهی آرایشگاه توسعه‌یافته با FastAPI بر اساس استانداردهای مهندسی نرم‌افزار",
    version="2.0.0",
)

# فعال‌سازی CORS برای برقراری ارتباط با فرانت‌اند
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ----------------- مدیریت یکپارچه خطاها -----------------


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request, exc: RequestValidationError):
    errors = exc.errors()
    msg = errors[0].get("msg", "داده‌های ارسالی نامعتبر است.") if errors else "داده‌های ارسالی نامعتبر است."
    if msg.startswith("Value error, "):
        msg = msg.replace("Value error, ", "")
    return JSONResponse(
        status_code=status.HTTP_400_BAD_REQUEST,
        content={"status": "error", "message": msg},
    )


@app.exception_handler(ValueError)
async def value_error_handler(request, exc: ValueError):
    return JSONResponse(
        status_code=status.HTTP_400_BAD_REQUEST,
        content={"status": "error", "message": str(exc)},
    )


@app.exception_handler(ServiceError)
async def service_error_handler(request, exc: ServiceError):
    return JSONResponse(
        status_code=exc.status_code,
        content={"status": "error", "message": exc.message},
    )


# ----------------- اتصال مسیرهای API (Routers) -----------------

app.include_router(services_router)
app.include_router(booking_router)
app.include_router(appointments_router)


if __name__ == "__main__":
    import uvicorn

    # اجرای مستقیم سرور روی پورت ۵۰۰۰ سازگار با فرانت‌اند
    uvicorn.run("app:app", host="127.0.0.1", port=5000, reload=True)
