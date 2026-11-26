import re
from datetime import datetime
from pydantic import BaseModel, Field, field_validator

# اسلات‌های زمانی معتبر ۳۰ دقیقه‌ای بین ۱۰:۰۰ تا ۲۰:۰۰ (قانون R1)
VALID_SLOTS = [
    "10:00", "10:30", "11:00", "11:30",
    "12:00", "12:30", "13:00", "13:30",
    "14:00", "14:30", "15:00", "15:30",
    "16:00", "16:30", "17:00", "17:30",
    "18:00", "18:30", "19:00", "19:30"
]


def normalize_digits(text: str) -> str:
    """تبدیل ارقام فارسی و عربی به ارقام انگلیسی"""
    if not text:
        return ""
    persian_digits = "۰۱۲۳۴۵۶۷۸۹"
    arabic_digits = "٠١٢٣٤٥٦٧٨٩"
    for i in range(10):
        text = text.replace(persian_digits[i], str(i)).replace(arabic_digits[i], str(i))
    return text


class AppointmentCreate(BaseModel):
    name: str = Field(..., description="نام و نام خانوادگی مشتری")
    phone: str = Field(..., description="شماره موبایل ۱۱ رقمی معتبر ایران")
    service_name: str = Field(..., description="نام خدمت انتخاب‌شده")
    date: str = Field(..., description="تاریخ نوبت به فرمت YYYY-MM-DD")
    time: str = Field(..., description="ساعت اسلات ۳۰ دقیقه‌ای")

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        v = (v or "").strip()
        if len(v) < 2:
            raise ValueError("نام و نام خانوادگی باید حداقل دارای ۲ کاراکتر باشد.")
        if len(v) > 50:
            raise ValueError("نام و نام خانوادگی نباید بیشتر از ۵۰ کاراکتر باشد.")
        return v

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: str) -> str:
        v = normalize_digits((v or "").strip())
        if not re.match(r"^09\d{9}$", v):
            raise ValueError("شماره موبایل نامعتبر است. شماره باید ۱۱ رقم بوده و با ۰۹ شروع شود (مثال: 09123456789).")
        return v

    @field_validator("service_name")
    @classmethod
    def validate_service_name(cls, v: str) -> str:
        v = (v or "").strip()
        if not v:
            raise ValueError("انتخاب خدمت الزامی است.")
        return v

    @field_validator("time")
    @classmethod
    def validate_time(cls, v: str) -> str:
        v = (v or "").strip()
        if v not in VALID_SLOTS:
            raise ValueError("ساعت انتخابی نامعتبر است. ساعات کاری بین ۱۰:۰۰ تا ۲۰:۰۰ و در بازه‌های ۳۰ دقیقه‌ای می‌باشد.")
        return v

    @field_validator("date")
    @classmethod
    def validate_date(cls, v: str) -> str:
        v = (v or "").strip()
        try:
            datetime.strptime(v, "%Y-%m-%d")
        except ValueError:
            raise ValueError("فرمت تاریخ صحیح نمی‌باشد (فرمت استاندارد: YYYY-MM-DD).")
        return v
