import { normalizeDigits } from '../../lib/formatters';

export type BookingField = 'name' | 'phone' | 'service_ids' | 'date' | 'time';
export type BookingFieldErrors = Partial<Record<BookingField, string>>;

export interface BookingFormValues {
    name: string;
    phone: string;
    service_ids: number[];
    date: string;
    time: string;
}

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const IR_PHONE_REGEX = /^09\d{9}$/;

function isValidIsoDate(value: string): boolean {
    if (!ISO_DATE_REGEX.test(value)) return false;
    const [y, m, d] = value.split('-').map(Number);
    const parsed = new Date(y, m - 1, d);
    return parsed.getFullYear() === y && parsed.getMonth() === m - 1 && parsed.getDate() === d;
}

export function validateBookingField(
    field: BookingField,
    values: BookingFormValues
): string | undefined {
    switch (field) {
        case 'name': {
            const collapsed = values.name.trim().replace(/\s+/g, ' ');
            if (!collapsed) return 'وارد کردن نام و نام خانوادگی الزامی است.';
            if (collapsed.length < 2) {
                return 'نام و نام خانوادگی باید حداقل دارای ۲ کاراکتر معتبر باشد.';
            }
            if (collapsed.length > 50) {
                return 'نام و نام خانوادگی نباید بیشتر از ۵۰ کاراکتر باشد.';
            }
            return undefined;
        }
        case 'phone': {
            const normalized = normalizeDigits(values.phone.trim());
            if (!normalized) return 'وارد کردن شماره موبایل الزامی است.';
            if (!IR_PHONE_REGEX.test(normalized)) {
                return 'شماره موبایل نامعتبر است. شماره باید ۱۱ رقم بوده و با ۰۹ شروع شود (مثال: 09123456789).';
            }
            return undefined;
        }
        case 'service_ids': {
            if (!values.service_ids || values.service_ids.length === 0) {
                return 'لطفاً حداقل یک خدمت را انتخاب کنید.';
            }
            return undefined;
        }
        case 'date': {
            const trimmed = values.date.trim();
            if (!trimmed) return 'انتخاب تاریخ حضور الزامی است.';
            if (!isValidIsoDate(trimmed)) {
                return 'فرمت تاریخ صحیح نمی‌باشد (فرمت استاندارد: YYYY-MM-DD).';
            }
            return undefined;
        }
        case 'time': {
            if (!values.time.trim()) {
                return 'لطفاً یکی از ساعت‌های آزاد را از بین گزینه‌ها انتخاب فرمایید.';
            }
            return undefined;
        }
    }
}

export function validateBookingForm(values: BookingFormValues): BookingFieldErrors {
    const errors: BookingFieldErrors = {};
    const fields: BookingField[] = ['service_ids', 'date', 'time', 'name', 'phone'];
    for (const field of fields) {
        const msg = validateBookingField(field, values);
        if (msg) errors[field] = msg;
    }
    return errors;
}
