import logging
import os
import secrets
import sqlite3

from config import (
    MIGRATIONS_DIR,
    get_admin_seed_credentials,
    get_cancellation_deadline_hours,
    get_default_shop_name,
)
from security import hash_password

logger = logging.getLogger("barbershop.database")

DB_PATH = os.path.join(os.path.dirname(__file__), "barbershop.db")


def get_db_connection():
    """ایجاد اتصال به دیتابیس SQLite با قابلیت دسترسی به نام ستون‌ها"""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def run_migrations(conn: sqlite3.Connection) -> None:
    """اجرای خودکار فایل‌های migration ثبت‌نشده به ترتیب شماره"""
    cursor = conn.cursor()
    cursor.execute(
        """
        CREATE TABLE IF NOT EXISTS schema_migrations (
            filename TEXT PRIMARY KEY,
            applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
        """
    )
    cursor.execute("SELECT filename FROM schema_migrations")
    applied = {row[0] for row in cursor.fetchall()}

    if not MIGRATIONS_DIR.is_dir():
        return

    for migration_file in sorted(MIGRATIONS_DIR.glob("*.sql")):
        if migration_file.name in applied:
            continue
        sql_script = migration_file.read_text(encoding="utf-8")
        conn.executescript(sql_script)
        cursor.execute(
            "INSERT INTO schema_migrations (filename) VALUES (?)",
            (migration_file.name,),
        )
        conn.commit()
        logger.info("Migration اجرا شد: %s", migration_file.name)


def generate_unique_tracking_code(cursor: sqlite3.Cursor) -> str:
    """تولید کد پیگیری ۶ رقمی عددی و یکتا برای نوبت"""
    while True:
        code = str(secrets.randbelow(900000) + 100000)
        cursor.execute("SELECT 1 FROM appointments WHERE tracking_code = ?", (code,))
        if not cursor.fetchone():
            return code


def backfill_missing_tracking_codes(conn: sqlite3.Connection) -> None:
    """مقداردهی کد پیگیری ۶ رقمی برای نوبت‌های قدیمی فاقد کد پیگیری"""
    cursor = conn.cursor()
    cursor.execute("SELECT id FROM appointments WHERE tracking_code IS NULL OR tracking_code = ''")
    missing_rows = cursor.fetchall()
    if not missing_rows:
        return

    for row in missing_rows:
        code = generate_unique_tracking_code(cursor)
        cursor.execute(
            "UPDATE appointments SET tracking_code = ? WHERE id = ?",
            (code, row["id"]),
        )
    conn.commit()
    logger.info("کد پیگیری ۶ رقمی برای %s نوبت قبلی تولید شد.", len(missing_rows))


def seed_initial_admin(conn: sqlite3.Connection) -> None:
    """ایجاد حساب اولیه مدیر از اطلاعات فایل .env در صورتی که مدیری ثبت نشده باشد"""
    cursor = conn.cursor()
    cursor.execute("SELECT COUNT(*) FROM admin_users")
    if cursor.fetchone()[0] > 0:
        return

    phone, password = get_admin_seed_credentials()
    if not phone or not password:
        logger.warning("اطلاعات حساب اولیه مدیر در .env تنظیم نشده است؛ حساب مدیر ساخته نشد.")
        return

    cursor.execute(
        "INSERT INTO admin_users (phone, password_hash) VALUES (?, ?)",
        (phone, hash_password(password)),
    )
    conn.commit()
    logger.info("حساب اولیه مدیر از روی تنظیمات .env در دیتابیس ایجاد شد.")


def seed_default_working_hours(conn: sqlite3.Connection) -> None:
    """مقداردهی پیش‌فرض ساعات کاری: شنبه تا پنج‌شنبه ۱۰ تا ۲۰ و جمعه تعطیل"""
    cursor = conn.cursor()
    cursor.execute("SELECT COUNT(*) FROM working_hours")
    if cursor.fetchone()[0] > 0:
        return

    default_days = [
        (day, "10:00", "20:00", 1 if day == 6 else 0)
        for day in range(7)
    ]
    cursor.executemany(
        "INSERT INTO working_hours (day_of_week, start_time, end_time, is_closed) VALUES (?, ?, ?, ?)",
        default_days,
    )
    conn.commit()
    logger.info("برنامه پیش‌فرض ساعات کاری (شنبه تا پنج‌شنبه ۱۰-۲۰، جمعه تعطیل) ثبت شد.")


def seed_default_settings(conn: sqlite3.Connection) -> None:
    """مقداردهی پیش‌فرض تنظیمات عمومی (نام آرایشگاه و مهلت لغو مشتری) در صورت نبود رکورد"""
    defaults = [
        ("shop_name", get_default_shop_name()),
        ("cancellation_deadline_hours", str(get_cancellation_deadline_hours())),
    ]
    cursor = conn.cursor()
    cursor.executemany(
        "INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)",
        defaults,
    )
    conn.commit()


def init_db():
    """ساخت جداول پایه، اجرای migrationها و مقداردهی اولیه داده‌ها"""
    conn = get_db_connection()
    try:
        cursor = conn.cursor()

        # ایجاد جدول خدمات
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS services (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                price INTEGER NOT NULL,
                duration INTEGER NOT NULL
            )
            """
        )

        # ایجاد جدول نوبت‌ها
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS appointments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                phone TEXT NOT NULL,
                service_name TEXT NOT NULL,
                date TEXT NOT NULL,
                time TEXT NOT NULL,
                status TEXT DEFAULT 'active',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """
        )

        # بررسی وجود خدمات اولیه
        cursor.execute("SELECT COUNT(*) FROM services")
        if cursor.fetchone()[0] == 0:
            initial_services = [
                ("اصلاح مو", 250000, 30),
                ("اصلاح مو و ریش", 350000, 60),
                ("رنگ مو", 900000, 90),
                ("شست‌وشو و حالت‌دهی", 150000, 30),
            ]
            cursor.executemany(
                "INSERT INTO services (name, price, duration) VALUES (?, ?, ?)",
                initial_services,
            )
            conn.commit()

        # اجرای migrationهای ساختار جدید
        run_migrations(conn)
        backfill_missing_tracking_codes(conn)
        seed_initial_admin(conn)
        seed_default_working_hours(conn)
        seed_default_settings(conn)
    finally:
        conn.close()


if __name__ == "__main__":
    init_db()
    print("دیتابیس و migrationها با موفقیت راه‌اندازی شدند.")
