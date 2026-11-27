from datetime import datetime, timedelta
import re

import services.appointments_service as appointments_service


def open_future_date(days_ahead: int = 10) -> str:
    dt = datetime.now() + timedelta(days=days_ahead)
    while dt.weekday() == 4:  # جمعه پیش‌فرض تعطیل است
        dt += timedelta(days=1)
    return dt.strftime("%Y-%m-%d")


def _book_sample_appointment(
    client,
    *,
    name: str = "سارا احمدی",
    phone: str = "09123456789",
    time_str: str = "11:00",
    date_str: str | None = None,
) -> dict:
    target_date = date_str or open_future_date()
    services = client.get("/api/services").json()
    res = client.post(
        "/api/appointments",
        json={
            "name": name,
            "phone": phone,
            "service_ids": [services[0]["id"], services[1]["id"]],
            "date": target_date,
            "time": time_str,
        },
    )
    assert res.status_code == 201
    return res.json()["appointment"]


def test_booking_issues_unique_six_digit_tracking_code(client):
    """هر نوبت جدید باید کد پیگیری ۶ رقمی عددی و یکتا دریافت کند"""
    target_date = open_future_date(6)
    apt1 = _book_sample_appointment(client, phone="09121112233", time_str="10:00", date_str=target_date)
    apt2 = _book_sample_appointment(client, phone="09124445566", time_str="12:00", date_str=target_date)

    for code in (apt1["tracking_code"], apt2["tracking_code"]):
        assert re.fullmatch(r"\d{6}", code)
        assert 100000 <= int(code) <= 999999

    assert apt1["tracking_code"] != apt2["tracking_code"]


def test_customer_track_appointment_success_and_isolation(client):
    """مشتری با شماره موبایل (حتی ارقام فارسی) و کد پیگیری فقط نوبت خودش را می‌بیند"""
    target_date = open_future_date(7)
    apt1 = _book_sample_appointment(
        client,
        name="کاوه آهنگر",
        phone="09123456789",
        time_str="10:30",
        date_str=target_date,
    )
    _book_sample_appointment(
        client,
        name="مشتری دیگر",
        phone="09359998877",
        time_str="14:00",
        date_str=target_date,
    )

    persian_digits_map = str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹")
    track_res = client.get(
        "/api/appointments/track",
        params={
            "phone": "09123456789".translate(persian_digits_map),
            "tracking_code": apt1["tracking_code"].translate(persian_digits_map),
        },
    )
    assert track_res.status_code == 200
    body = track_res.json()
    assert body["status"] == "success"
    tracked = body["appointment"]
    assert tracked["id"] == apt1["id"]
    assert tracked["name"] == "کاوه آهنگر"
    assert tracked["tracking_code"] == apt1["tracking_code"]
    assert tracked["total_price"] == 600000
    assert tracked["duration"] == 90
    assert tracked["can_cancel"] is True
    assert tracked["cancel_disabled_reason"] is None


def test_customer_track_wrong_code_wrong_phone_and_invalid_format(client):
    """کد پیگیری غلط، عدم تطابق موبایل یا فرمت غیر ۶ رقمی باید رد شوند"""
    target_date = open_future_date(8)
    apt1 = _book_sample_appointment(client, phone="09121112233", time_str="10:00", date_str=target_date)
    apt2 = _book_sample_appointment(client, phone="09124445566", time_str="12:00", date_str=target_date)

    # کد اشتباه با موبایل درست -> 404
    wrong_code = "000000" if apt1["tracking_code"] != "000000" else "999999"
    res_wrong_code = client.get(
        "/api/appointments/track",
        params={"phone": "09121112233", "tracking_code": wrong_code},
    )
    assert res_wrong_code.status_code == 404

    # کد پیگیری نوبت دوم با شماره موبایل مشتری اول -> 404 (عدم نشت اطلاعات دیگران)
    res_mismatch = client.get(
        "/api/appointments/track",
        params={"phone": "09121112233", "tracking_code": apt2["tracking_code"]},
    )
    assert res_mismatch.status_code == 404

    # کد غیر ۶ رقمی -> 422
    res_bad_format = client.get(
        "/api/appointments/track",
        params={"phone": "09121112233", "tracking_code": "1234"},
    )
    assert res_bad_format.status_code == 422
    assert "tracking_code" in res_bad_format.json()["errors"]


