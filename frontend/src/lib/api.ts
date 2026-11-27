export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:5000';

/** حداکثر زمان انتظار برای پاسخ سرور؛ پس از آن درخواست به‌عنوان خطا در نظر گرفته می‌شود */
export const REQUEST_TIMEOUT_MS = 8000;

export const ADMIN_TOKEN_STORAGE_KEY = 'barbershop_admin_token';

export const NETWORK_ERROR_MESSAGE =
    'خطا در اتصال به سرور بک‌اند. لطفاً اطمینان حاصل کنید که سرور (پورت ۵۰۰۰) در حال اجرا است.';

let onUnauthorizedCallback: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null): void {
    onUnauthorizedCallback = handler;
}

export function getAdminToken(): string | null {
    try {
        return window.localStorage.getItem(ADMIN_TOKEN_STORAGE_KEY);
    } catch {
        return null;
    }
}

export function setAdminToken(token: string): void {
    try {
        window.localStorage.setItem(ADMIN_TOKEN_STORAGE_KEY, token);
    } catch {
        /* ذخیره نشدن در مرورگر با حالت محدود */
    }
}

export function clearAdminToken(): void {
    try {
        window.localStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
    } catch {
        /* نادیده گرفته شود */
    }
}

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

export interface RequestOptions {
    timeoutMs?: number;
    auth?: boolean;
}

function cleanValidationMessage(msg: string): string {
    return msg.startsWith('Value error, ') ? msg.replace('Value error, ', '') : msg;
}

function hasPersianText(text: string): boolean {
    return /[\u0600-\u06FF]/.test(text);
}

/**
 * استخراج پیام خطای خوانا و نقشه خطاهای هر فیلد از پاسخ‌های 400، 401 و 422
 */
export function extractApiErrors(
    data: ApiErrorBody | null | undefined,
    fallbackMessage = 'خطایی در پردازش درخواست رخ داده است.'
): ParsedApiError {
    const fieldErrors: Record<string, string> = {};

    if (data?.errors && typeof data.errors === 'object') {
        for (const [field, msg] of Object.entries(data.errors)) {
            if (typeof msg === 'string' && msg.trim()) {
                const cleaned = cleanValidationMessage(msg);
                fieldErrors[field] = hasPersianText(cleaned) ? cleaned : 'مقدار واردشده معتبر نیست.';
            }
        }
    }

    if (Array.isArray(data?.detail)) {
        for (const item of data.detail) {
            const loc = item.loc;
            const field = loc && loc.length > 0 ? String(loc[loc.length - 1]) : '';
            const rawMsg = item.msg ? cleanValidationMessage(item.msg) : '';
            if (field && rawMsg && !fieldErrors[field]) {
                fieldErrors[field] = hasPersianText(rawMsg) ? rawMsg : 'مقدار واردشده معتبر نیست.';
            }
        }
    }

    const firstFieldMessage = Object.values(fieldErrors)[0];
    let message = data?.message ? cleanValidationMessage(data.message) : '';
    if (!message && typeof data?.detail === 'string') {
        message = data.detail;
    }
    if (!message || !hasPersianText(message)) {
        message = firstFieldMessage || fallbackMessage;
    }

    return { message, fieldErrors };
}

/**
 * ارسال درخواست JSON با سقف زمانی و پشتیبانی از ارسال خودکار توکن مدیر
 */
export async function requestJson<T>(
    path: string,
    init: RequestInit = {},
    optionsOrTimeout: number | RequestOptions = {}
): Promise<ApiResult<T>> {
    const options: RequestOptions =
        typeof optionsOrTimeout === 'number'
            ? { timeoutMs: optionsOrTimeout }
            : optionsOrTimeout;
    const timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;

    const headers = new Headers(init.headers);
    if (options.auth) {
        const token = getAdminToken();
        if (token) {
            headers.set('Authorization', `Bearer ${token}`);
        }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
        const response = await fetch(`${API_BASE_URL}${path}`, {
            ...init,
            headers,
            signal: controller.signal,
        });

        let data: T | null = null;
        try {
            data = (await response.json()) as T;
        } catch (parseError) {
            if (controller.signal.aborted) throw parseError;
            data = null;
        }

        if (response.status === 401 && options.auth) {
            clearAdminToken();
            onUnauthorizedCallback?.();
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

/** تبدیل هر خطا (شبکه، تایم‌اوت، پیام انگلیسی خام) به پیام فارسی قابل فهم */
export function toFriendlyErrorMessage(
    err: unknown,
    fallbackMessage = 'مشکلی در دریافت اطلاعات پیش آمد. لطفاً دوباره تلاش کنید.'
): string {
    if (isNetworkError(err)) {
        return NETWORK_ERROR_MESSAGE;
    }
    if (err instanceof Error && err.message && hasPersianText(err.message)) {
        return err.message;
    }
    return fallbackMessage;
}
