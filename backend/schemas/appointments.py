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

ISO_DATE_PATTERN = re.compile(r"^\d{4}-\d{2}-\d{2}$")
IR_PHONE_PATTERN = re.compile(r"^09\d{9}$")
HALF_HOUR_TIME_PATTERN = re.compile(r"^([01]\d|2[0-3]):(00|30)$")


def normalize_digits(text: str) -> str:
    """تبدیل ارقام فارسی و عربی به ارقام انگلیسی"""
    if not text:
        return ""
    persian_digits = "۰۱۲۳۴۵۶۷۸۹"
    arabic_digits = "٠١٢٣٤٥٦٧٨٩"
    for i in range(10):
        text = text.replace(persian_digits[i], str(i)).replace(arabic_digits[i], str(i))
    return text


def parse_iso_date(value: str) -> str:
    """بررسی دقیق فرمت تاریخ YYYY-MM-DD و معتبر بودن تاریخ میلادی"""
    date_str = normalize_digits((value or "").strip())
    if not ISO_DATE_PATTERN.match(date_str):
        raise ValueError("فرمت تاریخ صحیح نمی‌باشد (فرمت استاندارد: YYYY-MM-DD).")
    try:
        datetime.strptime(date_str, "%Y-%m-%d")
    except ValueError:
        raise ValueError("فرمت تاریخ صحیح نمی‌باشد (فرمت استاندارد: YYYY-MM-DD).")
    return date_str


class AppointmentCreate(BaseModel):
    name: str = Field(..., description="نام و نام خانوادگی مشتری")
    phone: str = Field(..., description="شماره موبایل ۱۱ رقمی معتبر ایران")
    service_name: str = Field(..., description="نام خدمت انتخاب‌شده")
    date: str = Field(..., description="تاریخ نوبت به فرمت YYYY-MM-DD")
    time: str = Field(..., description="ساعت اسلات ۳۰ دقیقه‌ای")

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        collapsed = " ".join((v or "").split())
        if not collapsed:
            raise ValueError("وارد کردن نام و نام خانوادگی الزامی است.")
        if len(collapsed) < 2:
            raise ValueError("نام و نام خانوادگی باید حداقل دارای ۲ کاراکتر معتبر باشد.")
        if len(collapsed) > 50:
            raise ValueError("نام و نام خانوادگی نباید بیشتر از ۵۰ کاراکتر باشد.")
        return collapsed

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: str) -> str:
        normalized = normalize_digits((v or "").strip())
        if not normalized:
            raise ValueError("وارد کردن شماره موبایل الزامی است.")
        if not IR_PHONE_PATTERN.match(normalized):
            raise ValueError("شماره موبایل نامعتبر است. شماره باید ۱۱ رقم بوده و با ۰۹ شروع شود (مثال: 09123456789).")
        return normalized

    @field_validator("service_name")
    @classmethod
    def validate_service_name(cls, v: str) -> str:
        collapsed = " ".join((v or "").split())
        if not collapsed:
            raise ValueError("انتخاب خدمت الزامی است.")
        return collapsed

    @field_validator("time")
    @classmethod
    def validate_time(cls, v: str) -> str:
        cleaned = normalize_digits((v or "").strip())
        if not cleaned:
            raise ValueError("انتخاب ساعت حضور الزامی است.")
        if not HALF_HOUR_TIME_PATTERN.match(cleaned):
            raise ValueError("ساعت انتخابی نامعتبر است. نوبت‌ها در بازه‌های ۳۰ دقیقه‌ای (مثلاً ۱۰:۰۰ یا ۱۰:۳۰) ثبت می‌شوند.")
        return cleaned

    @field_validator("date")
    @classmethod
    def validate_date(cls, v: str) -> str:
        return parse_iso_date(v)
