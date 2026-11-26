import logging
from fastapi import APIRouter, status
from fastapi.responses import JSONResponse
from services import ServiceError
from services.services_service import get_health_status, list_all_services

logger = logging.getLogger(__name__)
router = APIRouter()


@router.get("/api/test", summary="بررسی وضعیت سرور")
def test_route():
    """مسیر تست برای بررسی سلامت و ارتباط با بک‌اند"""
    return get_health_status()


@router.get("/api/services", summary="دریافت لیست خدمات")
def get_services():
    """دریافت فهرست تمام خدمات آرایشگاه از دیتابیس"""
    try:
        return list_all_services()
    except ServiceError:
        raise
    except Exception:
        logger.exception("خطای داخلی هنگام دریافت لیست خدمات")
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"status": "error", "message": "خطای داخلی سرور هنگام دریافت فهرست خدمات رخ داد."},
        )
