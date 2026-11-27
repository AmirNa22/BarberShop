import re
from typing import Optional
from pydantic import BaseModel, Field, field_validator, model_validator
from schemas.appointments import normalize_digits, parse_iso_date

TIME_HHMM_PATTERN = re.compile(r"^([01]\d|2[0-3]):([0-5]\d)$")


def parse_hhmm_time(value: str, label: str = "ساعت") -> str:
    cleaned = normalize_digits((value or "").strip())
    if not TIME_HHMM_PATTERN.match(cleaned):
        raise ValueError(f"فرمت {label} نامعتبر است (فرمت استاندارد: HH:MM مثل 10:00).")
    return cleaned


class WorkingDayUpdate(BaseModel):
    day_of_week: int = Field(..., ge=0, le=6, description="شماره روز هفته (۰=شنبه تا ۶=جمعه)")
    start_time: str = Field(..., description="ساعت شروع به فرمت HH:MM")
    end_time: str = Field(..., description="ساعت پایان به فرمت HH:MM")
    is_closed: bool = Field(default=False, description="تعطیل بودن روز هفته")

    @field_validator("start_time")
    @classmethod
    def validate_start_time(cls, v: str) -> str:
        return parse_hhmm_time(v, "ساعت شروع")

    @field_validator("end_time")
    @classmethod
    def validate_end_time(cls, v: str) -> str:
        return parse_hhmm_time(v, "ساعت پایان")

    @model_validator(mode="after")
    def validate_time_order(self):
        if not self.is_closed and self.start_time >= self.end_time:
            raise ValueError("در روزهای کاری، ساعت شروع باید کوچک‌تر از ساعت پایان باشد.")
        return self


class WorkingHoursUpdateRequest(BaseModel):
    days: list[WorkingDayUpdate] = Field(..., min_length=1, max_length=7)

    @model_validator(mode="after")
    def validate_unique_days(self):
        seen = [d.day_of_week for d in self.days]
        if len(seen) != len(set(seen)):
            raise ValueError("روزهای هفته در درخواست نباید تکراری باشند.")
        return self


class TimeOffCreateRequest(BaseModel):
    date: str = Field(..., description="تاریخ به فرمت YYYY-MM-DD")
    is_full_day: bool = Field(default=True, description="تعطیلی کل روز (true) یا مرخصی ساعتی (false)")
    start_time: Optional[str] = Field(default=None, description="ساعت شروع مرخصی در حالت ساعتی")
    end_time: Optional[str] = Field(default=None, description="ساعت پایان مرخصی در حالت ساعتی")
    reason: Optional[str] = Field(default=None, max_length=120, description="توضیح اختیاری")

    @field_validator("date")
    @classmethod
    def validate_date(cls, v: str) -> str:
        return parse_iso_date(v)

    @field_validator("reason")
    @classmethod
    def validate_reason(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = " ".join(v.split())
        return cleaned or None

    @model_validator(mode="after")
    def validate_leave_window(self):
        if self.is_full_day:
            self.start_time = None
            self.end_time = None
            return self

        if not self.start_time or not self.end_time:
            raise ValueError("برای مرخصی ساعتی، وارد کردن ساعت شروع و پایان الزامی است.")

        self.start_time = parse_hhmm_time(self.start_time, "ساعت شروع مرخصی")
        self.end_time = parse_hhmm_time(self.end_time, "ساعت پایان مرخصی")
        if self.start_time >= self.end_time:
            raise ValueError("ساعت شروع مرخصی باید قبل از ساعت پایان آن باشد.")
        return self
