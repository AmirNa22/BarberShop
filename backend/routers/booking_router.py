import logging
from typing import Optional
from fastapi import APIRouter, Query, status
from fastapi.responses import JSONResponse
from schemas.appointments import AppointmentCreate
from services import ServiceError
from services.booking_service import create_new_appointment, get_slots_availability

logger = logging.getLogger(__name__)
router = APIRouter()


@router.get("/api/available-slots", summary="دریافت ساعت‌های شروع آزاد متناسب با مدت خدمات")
def get_available_slots(
    date: str = Query(..., description="تاریخ مورد نظر به فرمت YYYY-MM-DD"),
    service_ids: Optional[list[str]] = Query(
        default=None,
        description="شناسه خدمات انتخاب‌شده (می‌تواند چندبار تکرار شود یا با کاما جدا گردد)",
    ),
):
    """محاسبه ساعت‌های شروع ممکن برای مجموع مدت خدمات با رعایت قوانین R3 و R5 تا R8"""
    try:
        return get_slots_availability(date, service_ids)
    except ServiceError:
        raise
    except Exception:
        logger.exception("خطای داخلی هنگام استعلام اسلات‌ها")
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"status": "error", "message": "خطای داخلی سرور هنگام دریافت ساعت‌های آزاد رخ داد."},
        )


@router.post("/api/appointments", status_code=status.HTTP_201_CREATED, summary="ثبت نوبت جدید")
def create_appointment(payload: AppointmentCreate):
    """ثبت نوبت جدید با اعتبارسنجی قطعی قوانین R3 و R5 تا R8"""
    try:
        return create_new_appointment(payload)
    except ServiceError:
        raise
    except Exception:
        logger.exception("خطای داخلی هنگام ثبت نوبت")
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"status": "error", "message": "خطای داخلی سرور هنگام ثبت نوبت رخ داد."},
        )
