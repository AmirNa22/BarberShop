from typing import Any
from pydantic import BaseModel, Field, field_validator
from schemas.appointments import normalize_digits


def _parse_int_field(value: Any, error_msg: str) -> int:
    """تبدیل امن عدد یا رشته عددی فارسی/انگلیسی به عدد صحیح"""
    if isinstance(value, bool):
        raise ValueError(error_msg)
    if isinstance(value, int):
        return value
    if isinstance(value, str):
        normalized = normalize_digits(value.strip())
        if not normalized:
            raise ValueError(error_msg)
        try:
            return int(normalized)
        except ValueError:
            raise ValueError(error_msg)
    raise ValueError(error_msg)


class ServicePayload(BaseModel):
    name: str = Field(..., description="نام خدمت")
    price: int = Field(..., description="قیمت خدمت به تومان")
    duration: int = Field(..., description="مدت‌زمان خدمت به دقیقه")

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        collapsed = " ".join((v or "").split())
        if not collapsed:
            raise ValueError("وارد کردن نام خدمت الزامی است.")
        if len(collapsed) < 2:
            raise ValueError("نام خدمت باید حداقل دارای ۲ کاراکتر معتبر باشد.")
        if len(collapsed) > 80:
            raise ValueError("نام خدمت نباید بیشتر از ۸۰ کاراکتر باشد.")
        return collapsed

    @field_validator("price", mode="before")
    @classmethod
    def validate_price(cls, v: Any) -> int:
        parsed = _parse_int_field(v, "قیمت خدمت باید یک عدد صحیح مثبت باشد.")
        if parsed <= 0:
            raise ValueError("قیمت خدمت باید بزرگ‌تر از صفر تومان باشد.")
        return parsed

    @field_validator("duration", mode="before")
    @classmethod
    def validate_duration(cls, v: Any) -> int:
        parsed = _parse_int_field(v, "مدت‌زمان خدمت باید یک عدد صحیح به دقیقه باشد.")
        if parsed < 5 or parsed > 480:
            raise ValueError("مدت‌زمان خدمت باید بین ۵ تا ۴۸۰ دقیقه باشد.")
        return parsed


class ServiceStatusUpdate(BaseModel):
    is_active: bool = Field(..., description="وضعیت فعال یا غیرفعال بودن خدمت")
