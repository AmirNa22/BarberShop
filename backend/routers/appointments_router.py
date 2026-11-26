from fastapi import APIRouter, Query, status
from fastapi.responses import JSONResponse
from services import ServiceError
from services.appointments_service import cancel_appointment_by_id, list_appointments_by_date

router = APIRouter()


@router.get("/api/appointments", summary="دریافت لیست نوبت‌های روز")
def get_appointments(date: str = Query(..., description="تاریخ مورد نظر به فرمت YYYY-MM-DD")):
    """دریافت نوبت‌های یک تاریخ مشخص به ترتیب ساعت (ویژه پنل مدیریت صاحب‌کار)"""
    try:
        return list_appointments_by_date(date)
    except ServiceError:
        raise
    except Exception as e:
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"status": "error", "message": f"خطای سرور: {str(e)}"},
        )


@router.api_route("/api/appointments/{appointment_id}/cancel", methods=["POST", "PUT"], summary="لغو نوبت")
def cancel_appointment(appointment_id: int):
    """لغو نوبت بر اساس قانون R4: تغییر وضعیت به 'cancelled' بدون حذف فیزیکی رکورد"""
    try:
        return cancel_appointment_by_id(appointment_id)
    except ServiceError:
        raise
    except Exception as e:
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"status": "error", "message": f"خطای سرور: {str(e)}"},
        )
