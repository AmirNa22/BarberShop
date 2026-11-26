export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:5000';

/** حداکثر زمان انتظار برای پاسخ سرور؛ پس از آن درخواست به‌عنوان خطا در نظر گرفته می‌شود */
export const REQUEST_TIMEOUT_MS = 8000;

export const NETWORK_ERROR_MESSAGE =
    'خطا در اتصال به سرور بک‌اند. لطفاً اطمینان حاصل کنید که سرور (پورت ۵۰۰۰) در حال اجرا است.';

export class RequestTimeoutError extends Error {
    constructor() {
        super('Request timeout: server did not respond');
        this.name = 'TimeoutError';
    }
}

export interface FastApiValidationDetail {
    loc?: Array<string | number>;
    msg?: string;
    type?: string;
}

export interface ApiErrorBody {
    status?: string;
    message?: string;
    errors?: Record<string, string>;
    detail?: FastApiValidationDetail[] | string;
}

export interface ParsedApiError {
    message: string;
    fieldErrors: Record<string, string>;
}

export interface ApiResult<T> {
    ok: boolean;
    status: number;
    data: T | null;
}

function cleanValidationMessage(msg: string): string {
    return msg.startsWith('Value error, ') ? msg.replace('Value error, ', '') : msg;
}

/**
 * استخراج پیام خطای خوانا و نقشه خطاهای هر فیلد از پاسخ‌های 400 و 422 (سفارشی یا استاندارد Pydantic)
 */
export function extractApiErrors(
    data: ApiErrorBody | null | undefined,
    fallbackMessage = 'خطایی در پردازش درخواست رخ داده است.'
): ParsedApiError {
    const fieldErrors: Record<string, string> = {};

    if (data?.errors && typeof data.errors === 'object') {
        for (const [field, msg] of Object.entries(data.errors)) {
            if (typeof msg === 'string' && msg.trim()) {
                fieldErrors[field] = cleanValidationMessage(msg);
            }
        }
    }

    if (Array.isArray(data?.detail)) {
        for (const item of data.detail) {
            const loc = item.loc;
            const field = loc && loc.length > 0 ? String(loc[loc.length - 1]) : '';
            const rawMsg = item.msg ? cleanValidationMessage(item.msg) : '';
            if (field && rawMsg && !fieldErrors[field]) {
                fieldErrors[field] = rawMsg;
            }
        }
    }

    const firstFieldMessage = Object.values(fieldErrors)[0];
    let message = data?.message ? cleanValidationMessage(data.message) : '';
    if (!message && typeof data?.detail === 'string') {
        message = data.detail;
    }
    if (!message) {
        message = firstFieldMessage || fallbackMessage;
    }

    return { message, fieldErrors };
}

/**
 * ارسال درخواست JSON با سقف زمانی.
 * اگر سرور خاموش باشد (خطای شبکه) یا اتصال را بپذیرد ولی پاسخ ندهد (Timeout)، خطا پرتاب می‌شود
 * تا صفحه بتواند وضعیت خطا و دکمه «تلاش مجدد» را نمایش دهد.
 */
export async function requestJson<T>(
    path: string,
    init: RequestInit = {},
    timeoutMs: number = REQUEST_TIMEOUT_MS
): Promise<ApiResult<T>> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
        const response = await fetch(`${API_BASE_URL}${path}`, {
            ...init,
            signal: controller.signal,
        });

        let data: T | null = null;
        try {
            data = (await response.json()) as T;
        } catch (parseError) {
            if (controller.signal.aborted) throw parseError;
            data = null;
        }

        return { ok: response.ok, status: response.status, data };
    } catch (err) {
        if (controller.signal.aborted) throw new RequestTimeoutError();
        throw err;
    } finally {
        clearTimeout(timer);
    }
}

export function isNetworkError(err: unknown): boolean {
    if (err instanceof RequestTimeoutError) return true;
    if (!(err instanceof Error)) return false;
    const msg = err.message || '';
    return (
        err.name === 'TypeError' ||
        msg.includes('fetch') ||
        msg.includes('Failed') ||
        msg.includes('Network')
    );
}
