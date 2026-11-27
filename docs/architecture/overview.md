# نمای کلی معماری (Architecture Overview)

این سند ساختار فعلی بخش‌های پروژه **Amir Style Studio** و شیوه ارتباط آن‌ها را توصیف می‌کند.

---

## ۱. بخش‌های اصلی سامانه در وضعیت فعلی

پروژه از سه لایه مجزا و ماژولار تشکیل شده که به‌صورت محلی روی سیستم اجرا می‌شوند:

### ۱.۱. فرانت‌اند (`frontend/`)
- ساخته‌شده با **React + Vite + TypeScript + Tailwind CSS** و مسیریابی با **React Router**.
- ساختار پوشه‌ها بر پایه جداسازی اجزای عمومی و فیچرها طراحی شده است:
  - `frontend/src/ui/`: اجزای عمومی و قابل استفاده مجدد شامل `Layout`، `Card`، `Button`، `AlertBox`، `FieldError`، `StateMessage` (شامل ۴ حالت Loading Skeleton، خطا همراه با دکمه «دوباره تلاش کن»، خالی و کوتاه‌سازی متون بلند)، `StatusBadge`، `StatusBar` و `ErrorBoundary`.
  - `frontend/src/features/`: منطق و صفحات هر فیچر به صورت مستقل:
    - `services/`: صفحه اصلی خدمات فعال (`/`) و کارت‌های نمایش خدمات
    - `working-hours/`: تعاریف تایپ ساعات کاری و مرخصی برای تب ساعات کاری تنظیمات
    - `booking/`: فرم رزرو ۴ مرحله‌ای با باکس خلاصه زنده، انتخاب تاریخ و ساعت و کارت کد پیگیری (`/booking`)
    - `tracking/`: صفحه پیگیری اختصاصی و لغو آنلاین نوبت با موبایل و کد ۶ رقمی (`/track`)
    - `settings/`: زمینه تنظیمات سراسری (`SettingsContext`) و پنل یکپارچه تنظیمات (`/admin/settings` شامل تنظیمات عمومی، ساعات کاری و مرخصی، مدیریت خدمات و تغییر موبایل/رمز مدیر)
    - `auth/`: زمینه احراز هویت (`AuthContext`)، صفحه ورود مدیر (`/admin/login`) و محافظ مسیر (`ProtectedRoute`)
    - `appointments/`: پنل مدیریت محافظت‌شده صاحب‌کار، آمار روزانه و جدول نوبت‌ها با قابلیت لغو (`/admin/appointments`)
  - `frontend/src/lib/`: لایه مشترک ارسال درخواست‌های API با سقف زمانی (`api.ts`) و فرمت‌دهی اعداد و تاریخ (`formatters.ts`).
- هویت بصری یکپارچه (پالت سرمه‌ای، کرم، مرجانی و سفید) در `frontend/src/index.css` تعریف شده و فونت‌های محلی وزیرمتن از `frontend/public/fonts/` بدون وابستگی آنلاین بارگذاری می‌شوند.

### ۱.۲. بک‌اند (`backend/`)
- ساخته‌شده با زبان Python و فریمورک **FastAPI** که توسط سرور `Uvicorn` روی آدرس محلی `127.0.0.1` و پورت `5000` اجرا می‌شود.
- کدهای بک‌اند به لایه‌های مجزا تفکیک شده‌اند:
  - `backend/app.py`: نقطه ورود سرور، محدودسازی CORS به مبدأهای مجاز، Middleware ثبت درخواست‌ها، مدیریت یکپارچه خطاها، اتصال Routerها و ارائه مستندات خودکار Swagger UI در `/docs`.
  - `backend/config.py` و `backend/logging_config.py`: بارگذاری متمرکز `.env` و تنظیمات (مبدأهای مجاز CORS، کلید/اعتبار اولیه ورود و مسیر لاگ) و راه‌اندازی لاگر استاندارد پایتون (`RotatingFileHandler` در `backend/logs/app.log`).
  - `backend/security.py`: توابع هش امن رمز عبور (`PBKDF2-HMAC-SHA256`) و صدور/اعتبارسنجی توکن JWT (`HS256`).
  - `backend/routers/`: دریافت درخواست‌های HTTP و محافظت از مسیرهای مدیریتی با `require_admin` (`auth_router`، `services_router`، `booking_router`، `appointments_router`، `working_hours_router`، `settings_router`).
  - `backend/services/`: منطق کسب‌وکار مستقل از HTTP و اجرای قوانین `R1` تا `R9` (`auth_service`، `services_service`، `booking_service`، `appointments_service`، `working_hours_service`، `settings_service`).
  - `backend/schemas/`: مدل‌های Pydantic و اعتبارسنجی ساختار ورودی‌ها (`auth.py`، `services.py`، `working_hours.py`، `settings.py`، `appointments.py`).

