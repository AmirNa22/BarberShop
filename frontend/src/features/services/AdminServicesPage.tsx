import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
    NETWORK_ERROR_MESSAGE,
    extractApiErrors,
    isNetworkError,
    requestJson,
    type ApiErrorBody,
} from '../../lib/api';
import { formatPrice, normalizeDigits, toPersianDigits } from '../../lib/formatters';
import { AlertBox, Button, Card, FieldError, Layout, StateMessage } from '../../ui';
import { useAuth } from '../auth/AuthContext';
import type { ServiceItem, ServiceMutationResponse } from './types';

type ViewState = 'loading' | 'error' | 'empty' | 'ready';
type ServiceField = 'name' | 'price' | 'duration';
type ServiceFieldErrors = Partial<Record<ServiceField, string>>;

export function AdminServicesPage() {
    const { logout } = useAuth();

    const [services, setServices] = useState<ServiceItem[]>([]);
    const [viewState, setViewState] = useState<ViewState>('loading');
    const [loadErrorMsg, setLoadErrorMsg] = useState('⚠️ خطا در دریافت لیست خدمات از سرور.');

    const [editingId, setEditingId] = useState<number | null>(null);
    const [name, setName] = useState('');
    const [price, setPrice] = useState('');
    const [duration, setDuration] = useState('');

    const [fieldErrors, setFieldErrors] = useState<ServiceFieldErrors>({});
    const [alert, setAlert] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [busyId, setBusyId] = useState<number | null>(null);

    const alertTimerRef = useRef<number | null>(null);
    const nameInputRef = useRef<HTMLInputElement>(null);

    const showAlert = useCallback((message: string, type: 'success' | 'error' = 'success') => {
        if (alertTimerRef.current !== null) {
            window.clearTimeout(alertTimerRef.current);
        }
        setAlert({ type, message });
        alertTimerRef.current = window.setTimeout(() => {
            setAlert(null);
            alertTimerRef.current = null;
        }, 5000);
    }, []);

    useEffect(() => {
        document.title = 'مدیریت خدمات | Amir Style Studio';
        return () => {
            if (alertTimerRef.current !== null) {
                window.clearTimeout(alertTimerRef.current);
            }
        };
    }, []);

    const fetchServices = useCallback(async () => {
        setViewState('loading');
        try {
            const result = await requestJson<ServiceItem[] | ApiErrorBody>(
                '/api/admin/services',
                {},
                { auth: true }
            );
            if (!result.ok || !Array.isArray(result.data)) {
                if (result.status >= 500) {
                    throw new Error('مشکل موقتی در سرور پیش آمده است. لطفاً کمی بعد دوباره تلاش کنید.');
                }
                const parsed = extractApiErrors(
                    !Array.isArray(result.data) ? result.data : null,
                    'خطا در دریافت لیست خدمات'
                );
                throw new Error(parsed.message);
            }
            setServices(result.data);
            setViewState(result.data.length === 0 ? 'empty' : 'ready');
        } catch (err) {
            const msg = isNetworkError(err)
                ? NETWORK_ERROR_MESSAGE
                : err instanceof Error
                  ? err.message
                  : 'خطا در دریافت خدمات';
            setLoadErrorMsg(`⚠️ ${msg}`);
            setViewState('error');
        }
    }, []);

    useEffect(() => {
        fetchServices();
    }, [fetchServices]);

    const validateField = (
        field: ServiceField,
        rawName: string,
        rawPrice: string,
        rawDuration: string
    ): string | undefined => {
        if (field === 'name') {
            const collapsed = rawName.trim().replace(/\s+/g, ' ');
            if (!collapsed) return 'وارد کردن نام خدمت الزامی است.';
            if (collapsed.length < 2) return 'نام خدمت باید حداقل دارای ۲ کاراکتر معتبر باشد.';
            if (collapsed.length > 80) return 'نام خدمت نباید بیشتر از ۸۰ کاراکتر باشد.';
            return undefined;
        }
        if (field === 'price') {
            const normalized = normalizeDigits(rawPrice.trim());
            if (!normalized || !/^\d+$/.test(normalized)) {
                return 'قیمت خدمت باید یک عدد صحیح مثبت باشد.';
            }
            if (Number(normalized) <= 0) {
                return 'قیمت خدمت باید بزرگ‌تر از صفر تومان باشد.';
            }
            return undefined;
        }
        const normalizedDur = normalizeDigits(rawDuration.trim());
        if (!normalizedDur || !/^\d+$/.test(normalizedDur)) {
            return 'مدت‌زمان خدمت باید یک عدد صحیح به دقیقه باشد.';
        }
        const mins = Number(normalizedDur);
        if (mins < 5 || mins > 480) {
            return 'مدت‌زمان خدمت باید بین ۵ تا ۴۸۰ دقیقه باشد.';
        }
        return undefined;
    };

    const resetForm = () => {
        setEditingId(null);
        setName('');
        setPrice('');
        setDuration('');
        setFieldErrors({});
    };

    const handleStartEdit = (svc: ServiceItem) => {
        setEditingId(svc.id);
        setName(svc.name);
        setPrice(String(svc.price));
        setDuration(String(svc.duration));
        setFieldErrors({});
        setAlert(null);
        nameInputRef.current?.focus();
    };

    const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setAlert(null);

        const errors: ServiceFieldErrors = {};
        const nameErr = validateField('name', name, price, duration);
        const priceErr = validateField('price', name, price, duration);
        const durErr = validateField('duration', name, price, duration);
        if (nameErr) errors.name = nameErr;
        if (priceErr) errors.price = priceErr;
        if (durErr) errors.duration = durErr;

        if (Object.keys(errors).length > 0) {
            setFieldErrors(errors);
            return;
        }

        const payload = {
            name: name.trim().replace(/\s+/g, ' '),
            price: Number(normalizeDigits(price.trim())),
            duration: Number(normalizeDigits(duration.trim())),
        };

        setFieldErrors({});
        setSubmitting(true);
        try {
            const isEdit = editingId !== null;
            const path = isEdit ? `/api/admin/services/${editingId}` : '/api/admin/services';
            const result = await requestJson<ServiceMutationResponse & ApiErrorBody>(
                path,
                {
                    method: isEdit ? 'PUT' : 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                },
                { auth: true }
            );

            if (!result.ok) {
                const parsed = extractApiErrors(result.data, 'خطا در ذخیره اطلاعات خدمت');
                const nextErrors: ServiceFieldErrors = {};
                if (parsed.fieldErrors.name) nextErrors.name = parsed.fieldErrors.name;
                if (parsed.fieldErrors.price) nextErrors.price = parsed.fieldErrors.price;
                if (parsed.fieldErrors.duration) nextErrors.duration = parsed.fieldErrors.duration;
                if (Object.keys(nextErrors).length > 0) setFieldErrors(nextErrors);
                if (result.status !== 422 || Object.keys(nextErrors).length === 0) {
                    showAlert(`⚠️ ${parsed.message}`, 'error');
                }
                return;
            }

            showAlert(
                result.data?.message || (isEdit ? 'خدمت با موفقیت ویرایش شد.' : 'خدمت جدید اضافه شد.'),
                'success'
            );
            resetForm();
            await fetchServices();
        } catch (err) {
            showAlert(
                `⚠️ ${isNetworkError(err) ? NETWORK_ERROR_MESSAGE : 'خطای غیرمنتظره رخ داد.'}`,
                'error'
            );
        } finally {
            setSubmitting(false);
        }
    };

    const handleToggleStatus = async (svc: ServiceItem) => {
        const nextState = !svc.is_active;
        setBusyId(svc.id);
        try {
            const result = await requestJson<ServiceMutationResponse & ApiErrorBody>(
                `/api/admin/services/${svc.id}/status`,
                {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ is_active: nextState }),
                },
                { auth: true }
            );
            if (!result.ok) {
                const parsed = extractApiErrors(result.data, 'خطا در تغییر وضعیت خدمت');
                throw new Error(parsed.message);
            }
            showAlert(result.data?.message || 'وضعیت خدمت به‌روزرسانی شد.', 'success');
            await fetchServices();
        } catch (err) {
            const msg = isNetworkError(err)
                ? NETWORK_ERROR_MESSAGE
                : err instanceof Error
                  ? err.message
                  : 'خطا در تغییر وضعیت';
            showAlert(`⚠️ ${msg}`, 'error');
        } finally {
            setBusyId(null);
        }
    };

    const handleDelete = async (svc: ServiceItem) => {
        if (!window.confirm(`آیا از حذف خدمت «${svc.name}» اطمینان دارید؟`)) {
            return;
        }
        setBusyId(svc.id);
        try {
            const result = await requestJson<ServiceMutationResponse & ApiErrorBody>(
                `/api/admin/services/${svc.id}`,
                { method: 'DELETE' },
                { auth: true }
            );
            if (!result.ok) {
                const parsed = extractApiErrors(result.data, 'امکان حذف این خدمت وجود ندارد.');
                throw new Error(parsed.message);
            }
            if (editingId === svc.id) resetForm();
            showAlert(result.data?.message || 'خدمت با موفقیت حذف شد.', 'success');
            await fetchServices();
        } catch (err) {
            const msg = isNetworkError(err)
                ? NETWORK_ERROR_MESSAGE
                : err instanceof Error
                  ? err.message
                  : 'خطا در حذف خدمت';
            showAlert(`⚠️ ${msg}`, 'error');
        } finally {
            setBusyId(null);
        }
    };

    return (
        <Layout
            subtitle="مدیریت خدمات، تعرفه‌ها و مدت‌زمان (ویژه صاحب‌کار)"
            mode="inner"
            navLinks={[
                { to: '/', label: '← صفحه اصلی' },
                { to: '/admin/appointments', label: '📋 مدیریت نوبت‌ها' },
                { to: '/admin/working-hours', label: '⏰ ساعت کاری' },
                { to: '/booking', label: '+ ثبت نوبت' },
            ]}
            onLogout={logout}
            footerText="© ۱۴۰۳ Amir Style Studio - پنل مدیریت خدمات"
        >
            <AlertBox id="services-admin-alert" type={alert?.type ?? 'success'} message={alert?.message ?? null} />

            <Card variant="form" as="section" id="service-form-section">
                <div className="section-header" style={{ marginBottom: '20px' }}>
                    <h2>{editingId !== null ? 'ویرایش خدمت' : 'افزودن خدمت جدید'}</h2>
                    <p>نام، قیمت به تومان و مدت‌زمان انجام خدمت (۵ تا ۴۸۰ دقیقه) را وارد کنید.</p>
                </div>

                <form id="admin-service-form" noValidate onSubmit={handleSubmit}>
                    <div
                        style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                            gap: '16px',
                        }}
                    >
                        <div className="form-group" style={{ marginBottom: 0 }}>
                            <label htmlFor="service-name">نام خدمت:</label>
                            <input
                                ref={nameInputRef}
                                type="text"
                                id="service-name"
                                maxLength={80}
                                placeholder="مثال: اصلاح مو"
                                className={fieldErrors.name ? 'input-error' : undefined}
                                value={name}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    setName(val);
                                    if (fieldErrors.name) {
                                        setFieldErrors((p) => ({
                                            ...p,
                                            name: validateField('name', val, price, duration),
                                        }));
                                    }
                                }}
                            />
                            <FieldError id="service-name-error" message={fieldErrors.name} />
                        </div>

                        <div className="form-group" style={{ marginBottom: 0 }}>
                            <label htmlFor="service-price">قیمت (تومان):</label>
                            <input
                                type="text"
                                id="service-price"
                                inputMode="numeric"
                                dir="ltr"
                                placeholder="مثال: 250000"
                                className={fieldErrors.price ? 'input-error' : undefined}
                                value={price}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    setPrice(val);
                                    if (fieldErrors.price) {
                                        setFieldErrors((p) => ({
                                            ...p,
                                            price: validateField('price', name, val, duration),
                                        }));
                                    }
                                }}
                            />
                            <FieldError id="service-price-error" message={fieldErrors.price} />
                        </div>

                        <div className="form-group" style={{ marginBottom: 0 }}>
                            <label htmlFor="service-duration">مدت‌زمان (دقیقه):</label>
                            <input
                                type="text"
                                id="service-duration"
                                inputMode="numeric"
                                dir="ltr"
                                placeholder="مثال: 20"
                                className={fieldErrors.duration ? 'input-error' : undefined}
                                value={duration}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    setDuration(val);
                                    if (fieldErrors.duration) {
                                        setFieldErrors((p) => ({
                                            ...p,
                                            duration: validateField('duration', name, price, val),
                                        }));
                                    }
                                }}
                            />
                            <FieldError id="service-duration-error" message={fieldErrors.duration} />
                        </div>
                    </div>

                    <div style={{ display: 'flex', gap: '10px', marginTop: '20px', flexWrap: 'wrap' }}>
                        <Button type="submit" loading={submitting}>
                            <span>{editingId !== null ? 'ذخیره تغییرات' : '+ افزودن خدمت'}</span>
                        </Button>
                        {editingId !== null && (
                            <Button type="button" variant="secondary" onClick={resetForm}>
                                انصراف از ویرایش
                            </Button>
                        )}
                    </div>
                </form>
            </Card>

            <section className="appointments-section">
                {viewState === 'loading' && (
                    <StateMessage state="loading" message="در حال دریافت فهرست خدمات..." />
                )}

                {viewState === 'error' && (
                    <StateMessage
                        state="error"
                        message={loadErrorMsg}
                        retryLabel="تلاش مجدد"
                        onRetry={fetchServices}
                    />
                )}

                {viewState === 'empty' && (
                    <StateMessage
                        state="empty"
                        emptyIcon="✂️"
                        message="هیچ خدمتی ثبت نشده است. از فرم بالا اولین خدمت را اضافه کنید."
                    />
                )}

                {viewState === 'ready' && (
                    <div className="table-responsive">
                        <table className="appointments-table">
                            <thead>
                                <tr>
                                    <th>نام خدمت</th>
                                    <th>قیمت</th>
                                    <th>مدت‌زمان</th>
                                    <th>وضعیت</th>
                                    <th>عملیات</th>
                                </tr>
                            </thead>
                            <tbody>
                                {services.map((svc) => {
                                    const isBusy = busyId === svc.id;
                                    return (
                                        <tr key={svc.id} style={{ opacity: svc.is_active ? 1 : 0.72 }}>
                                            <td>
                                                <strong>{svc.name}</strong>
                                            </td>
                                            <td>{formatPrice(svc.price)}</td>
                                            <td>{toPersianDigits(svc.duration)} دقیقه</td>
                                            <td>
                                                <span
                                                    className={`badge-status ${
                                                        svc.is_active ? 'badge-active' : 'badge-cancelled'
                                                    }`}
                                                >
                                                    {svc.is_active ? 'فعال' : 'غیرفعال'}
                                                </span>
                                            </td>
                                            <td>
                                                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                                    <Button
                                                        type="button"
                                                        variant="secondary"
                                                        size="sm"
                                                        disabled={isBusy}
                                                        onClick={() => handleStartEdit(svc)}
                                                    >
                                                        ویرایش
                                                    </Button>
                                                    <Button
                                                        type="button"
                                                        variant="secondary"
                                                        size="sm"
                                                        disabled={isBusy}
                                                        onClick={() => handleToggleStatus(svc)}
                                                    >
                                                        {svc.is_active ? 'غیرفعال کردن' : 'فعال‌سازی'}
                                                    </Button>
                                                    <button
                                                        type="button"
                                                        className="btn-cancel"
                                                        disabled={isBusy}
                                                        onClick={() => handleDelete(svc)}
                                                    >
                                                        حذف
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </Layout>
    );
}
