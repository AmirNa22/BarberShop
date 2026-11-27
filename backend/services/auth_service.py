import logging
from config import get_auth_expire_minutes, get_auth_secret
from security import create_jwt_token, decode_jwt_token, verify_password
from services import ServiceError, open_db_connection

logger = logging.getLogger("barbershop.auth")


def authenticate_admin(phone: str, password: str) -> dict:
    """بررسی شماره موبایل و رمز عبور هش‌شده و صدور توکن JWT"""
    conn = open_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT id, phone, password_hash FROM admin_users WHERE phone = ?",
            (phone,),
        )
        admin = cursor.fetchone()
    finally:
        conn.close()

    if not admin or not verify_password(password, admin["password_hash"]):
        logger.warning("تلاش ناموفق ورود به پنل مدیریت | phone=%s", phone)
        raise ServiceError("شماره موبایل یا رمز عبور اشتباه است.", status_code=401)

    token = create_jwt_token(
        subject=str(admin["id"]),
        secret=get_auth_secret(),
        expire_minutes=get_auth_expire_minutes(),
    )
    logger.info("ورود موفق مدیر | admin_id=%s", admin["id"])
    return {
        "status": "success",
        "access_token": token,
        "token_type": "bearer",
        "admin": {
            "id": admin["id"],
            "phone": admin["phone"],
        },
    }


def verify_admin_token(token: str) -> dict:
    """اعتبارسنجی JWT و اطمینان از وجود حساب مدیر در دیتابیس"""
    payload = decode_jwt_token(token, get_auth_secret())
    if not payload:
        raise ServiceError("دسترسی غیرمجاز. لطفاً ابتدا وارد پنل مدیریت شوید.", status_code=401)

    subject = payload.get("sub")
    if not subject or not str(subject).isdigit():
        raise ServiceError("دسترسی غیرمجاز. لطفاً ابتدا وارد پنل مدیریت شوید.", status_code=401)

    admin_id = int(subject)
    conn = open_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT id, phone FROM admin_users WHERE id = ?",
            (admin_id,),
        )
        admin = cursor.fetchone()
    finally:
        conn.close()

    if not admin:
        raise ServiceError("دسترسی غیرمجاز. لطفاً ابتدا وارد پنل مدیریت شوید.", status_code=401)

    return {"id": admin["id"], "phone": admin["phone"]}
