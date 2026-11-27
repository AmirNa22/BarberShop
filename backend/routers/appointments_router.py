import logging
from fastapi import APIRouter, Depends, Query, status
from fastapi.responses import JSONResponse
from routers.auth_router import require_admin
from services import ServiceError
from services.appointments_service import cancel_appointment_by_id, list_appointments_by_date

logger = logging.getLogger(__name__)
router = APIRouter()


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
