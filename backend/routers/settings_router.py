import logging
from fastapi import APIRouter, Depends, status
from fastapi.responses import JSONResponse
from routers.auth_router import require_admin
from schemas.settings import SettingsUpdateRequest
from services import ServiceError
from services.settings_service import get_all_settings, update_settings

logger = logging.getLogger(__name__)
router = APIRouter()


@router.get("/api/settings/public", summary="دریافت تنظیمات عمومی آرایشگاه")
def get_public_settings_route():
    """دریافت نام آرایشگاه و مهلت لغو مشتری برای استفاده عمومی در صفحات فرانت‌اند"""
    try:
        return get_all_settings()
    except ServiceError:
        raise
    except Exception:
        logger.exception("خطای داخلی هنگام دریافت تنظیمات عمومی")
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"status": "error", "message": "خطای داخلی سرور هنگام دریافت تنظیمات رخ داد."},
        )


@router.get("/api/admin/settings", summary="دریافت تنظیمات سامانه برای پنل مدیریت")
def get_admin_settings_route(_admin: dict = Depends(require_admin)):
    """دریافت تنظیمات عمومی در پنل مدیریت صاحب کار (نیازمند توکن)"""
    try:
        return get_all_settings()
    except ServiceError:
        raise
    except Exception:
        logger.exception("خطای داخلی هنگام دریافت تنظیمات پنل مدیریت")
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"status": "error", "message": "خطای داخلی سرور هنگام دریافت تنظیمات رخ داد."},
        )


@router.put("/api/admin/settings", summary="به‌روزرسانی تنظیمات عمومی آرایشگاه")
def update_admin_settings_route(
    payload: SettingsUpdateRequest,
    _admin: dict = Depends(require_admin),
):
    """ویرایش نام آرایشگاه و مهلت لغو مشتری در پنل مدیریت (نیازمند توکن)"""
    try:
        return update_settings(payload)
    except ServiceError:
        raise
    except Exception:
        logger.exception("خطای داخلی هنگام ذخیره تنظیمات")
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"status": "error", "message": "خطای داخلی سرور هنگام ذخیره تنظیمات رخ داد."},
        )