### ۱.۳. پایگاه‌داده (`backend/database.py`، `backend/migrations/` و `backend/barbershop.db`)
- از موتور پایگاه‌داده رابطه‌ای و بدون سرور **SQLite** استفاده می‌کند.
- فایل `backend/database.py` وظیفه اتصال به `backend/barbershop.db`، ساخت جداول پایه (`services` و `appointments`)، اجرای خودکار فایل‌های شماره‌گذاری‌شده در `backend/migrations/` (`001_create_admin_users.sql` تا `006_create_settings_table.sql`) و مقداردهی اولیه مدیر، ساعات کاری، تنظیمات پیش‌فرض و کد پیگیری نوبت‌های قبلی را بر عهده دارد.
- فایل باینری دیتابیس محلی در `.gitignore` قرار دارد و در گیت ذخیره نمی‌شود.

### ۱.۴. تست‌های خودکار بک‌اند (`backend/tests/`)
- رفتار تمام مسیرهای API، احراز هویت مدیر، ساعات کاری/مرخصی و قوانین `R1` تا `R9` توسط **Pytest** و کلاینت تست FastAPI در پوشه `backend/tests/` قفل شده است.
- هر تست روی یک فایل دیتابیس موقت و ایزوله اجرا می‌شود تا داده‌های محلی `backend/barbershop.db` دست‌نخورده باقی بمانند.
- تفکیک فایل‌های تست متناظر با حوزه‌های سامانه است: `test_auth.py`، `test_services.py`، `test_booking.py`، `test_service_based_booking.py`، `test_customer_experience.py`، `test_settings.py`، `test_appointments.py`، `test_working_hours.py` و `test_robustness.py`.

---

## ۲. بخش‌ها چطور با هم حرف می‌زنند؟

1. **بارگذاری رابط کاربری:** در محیط توسعه، سرور Vite روی `http://127.0.0.1:3000` اپلیکیشن تک‌صفحه‌ای React را سرو می‌کند (و در نسخه نهایی، خروجی استاتیک `frontend/dist/` تولید می‌شود). مسیریابی بین صفحات بدون رفرش کامل مرورگر توسط `React Router` انجام می‌شود.
2. **ارسال درخواست به API:** فیچرهای فرانت‌اند از طریق `frontend/src/lib/api.ts` درخواست‌های HTTP/JSON را به `http://127.0.0.1:5000/api/...` می‌فرستند (با سقف زمانی ۸ ثانیه برای جلوگیری از انتظار بی‌پایان در صورت پاسخ ندادن سرور). میان‌افزار CORS در بک‌اند اجازه تبادل درخواست بین مبدأ فرانت‌اند و سرور پورت `5000` را صادر می‌کند.
3. **اعتبارسنجی و پردازش در بک‌اند:** Router درخواست را می‌گیرد، مدل‌های Pydantic در `schemas/` ورودی‌ها را می‌سنجند، و لایه `services/` قوانین کسب‌وکار را بررسی و پردازش می‌کند؛ در صورت خطا، پاسخ JSON با کد وضعیت مناسب برگردانده می‌شود.
4. **تعامل با پایگاه‌داده و بازگشت پاسخ:** لایه `services/` از طریق `backend/database.py` اتصال کوتاه‌مدت به SQLite برقرار می‌کند، کوئری پارامتری را اجرا و در صورت تغییر داده تراکنش را ثبت می‌کند، اتصال را می‌بندد و نتیجه JSON را برای به‌روزرسانی وضعیت کامپوننت‌های React به مرورگر برمی‌گرداند.

---

## ۳. مراجع تکمیلی
- برای قوانین کسب‌وکار و سناریوهای دقیق هر بخش به اسناد داخل `docs/features/` مراجعه کنید.
- برای مشاهده فهرست اصلاحات آینده و وضعیت مهاجرت فرانت‌اند به **React.js**، فایل [بک‌لاگ سطح ۲](../LEVEL2_BACKLOG.md) را ببینید.
