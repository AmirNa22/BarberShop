import logging
from fastapi import APIRouter, Depends, Query, status
from fastapi.responses import JSONResponse
from routers.auth_router import require_admin
from schemas.appointments import CustomerTrackingLookup
from services import ServiceError
from services.appointments_service import (
    cancel_appointment_by_id,
    cancel_customer_appointment,
    list_appointments_by_date,
    track_customer_appointment,
)

logger = logging.getLogger(__name__)
router = APIRouter()


@router.get("/api/appointments/track", summary="پیگیری نوبت توسط مشتری")
def track_appointment(
    phone: str = Query(..., description="شماره موبایل ۱۱ رقمی مشتری"),
    tracking_code: str = Query(..., description="کد پیگیری ۶ رقمی نوبت"),
):
    """دریافت مشخصات تنها همان نوبت منطبق با شماره موبایل و کد پیگیری همراه با وضعیت مهلت لغو (R9)"""
    try:
        return track_customer_appointment(phone, tracking_code)
    except ServiceError:
        raise
    except Exception:
        logger.exception("خطای داخلی هنگام پیگیری نوبت")
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"status": "error", "message": "خطای داخلی سرور هنگام پیگیری نوبت رخ داد."},
        )


@router.post("/api/appointments/track/cancel", summary="لغو نوبت توسط مشتری با کد پیگیری")
def customer_cancel_appointment(payload: CustomerTrackingLookup):
    """لغو نوبت توسط مشتری با بررسی تطابق کد پیگیری، موبایل و مهلت لغو (قوانین R4 و R9)"""
    try:
        return cancel_customer_appointment(payload.phone, payload.tracking_code)
    except ServiceError:
        raise
    except Exception:
        logger.exception("خطای داخلی هنگام لغو نوبت توسط مشتری")
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"status": "error", "message": "خطای داخلی سرور هنگام لغو نوبت رخ داد."},
        )


@router.get("/api/appointments", summary="دریافت لیست نوبت‌های روز")
def get_appointments(
    date: str = Query(..., description="تاریخ مورد نظر به فرمت YYYY-MM-DD"),
    _admin: dict = Depends(require_admin),
):
    """دریافت نوبت‌های یک تاریخ مشخص به ترتیب ساعت (ویژه پنل مدیریت صاحب‌کار)"""
    try:
        return list_appointments_by_date(date)
    except ServiceError:
        raise
    except Exception:
        logger.exception("خطای داخلی هنگام دریافت لیست نوبت‌ها")
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"status": "error", "message": "خطای داخلی سرور هنگام دریافت نوبت‌ها رخ داد."},
        )


@router.api_route("/api/appointments/{appointment_id}/cancel", methods=["POST", "PUT"], summary="لغو نوبت")
def cancel_appointment(
    appointment_id: int,
    _admin: dict = Depends(require_admin),
):
    """لغو نوبت بر اساس قانون R4: تغییر وضعیت به 'cancelled' بدون حذف فیزیکی رکورد"""
    try:
        return cancel_appointment_by_id(appointment_id)
    except ServiceError:
        raise
    except Exception:
        logger.exception("خطای داخلی هنگام لغو نوبت")
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"status": "error", "message": "خطای داخلی سرور هنگام لغو نوبت رخ داد."},
        )
