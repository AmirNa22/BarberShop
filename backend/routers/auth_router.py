import logging
from fastapi import APIRouter, Depends, status
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from schemas.auth import AdminAccountUpdateRequest, AdminLoginRequest
from services import ServiceError
from services.auth_service import authenticate_admin, update_admin_account, verify_admin_token

logger = logging.getLogger(__name__)
router = APIRouter()
bearer_scheme = HTTPBearer(auto_error=False)


def require_admin(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> dict:
    """Dependency محافظت‌کننده از مسیرهای مدیریتی: درخواست بدون توکن معتبر با 401 رد می‌شود"""
    if not credentials or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise ServiceError("دسترسی غیرمجاز. لطفاً ابتدا وارد پنل مدیریت شوید.", status_code=401)
    return verify_admin_token(credentials.credentials)


@router.post("/api/auth/login", summary="ورود صاحب آرایشگاه")
def login_route(payload: AdminLoginRequest):
    """احراز هویت مدیر با شماره موبایل و رمز عبور و صدور JWT"""
    try:
        return authenticate_admin(payload.phone, payload.password)
    except ServiceError:
        raise
    except Exception:
        logger.exception("خطای داخلی هنگام ورود مدیر")
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"status": "error", "message": "مشکل موقتی در سرور هنگام ورود رخ داد."},
        )


@router.get("/api/auth/me", summary="بررسی وضعیت نشست مدیر")
def me_route(admin: dict = Depends(require_admin)):
    """دریافت مشخصات مدیر واردشده برای بررسی اعتبار توکن"""
    return {"status": "success", "admin": admin}


@router.put("/api/admin/account", summary="تغییر شماره موبایل و رمز عبور مدیر")
def update_account_route(
    payload: AdminAccountUpdateRequest,
    admin: dict = Depends(require_admin),
):
    """تغییر موبایل یا رمز ورود مدیر پس از اعتبارسنجی دقیق رمز عبور فعلی"""
    try:
        return update_admin_account(
            admin_id=admin["id"],
            new_phone=payload.phone,
            current_password=payload.current_password,
            new_password=payload.new_password,
        )
    except ServiceError:
        raise
    except Exception:
        logger.exception("خطای داخلی هنگام تغییر مشخصات حساب مدیر")
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"status": "error", "message": "مشکل موقتی در سرور هنگام تغییر مشخصات حساب رخ داد."},
        )
