from typing import Any
from pydantic import BaseModel, Field, field_validator
from schemas.services import _parse_int_field


class SettingsUpdateRequest(BaseModel):
    shop_name: str = Field(..., description="نام آرایشگاه")
    cancellation_deadline_hours: int = Field(..., description="مهلت لغو نوبت توسط مشتری پیش از شروع (به ساعت)")

    @field_validator("shop_name")
    @classmethod
    def validate_shop_name(cls, v: str) -> str:
        collapsed = " ".join((v or "").split())
        if not collapsed:
            raise ValueError("وارد کردن نام آرایشگاه الزامی است.")
        if len(collapsed) < 2:
            raise ValueError("نام آرایشگاه باید حداقل ۲ کاراکتر باشد.")
        if len(collapsed) > 80:
            raise ValueError("نام آرایشگاه نباید بیشتر از ۸۰ کاراکتر باشد.")
        return collapsed

    @field_validator("cancellation_deadline_hours", mode="before")
    @classmethod
    def validate_cancellation_deadline_hours(cls, v: Any) -> int:
        parsed = _parse_int_field(v, "مهلت لغو نوبت باید یک عدد صحیح به ساعت باشد.")
        if parsed < 0 or parsed > 72:
            raise ValueError("مهلت لغو نوبت باید بین ۰ تا ۷۲ ساعت باشد.")
        return parsed
