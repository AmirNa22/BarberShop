import re
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field, field_validator, model_validator

# گام نقاط شروع نوبت‌ها: ۱۵ دقیقه‌ای (مثلاً ۱۰:۰۰، ۱۰:۱۵، ۱۰:۳۰، ۱۰:۴۵)
VALID_SLOTS = [
    "10:00", "10:15", "10:30", "10:45",
    "11:00", "11:15", "11:30", "11:45",
    "12:00", "12:15", "12:30", "12:45",
    "13:00", "13:15", "13:30", "13:45",
    "14:00", "14:15", "14:30", "14:45",
    "15:00", "15:15", "15:30", "15:45",
    "16:00", "16:15", "16:30", "16:45",
    "17:00", "17:15", "17:30", "17:45",
    "18:00", "18:15", "18:30", "18:45",
    "19:00", "19:15", "19:30", "19:45",
]

ISO_DATE_PATTERN = re.compile(r"^\d{4}-\d{2}-\d{2}$")
IR_PHONE_PATTERN = re.compile(r"^09\d{9}$")
TRACKING_CODE_PATTERN = re.compile(r"^\d{6}$")
SLOT_TIME_PATTERN = re.compile(r"^([01]\d|2[0-3]):(00|15|30|45)$")
# نگهداری نام قبلی برای سازگاری در صورت ایمپورت بیرونی
HALF_HOUR_TIME_PATTERN = SLOT_TIME_PATTERN


def normalize_digits(text: str) -> str:
    """تبدیل ارقام فارسی و عربی به ارقام انگلیسی"""
    if not text:
        return ""
    persian_digits = "۰۱۲۳۴۵۶۷۸۹"
    arabic_digits = "٠١٢٣٤٥٦٧٨٩"
    for i in range(10):
        text = text.replace(persian_digits[i], str(i)).replace(arabic_digits[i], str(i))
    return text


def parse_iranian_phone(value: str) -> str:
    """اعتبارسنجی شماره موبایل ۱۱ رقمی ایران پس از نرمال‌سازی ارقام فارسی/عربی"""
    normalized = normalize_digits((value or "").strip())
    if not normalized:
        raise ValueError("وارد کردن شماره موبایل الزامی است.")
    if not IR_PHONE_PATTERN.match(normalized):
        raise ValueError("شماره موبایل نامعتبر است. شماره باید ۱۱ رقم بوده و با ۰۹ شروع شود (مثال: 09123456789).")
    return normalized


def parse_tracking_code(value: str) -> str:
    """اعتبارسنجی کد پیگیری ۶ رقمی پس از نرمال‌سازی ارقام فارسی/عربی"""
    normalized = normalize_digits((value or "").strip())
    if not normalized:
        raise ValueError("وارد کردن کد پیگیری ۶ رقمی الزامی است.")
    if not TRACKING_CODE_PATTERN.match(normalized):
        raise ValueError("کد پیگیری باید دقیقاً ۶ رقم عددی باشد.")
    return normalized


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
    service_ids: Optional[list[int]] = Field(default=None, description="فهرست شناسه خدمات انتخاب‌شده")
    service_name: Optional[str] = Field(default=None, description="نام خدمت انتخاب‌شده (پشتیبانی تک‌خدمت)")
    date: str = Field(..., description="تاریخ نوبت به فرمت YYYY-MM-DD")
    time: str = Field(..., description="ساعت شروع در بازه‌های ۱۵ دقیقه‌ای")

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
        return parse_iranian_phone(v)

    @field_validator("service_ids")
    @classmethod
    def validate_service_ids(cls, v: Optional[list[int]]) -> Optional[list[int]]:
        if v is None:
            return None
        if len(v) == 0:
            raise ValueError("لطفاً حداقل یک خدمت را انتخاب کنید.")
        for item in v:
            if item <= 0:
                raise ValueError("شناسه خدمت انتخاب‌شده نامعتبر است.")
        return list(dict.fromkeys(v))

    @field_validator("service_name")
    @classmethod
    def validate_service_name(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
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
        if not SLOT_TIME_PATTERN.match(cleaned):
            raise ValueError("ساعت انتخابی نامعتبر است. نقاط شروع نوبت در بازه‌های ۱۵ دقیقه‌ای (مثلاً ۱۰:۰۰، ۱۰:۱۵، ۱۰:۳۰ یا ۱۰:۴۵) تنظیم می‌شوند.")
        return cleaned

    @field_validator("date")
    @classmethod
    def validate_date(cls, v: str) -> str:
        return parse_iso_date(v)

    @model_validator(mode="after")
    def validate_service_selection_present(self):
        if not self.service_ids and not self.service_name:
            raise ValueError("انتخاب حداقل یک خدمت الزامی است.")
        return self


class CustomerTrackingLookup(BaseModel):
    phone: str = Field(..., description="شماره موبایل مشتری")
    tracking_code: str = Field(..., description="کد پیگیری ۶ رقمی نوبت")

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: str) -> str:
        return parse_iranian_phone(v)

    @field_validator("tracking_code")
    @classmethod
    def validate_tracking_code(cls, v: str) -> str:
        return parse_tracking_code(v)
