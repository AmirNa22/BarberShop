from pydantic import BaseModel, Field, field_validator
from schemas.appointments import IR_PHONE_PATTERN, normalize_digits


class AdminLoginRequest(BaseModel):
    phone: str = Field(..., description="شماره موبایل ۱۱ رقمی مدیر")
    password: str = Field(..., description="رمز عبور مدیر")

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: str) -> str:
        normalized = normalize_digits((v or "").strip())
        if not normalized:
            raise ValueError("وارد کردن شماره موبایل الزامی است.")
        if not IR_PHONE_PATTERN.match(normalized):
            raise ValueError("شماره موبایل نامعتبر است. شماره باید ۱۱ رقم بوده و با ۰۹ شروع شود (مثال: 09123456789).")
        return normalized

    @field_validator("password")
    @classmethod
    def validate_password(cls, v: str) -> str:
        if not (v or "").strip():
            raise ValueError("وارد کردن رمز عبور الزامی است.")
        return v
