import logging
from fastapi import APIRouter, Depends, status
from fastapi.responses import JSONResponse
from routers.auth_router import require_admin
from schemas.services import ServicePayload, ServiceStatusUpdate
from services import ServiceError
from services.services_service import (
    create_service,
    delete_service,
    get_health_status,
    list_all_services,
    set_service_active,
    update_service,
)

logger = logging.getLogger(__name__)
router = APIRouter()


@router.get("/api/test", summary="بررسی وضعیت سرور")
def test_route():
    """مسیر تست برای بررسی سلامت و ارتباط با بک‌اند"""
    return get_health_status()


@router.get("/api/services", summary="دریافت لیست خدمات فعال")
def get_services():
    """دریافت فهرست خدمات فعال آرایشگاه برای نمایش عمومی و رزرو"""
    try:
        return list_all_services(include_inactive=False)
    except ServiceError:
        raise
    except Exception:
        logger.exception("خطای داخلی هنگام دریافت لیست خدمات")
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"status": "error", "message": "خطای داخلی سرور هنگام دریافت فهرست خدمات رخ داد."},
        )


@router.get("/api/admin/services", summary="دریافت تمام خدمات (فعال و غیرفعال) برای پنل مدیریت")
def get_admin_services(_admin: dict = Depends(require_admin)):
    """دریافت فهرست کامل خدمات برای مدیریت صاحب آرایشگاه"""
    try:
        return list_all_services(include_inactive=True)
    except ServiceError:
        raise
    except Exception:
        logger.exception("خطای داخلی هنگام دریافت خدمات مدیریتی")
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"status": "error", "message": "خطای داخلی سرور هنگام دریافت خدمات رخ داد."},
        )


@router.post("/api/admin/services", status_code=status.HTTP_201_CREATED, summary="افزودن خدمت جدید")
def create_admin_service(payload: ServicePayload, _admin: dict = Depends(require_admin)):
    """افزودن خدمت جدید با نام، قیمت و مدت‌زمان دلخواه"""
    try:
        return create_service(payload.name, payload.price, payload.duration)
    except ServiceError:
        raise
    except Exception:
        logger.exception("خطای داخلی هنگام افزودن خدمت")
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"status": "error", "message": "خطای داخلی سرور هنگام افزودن خدمت رخ داد."},
        )


@router.put("/api/admin/services/{service_id}", summary="ویرایش خدمت")
def update_admin_service(
    service_id: int,
    payload: ServicePayload,
    _admin: dict = Depends(require_admin),
):
    """ویرایش نام، قیمت و مدت‌زمان یک خدمت"""
    try:
        return update_service(service_id, payload.name, payload.price, payload.duration)
    except ServiceError:
        raise
    except Exception:
        logger.exception("خطای داخلی هنگام ویرایش خدمت")
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"status": "error", "message": "خطای داخلی سرور هنگام ویرایش خدمت رخ داد."},
        )


@router.patch("/api/admin/services/{service_id}/status", summary="تغییر وضعیت فعال/غیرفعال خدمت")
def update_admin_service_status(
    service_id: int,
    payload: ServiceStatusUpdate,
    _admin: dict = Depends(require_admin),
):
    """فعال یا غیرفعال کردن خدمت"""
    try:
        return set_service_active(service_id, payload.is_active)
    except ServiceError:
        raise
    except Exception:
        logger.exception("خطای داخلی هنگام تغییر وضعیت خدمت")
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"status": "error", "message": "خطای داخلی سرور هنگام تغییر وضعیت خدمت رخ داد."},
        )


@router.delete("/api/admin/services/{service_id}", summary="حذف خدمت بدون سابقه نوبت")
def delete_admin_service(service_id: int, _admin: dict = Depends(require_admin)):
    """حذف خدمت در صورتی که هیچ نوبتی برای آن ثبت نشده باشد"""
    try:
        return delete_service(service_id)
    except ServiceError:
        raise
    except Exception:
        logger.exception("خطای داخلی هنگام حذف خدمت")
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"status": "error", "message": "خطای داخلی سرور هنگام حذف خدمت رخ داد."},
        )
