from typing import Optional
from pydantic import BaseModel, Field, field_validator
from schemas.appointments import parse_iranian_phone


class AdminLoginRequest(BaseModel):
    phone: str = Field(..., description="شماره موبایل ۱۱ رقمی مدیر")
    password: str = Field(..., description="رمز عبور مدیر")

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: str) -> str:
        return parse_iranian_phone(v)

    @field_validator("password")
    @classmethod
    def validate_password(cls, v: str) -> str:
        if not (v or "").strip():
            raise ValueError("وارد کردن رمز عبور الزامی است.")
        return v


class AdminAccountUpdateRequest(BaseModel):
    phone: str = Field(..., description="شماره موبایل جدید مدیر")
    current_password: str = Field(..., description="رمز عبور فعلی جهت تأیید هویت")
    new_password: Optional[str] = Field(default=None, description="رمز عبور جدید (اختیاری در صورت عدم تغییر رمز)")

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: str) -> str:
        return parse_iranian_phone(v)

    @field_validator("current_password")
    @classmethod
    def validate_current_password(cls, v: str) -> str:
        if not (v or "").strip():
            raise ValueError("وارد کردن رمز عبور فعلی برای تغییر مشخصات ورود الزامی است.")
        return v

    @field_validator("new_password")
    @classmethod
    def validate_new_password(cls, v: Optional[str]) -> Optional[str]:
        if v is None or v == "":
            return None
        if not v.strip():
            raise ValueError("رمز عبور جدید نمی‌تواند فقط شامل فاصله باشد.")
        if len(v) < 6:
            raise ValueError("رمز عبور جدید باید حداقل ۶ کاراکتر باشد.")
        if len(v) > 128:
            raise ValueError("رمز عبور جدید نباید بیشتر از ۱۲۸ کاراکتر باشد.")
        return v
