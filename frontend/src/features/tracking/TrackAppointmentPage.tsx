import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
    extractApiErrors,
    requestJson,
    toFriendlyErrorMessage,
    type ApiErrorBody,
} from '../../lib/api';
import { formatPrice, normalizeDigits, toPersianDigits } from '../../lib/formatters';
import { AlertBox, Button, Card, FieldError, Layout, StateMessage, StatusBadge } from '../../ui';
import { useSettings } from '../settings/SettingsContext';
import type { TrackAppointmentResponse, TrackedAppointment } from './types';

const IR_PHONE_REGEX = /^09\d{9}$/;
const TRACKING_CODE_REGEX = /^\d{6}$/;

type TrackViewState = 'idle' | 'loading' | 'error' | 'not-found' | 'ready';

export function TrackAppointmentPage() {
    const { shopName, cancellationDeadlineHours } = useSettings();
    const [searchParams] = useSearchParams();
    const initialPhone = searchParams.get('phone') || '';
    const initialCode = searchParams.get('code') || '';

    const [phone, setPhone] = useState(initialPhone);
    const [trackingCode, setTrackingCode] = useState(initialCode);
    const [phoneError, setPhoneError] = useState<string | undefined>();
    const [codeError, setCodeError] = useState<string | undefined>();

    const [viewState, setViewState] = useState<TrackViewState>('idle');
    const [errorMessage, setErrorMessage] = useState<string>('');
    const [cancelling, setCancelling] = useState(false);
    const [confirmingCancel, setConfirmingCancel] = useState(false);
    const [alert, setAlert] = useState<{ type: 'error' | 'success'; message: string } | null>(null);
    const [appointment, setAppointment] = useState<TrackedAppointment | null>(null);

    useEffect(() => {
        document.title = `پیگیری و لغو نوبت | ${shopName}`;
    }, [shopName]);

    const performLookup = useCallback(async (rawPhone: string, rawCode: string) => {
        const cleanPhone = normalizeDigits(rawPhone.trim());
        const cleanCode = normalizeDigits(rawCode.trim());

        let hasClientError = false;
        if (!IR_PHONE_REGEX.test(cleanPhone)) {
            setPhoneError('شماره موبایل باید ۱۱ رقم و با ۰۹ شروع شود (مثال: 09123456789).');
            hasClientError = true;
        } else {
            setPhoneError(undefined);
        }

        if (!TRACKING_CODE_REGEX.test(cleanCode)) {
            setCodeError('کد پیگیری باید دقیقاً ۶ رقم عددی باشد.');
            hasClientError = true;
        } else {
            setCodeError(undefined);
        }

        if (hasClientError) return;

        setViewState('loading');
        setAlert(null);
        setConfirmingCancel(false);

        try {
            const params = new URLSearchParams({
                phone: cleanPhone,
                tracking_code: cleanCode,
            });
            const result = await requestJson<TrackAppointmentResponse & ApiErrorBody>(
                `/api/appointments/track?${params.toString()}`
            );

            if (!result.ok || !result.data?.appointment) {
                setAppointment(null);
                const parsed = extractApiErrors(
                    result.data,
                    'دریافت اطلاعات نوبت از سرور انجام نشد. لطفاً دوباره تلاش کنید.'
                );
                if (parsed.fieldErrors.phone) setPhoneError(parsed.fieldErrors.phone);
                if (parsed.fieldErrors.tracking_code) setCodeError(parsed.fieldErrors.tracking_code);

                if (result.status === 404) {
                    setErrorMessage('نوبتی با این شماره موبایل و کد پیگیری پیدا نشد.');
                    setViewState('not-found');
                } else if (result.status === 422 && Object.keys(parsed.fieldErrors).length > 0) {
                    setViewState('idle');
                } else {
                    setErrorMessage(parsed.message);
                    setViewState('error');
                }
                return;
            }

            setAppointment(result.data.appointment);
            setViewState('ready');
        } catch (err) {
            setAppointment(null);
            setErrorMessage(toFriendlyErrorMessage(err, 'برقراری ارتباط با سرور ناموفق بود. لطفاً دوباره تلاش کنید.'));
            setViewState('error');
        }
    }, []);

    useEffect(() => {
        if (initialPhone && initialCode) {
            performLookup(initialPhone, initialCode);
        }
    }, [initialPhone, initialCode, performLookup]);

    const handleSearch = (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        performLookup(phone, trackingCode);
    };

    const handleCustomerCancel = async () => {
        if (!appointment) return;
        setCancelling(true);
        setAlert(null);

        try {
            const result = await requestJson<TrackAppointmentResponse & ApiErrorBody>(
                '/api/appointments/track/cancel',
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        phone: appointment.phone,
                        tracking_code: appointment.tracking_code,
                    }),
                }
            );

            if (!result.ok || !result.data?.appointment) {
                const parsed = extractApiErrors(result.data, 'امکان لغو این نوبت وجود ندارد.');
                setAlert({ type: 'error', message: `⚠️ ${parsed.message}` });
                await performLookup(appointment.phone, appointment.tracking_code);
                return;
            }

            setAppointment(result.data.appointment);
            setConfirmingCancel(false);
            setAlert({
                type: 'success',
                message: `✅ ${result.data.message || 'نوبت شما با موفقیت لغو شد.'}`,
            });
        } catch (err) {
            setAlert({
                type: 'error',
                message: `⚠️ ${toFriendlyErrorMessage(err, 'در لغو نوبت مشکلی پیش آمد. لطفاً دوباره تلاش کنید.')}`,
            });
        } finally {
            setCancelling(false);
        }
    };

    return (
        <Layout
            subtitle="پیگیری و لغو آنلاین نوبت"
            mode="inner"
            navLinks={[
                { to: '/', label: '← صفحه اصلی' },
                { to: '/booking', label: '📅 رزرو نوبت جدید' },
                { to: '/admin/appointments', label: '📋 پنل مدیریت' },
            ]}
        >
            <Card variant="form" as="section" id="track-section">
                <div className="section-header">
                    <h2>پیگیری نوبت با کد ۶ رقمی</h2>
                    <p>
                        شماره موبایل و کد پیگیری ۶ رقمی خود را وارد کنید (امکان لغو آنلاین تا{' '}
                        {toPersianDigits(cancellationDeadlineHours)} ساعت پیش از نوبت).
                    </p>
                </div>

                <AlertBox id="track-alert" type={alert?.type ?? 'error'} message={alert?.message ?? null} />

                <form id="track-form" noValidate onSubmit={handleSearch}>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="form-group">
                            <label htmlFor="track-phone">شماره موبایل:</label>
                            <input
                                type="tel"
                                id="track-phone"
                                maxLength={11}
                                dir="ltr"
                                placeholder="09123456789"
                                className={phoneError ? 'input-error' : undefined}
                                value={phone}
                                onChange={(e) => {
                                    setPhone(e.target.value);
                                    if (phoneError) setPhoneError(undefined);
                                }}
                            />
                            <FieldError id="track-phone-error" message={phoneError} />
                        </div>

                        <div className="form-group">
                            <label htmlFor="track-code">کد پیگیری ۶ رقمی:</label>
                            <input
                                type="text"
                                id="track-code"
                                maxLength={6}
                                dir="ltr"
                                placeholder="مثال: 482910"
                                className={codeError ? 'input-error' : undefined}
                                value={trackingCode}
                                onChange={(e) => {
                                    setTrackingCode(e.target.value);
                                    if (codeError) setCodeError(undefined);
                                }}
                            />
                            <FieldError id="track-code-error" message={codeError} />
                        </div>
                    </div>

                    <Button type="submit" block loading={viewState === 'loading'}>
                        {viewState === 'loading' ? 'در حال جست‌وجو...' : '🔍 جست‌وجوی نوبت'}
                    </Button>
                </form>

                <div className="mt-6">
                    {viewState === 'idle' && (
                        <StateMessage
                            id="track-empty-idle"
                            state="empty"
                            emptyIcon="🔍"
                            message="برای مشاهده جزئیات نوبت، شماره موبایل و کد پیگیری ۶ رقمی خود را وارد و جست‌وجو کنید."
                        />
                    )}

                    {viewState === 'loading' && (
                        <StateMessage
                            id="track-loading"
                            state="loading"
                            skeletonVariant="form"
                            message="در حال جست‌وجوی اطلاعات نوبت شما..."
                        />
                    )}

                    {viewState === 'not-found' && (
                        <StateMessage
                            id="track-not-found"
                            state="empty"
                            emptyIcon="🔎"
                            message={errorMessage || 'نوبتی با این شماره موبایل و کد پیگیری یافت نشد.'}
                        />
                    )}

                    {viewState === 'error' && (
                        <StateMessage
                            id="track-error"
                            state="error"
                            message={errorMessage}
                            onRetry={() => performLookup(phone, trackingCode)}
                        />
                    )}

                    {viewState === 'ready' && appointment && (
                        <div id="tracked-appointment-card">
                            <div className="summary-box">
                                <div className="summary-item">
                                    <span className="summary-label">وضعیت نوبت:</span>
                                    <StatusBadge status={appointment.status} />
                                </div>
                                <div className="summary-item">
                                    <span className="summary-label">کد پیگیری:</span>
                                    <span className="summary-value badge" dir="ltr">
                                        {appointment.tracking_code}
                                    </span>
                                </div>
                                <div className="summary-item">
                                    <span className="summary-label">نام مشتری:</span>
                                    <span className="summary-value" title={appointment.name}>
                                        {appointment.name}
                                    </span>
                                </div>
                                <div className="summary-item">
                                    <span className="summary-label">شماره موبایل:</span>
                                    <span className="summary-value" dir="ltr">
                                        {appointment.phone}
                                    </span>
                                </div>
                                <div className="summary-item">
                                    <span className="summary-label">خدمات:</span>
                                    <span className="summary-value" title={appointment.service_name}>
                                        {appointment.service_name}
                                    </span>
                                </div>
                                <div className="summary-item">
                                    <span className="summary-label">مدت کل:</span>
                                    <span className="summary-value">{toPersianDigits(appointment.duration)} دقیقه</span>
                                </div>
                                {appointment.total_price > 0 && (
                                    <div className="summary-item">
                                        <span className="summary-label">هزینه کل:</span>
                                        <span className="summary-value">{formatPrice(appointment.total_price)}</span>
                                    </div>
                                )}
                                <div className="summary-item">
                                    <span className="summary-label">تاریخ و ساعت حضور:</span>
                                    <span className="summary-value highlight">
                                        {appointment.date} | از {toPersianDigits(appointment.time)} تا{' '}
                                        {toPersianDigits(appointment.end_time)}
                                    </span>
                                </div>
                                <div className="summary-item">
                                    <span className="summary-label">
                                        مهلت لغو آنلاین (تا {toPersianDigits(appointment.cancellation_deadline_hours)} ساعت قبل):
                                    </span>
                                    <span className="summary-value text-sm" dir="ltr">
                                        {appointment.cancellation_deadline}
                                    </span>
                                </div>
                            </div>

                            <div className="space-y-3">
                                {appointment.can_cancel ? (
                                    !confirmingCancel ? (
                                        <Button
                                            type="button"
                                            id="customer-cancel-btn"
                                            block
                                            onClick={() => setConfirmingCancel(true)}
                                        >
                                            ✕ لغو این نوبت
                                        </Button>
                                    ) : (
                                        <div className="p-4 rounded-xl border border-[#fecaca] bg-[#fff5f5] space-y-3">
                                            <p className="text-sm font-semibold text-[#991b1b]">
                                                آیا از لغو نوبت ساعت {toPersianDigits(appointment.time)} تاریخ{' '}
                                                {appointment.date} اطمینان دارید؟
                                            </p>
                                            <div className="flex flex-wrap gap-3">
                                                <Button
                                                    type="button"
                                                    id="confirm-customer-cancel-btn"
                                                    loading={cancelling}
                                                    onClick={handleCustomerCancel}
                                                >
                                                    {cancelling ? 'در حال لغو...' : 'بله، نوبت را لغو کن'}
                                                </Button>
                                                <Button
                                                    type="button"
                                                    variant="secondary"
                                                    disabled={cancelling}
                                                    onClick={() => setConfirmingCancel(false)}
                                                >
                                                    انصراف
                                                </Button>
                                            </div>
                                        </div>
                                    )
                                ) : (
                                    <div className="space-y-2">
                                        <button
                                            type="button"
                                            id="customer-cancel-disabled-btn"
                                            disabled
                                            className="btn btn-block bg-[#e2e8f0] text-[#64748b] cursor-not-allowed opacity-80"
                                        >
                                            ✕ امکان لغو آنلاین وجود ندارد
                                        </button>
                                        {appointment.cancel_disabled_reason && (
                                            <div
                                                id="cancel-disabled-reason"
                                                className="p-3 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-sm text-[#991b1b]"
                                            >
                                                ⛔ {appointment.cancel_disabled_reason}
                                            </div>
                                        )}
                                    </div>
                                )}

                                {appointment.status === 'cancelled' && (
                                    <div className="text-center pt-2">
                                        <Link to="/booking" className="btn btn-secondary">
                                            رزرو نوبت جدید ←
                                        </Link>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </Card>
        </Layout>
    );
}
