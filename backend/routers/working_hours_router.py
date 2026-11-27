import logging
from fastapi import APIRouter, Depends, status
from fastapi.responses import JSONResponse
from routers.auth_router import require_admin
from schemas.working_hours import TimeOffCreateRequest, WorkingHoursUpdateRequest
from services import ServiceError
from services.working_hours_service import (
    create_time_off,
    delete_time_off,
    list_time_off,
    list_working_hours,
    update_working_hours,
)

logger = logging.getLogger(__name__)
router = APIRouter()


@router.get("/api/admin/working-hours", summary="دریافت برنامه ساعات کاری هفته")
def get_working_hours(_admin: dict = Depends(require_admin)):
    """دریافت برنامه ساعات کاری ۷ روز هفته (شنبه تا جمعه)"""
    try:
        return list_working_hours()
    except ServiceError:
        raise
    except Exception:
        logger.exception("خطای داخلی هنگام دریافت ساعات کاری")
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"status": "error", "message": "خطای داخلی سرور هنگام دریافت ساعات کاری رخ داد."},
        )


@router.put("/api/admin/working-hours", summary="ویرایش برنامه ساعات کاری هفته")
def put_working_hours(
    payload: WorkingHoursUpdateRequest,
    _admin: dict = Depends(require_admin),
):
    """ذخیره ساعات کاری یا تعطیلی روزهای هفته همراه با هشدار تداخل نوبت‌ها"""
    try:
        return update_working_hours(payload)
    except ServiceError:
        raise
    except Exception:
        logger.exception("خطای داخلی هنگام ذخیره ساعات کاری")
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"status": "error", "message": "خطای داخلی سرور هنگام ذخیره ساعات کاری رخ داد."},
        )


@router.get("/api/admin/time-off", summary="دریافت لیست تعطیلات خاص و مرخصی‌های ساعتی")
def get_time_off(_admin: dict = Depends(require_admin)):
    """دریافت تمام تعطیلات تاریخ خاص و مرخصی‌های چندساعته"""
    try:
        return list_time_off()
    except ServiceError:
        raise
    except Exception:
        logger.exception("خطای داخلی هنگام دریافت تعطیلات و مرخصی‌ها")
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"status": "error", "message": "خطای داخلی سرور هنگام دریافت تعطیلات رخ داد."},
        )


@router.post("/api/admin/time-off", status_code=status.HTTP_201_CREATED, summary="ثبت تعطیلی یا مرخصی ساعتی")
def post_time_off(
    payload: TimeOffCreateRequest,
    _admin: dict = Depends(require_admin),
):
    """ثبت تعطیلی تاریخ خاص یا مرخصی چندساعته همراه با هشدار در صورت داشتن نوبت قبلی"""
    try:
        return create_time_off(payload)
    except ServiceError:
        raise
    except Exception:
        logger.exception("خطای داخلی هنگام ثبت تعطیلی یا مرخصی")
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"status": "error", "message": "خطای داخلی سرور هنگام ثبت تعطیلی یا مرخصی رخ داد."},
        )


@router.delete("/api/admin/time-off/{time_off_id}", summary="حذف تعطیلی یا مرخصی")
def remove_time_off(time_off_id: int, _admin: dict = Depends(require_admin)):
    """حذف یک تعطیلی یا مرخصی ثبت‌شده"""
    try:
        return delete_time_off(time_off_id)
    except ServiceError:
        raise
    except Exception:
        logger.exception("خطای داخلی هنگام حذف تعطیلی یا مرخصی")
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"status": "error", "message": "خطای داخلی سرور هنگام حذف تعطیلی یا مرخصی رخ داد."},
        )
