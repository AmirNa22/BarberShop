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

export interface ApiResult<T> {
    ok: boolean;
    status: number;
    data: T | null;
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
