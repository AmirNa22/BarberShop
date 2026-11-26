const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export function toPersianDigits(value: string | number | null | undefined): string {
    if (value === null || value === undefined) return '';
    return value.toString().replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)]);
}

export function formatPrice(price: number): string {
    return Number(price).toLocaleString('fa-IR') + ' تومان';
}

export function normalizeDigits(text: string): string {
    return text
        .replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)))
        .replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)));
}

export function getTodayDateString(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}
