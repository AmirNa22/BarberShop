import logging
from config import get_auth_expire_minutes, get_auth_secret
from security import create_jwt_token, decode_jwt_token, hash_password, verify_password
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


def update_admin_account(
    admin_id: int,
    new_phone: str,
    current_password: str,
    new_password: str | None = None,
) -> dict:
    """به‌روزرسانی شماره موبایل و/یا رمز عبور مدیر پس از اعتبارسنجی رمز فعلی"""
    conn = open_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT id, phone, password_hash FROM admin_users WHERE id = ?",
            (admin_id,),
        )
        admin = cursor.fetchone()
        if not admin:
            raise ServiceError("حساب کاربری مدیر یافت نشد.", status_code=404)

        if not verify_password(current_password, admin["password_hash"]):
            logger.warning("تلاش ناموفق تغییر مشخصات ورود مدیر (رمز فعلی اشتباه) | admin_id=%s", admin_id)
            raise ServiceError("رمز عبور فعلی اشتباه است.", status_code=400, field="current_password")

        cursor.execute(
            "SELECT id FROM admin_users WHERE phone = ? AND id != ?",
            (new_phone, admin_id),
        )
        if cursor.fetchone():
            raise ServiceError("این شماره موبایل برای حساب مدیر دیگری ثبت شده است.", status_code=409, field="phone")

        next_hash = hash_password(new_password) if new_password else admin["password_hash"]
        cursor.execute(
            "UPDATE admin_users SET phone = ?, password_hash = ? WHERE id = ?",
            (new_phone, next_hash, admin_id),
        )
        conn.commit()
    finally:
        conn.close()

    logger.info(
        "اطلاعات ورود مدیر به‌روزرسانی شد | admin_id=%s password_changed=%s",
        admin_id,
        bool(new_password),
    )
    return {
        "status": "success",
        "message": (
            "شماره موبایل و رمز عبور ورود با موفقیت به‌روزرسانی شدند."
            if new_password
            else "شماره موبایل ورود با موفقیت به‌روزرسانی شد."
        ),
        "admin": {"id": admin_id, "phone": new_phone},
        "password_changed": bool(new_password),
    }