def test_customer_cancel_within_deadline_succeeds_and_frees_slot(client):
    """لغو نوبت توسط مشتری پیش از مهلت ۲ ساعته باید نوبت را لغو و بازه را آزاد کند"""
    target_date = open_future_date(12)
    apt = _book_sample_appointment(client, phone="09123456789", time_str="11:00", date_str=target_date)

    cancel_res = client.post(
        "/api/appointments/track/cancel",
        json={"phone": "09123456789", "tracking_code": apt["tracking_code"]},
    )
    assert cancel_res.status_code == 200
    data = cancel_res.json()
    assert data["appointment"]["status"] == "cancelled"
    assert data["appointment"]["can_cancel"] is False
    assert "قبلاً لغو شده" in data["appointment"]["cancel_disabled_reason"]

    # بازه آزاد شده و دوباره قابل رزرو است (قانون R4)
    times = [
        s["time"]
        for s in client.get("/api/available-slots", params={"date": target_date}).json()["slots"]
    ]
    assert "11:00" in times

    # تلاش مجدد برای لغو نوبت لغوشده باید با کد 400 رد شود
    again_res = client.post(
        "/api/appointments/track/cancel",
        json={"phone": "09123456789", "tracking_code": apt["tracking_code"]},
    )
    assert again_res.status_code == 400


def test_customer_late_cancellation_rejected_by_rule_r9(client, monkeypatch, admin_headers):
    """قانون R9: اگر کمتر از ۲ ساعت تا نوبت باقی مانده باشد، پیگیری دلیل را نشان دهد و لغو با 400 رد شود"""
    target_date = open_future_date(14)
    apt = _book_sample_appointment(
        client,
        name="سهیل راد",
        phone="09128889900",
        time_str="15:00",
        date_str=target_date,
    )
    apt_start = datetime.strptime(f"{target_date} 15:00", "%Y-%m-%d %H:%M")

    class LateClock(datetime):
        @classmethod
        def now(cls, tz=None):
            # ۱ ساعت و ۵۹ دقیقه مانده به شروع نوبت (دیرتر از مهلت ۲ ساعته)
            return apt_start - timedelta(hours=1, minutes=59)

    monkeypatch.setattr(appointments_service, "datetime", LateClock)

    track_late = client.get(
        "/api/appointments/track",
        params={"phone": "09128889900", "tracking_code": apt["tracking_code"]},
    )
    assert track_late.status_code == 200
    tracked_apt = track_late.json()["appointment"]
    assert tracked_apt["can_cancel"] is False
    assert "مهلت لغو" in tracked_apt["cancel_disabled_reason"]

    cancel_late = client.post(
        "/api/appointments/track/cancel",
        json={"phone": "09128889900", "tracking_code": apt["tracking_code"]},
    )
    assert cancel_late.status_code == 400
    assert "مهلت لغو" in cancel_late.json()["message"]

    # اطمینان از اینکه نوبت در دیتابیس همچنان فعال مانده است
    admin_list = client.get(
        "/api/appointments",
        params={"date": target_date},
        headers=admin_headers,
    ).json()
    assert admin_list[0]["status"] == "active"

    # اما وقتی ۲ ساعت و ۱ دقیقه مانده باشد، لغو مجاز است
    class OnTimeClock(datetime):
        @classmethod
        def now(cls, tz=None):
            return apt_start - timedelta(hours=2, minutes=1)

    monkeypatch.setattr(appointments_service, "datetime", OnTimeClock)
    cancel_on_time = client.post(
        "/api/appointments/track/cancel",
        json={"phone": "09128889900", "tracking_code": apt["tracking_code"]},
    )
    assert cancel_on_time.status_code == 200
    assert cancel_on_time.json()["appointment"]["status"] == "cancelled"
