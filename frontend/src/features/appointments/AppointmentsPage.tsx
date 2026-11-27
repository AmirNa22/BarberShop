import { useCallback, useEffect, useRef, useState } from 'react';
import {
    NETWORK_ERROR_MESSAGE,
    isNetworkError,
    requestJson,
} from '../../lib/api';
import { getTodayDateString, toPersianDigits } from '../../lib/formatters';
import { AlertBox, Button, Card, Layout, StateMessage } from '../../ui';
import { useAuth } from '../auth/AuthContext';
import { useSettings } from '../settings/SettingsContext';
import { AppointmentsTable } from './AppointmentsTable';
import type { AppointmentItem, CancelAppointmentResponse } from './types';

type ViewState = 'loading' | 'error' | 'empty' | 'ready';

export function AppointmentsPage() {
    const { shopName } = useSettings();
    const { logout } = useAuth();
    const [selectedDate, setSelectedDate] = useState<string>(getTodayDateString());
    const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
    const [viewState, setViewState] = useState<ViewState>('loading');
    const [errorMessage, setErrorMessage] = useState<string>('⚠️ خطا در دریافت اطلاعات از سرور.');

    const [alert, setAlert] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
    const [cancellingId, setCancellingId] = useState<number | null>(null);

    const fetchRequestId = useRef(0);
    const alertTimerRef = useRef<number | null>(null);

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
        document.title = `مدیریت نوبت‌ها | ${shopName}`;
        return () => {
            if (alertTimerRef.current !== null) {
                window.clearTimeout(alertTimerRef.current);
            }
        };
    }, [shopName]);

    const fetchAppointments = useCallback(async (date: string) => {
        if (!date) return;
        const reqId = ++fetchRequestId.current;
        setViewState('loading');

        try {
            const result = await requestJson<AppointmentItem[] | { message?: string }>(
                `/api/appointments?date=${encodeURIComponent(date)}`,
                {},
                { auth: true }
            );
            if (reqId !== fetchRequestId.current) return;

            if (!result.ok || !Array.isArray(result.data)) {
                if (result.status >= 500) {
                    throw new Error('مشکل موقتی در سرور پیش آمده است. لطفاً کمی بعد دوباره تلاش کنید.');
                }
                const errMsg =
                    !Array.isArray(result.data) && result.data?.message
                        ? result.data.message
                        : `خطای سرور (${result.status})`;
                throw new Error(errMsg);
            }

            setAppointments(result.data);
            setViewState(result.data.length === 0 ? 'empty' : 'ready');
        } catch (err) {
            if (reqId !== fetchRequestId.current) return;
            let msg = err instanceof Error && err.message ? err.message : 'خطا در ارتباط با سرور';
            if (isNetworkError(err)) {
                msg =
                    'خطا در برقراری ارتباط با سرور بک‌اند. لطفاً از روشن بودن سرور (پورت ۵۰۰۰) اطمینان حاصل نمایید.';
            }
            setErrorMessage(`⚠️ ${msg}`);
            setViewState('error');
        }
    }, []);

    useEffect(() => {
        fetchAppointments(selectedDate);
    }, [selectedDate, fetchAppointments]);

    const handleCancelClick = async (apt: AppointmentItem) => {
        const confirmMessage = `آیا از لغو نوبت ساعت ${apt.time} برای مشتری «${apt.name}» اطمینان دارید؟\nاین بازه زمانی مجدداً برای رزرو مشتریان آزاد خواهد شد.`;
        if (!window.confirm(confirmMessage)) {
            return;
        }

        setCancellingId(apt.id);
        try {
            const result = await requestJson<CancelAppointmentResponse>(
                `/api/appointments/${apt.id}/cancel`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                },
                { auth: true }
            );

            if (!result.ok) {
                throw new Error(result.data?.message || 'خطا در لغو نوبت');
            }

            showAlert('✅ نوبت با موفقیت لغو شد و بازه زمانی آزاد گردید.', 'success');
            await fetchAppointments(selectedDate);
        } catch (err) {
            let msg = err instanceof Error && err.message ? err.message : 'خطا در انجام عملیات لغو';
            if (isNetworkError(err)) {
                msg = NETWORK_ERROR_MESSAGE;
            }
            showAlert(`⚠️ ${msg}`, 'error');
        } finally {
            setCancellingId(null);
        }
    };

    const activeCount = appointments.filter((a) => a.status === 'active').length;
    const cancelledCount = appointments.filter((a) => a.status === 'cancelled').length;

    return (
        <Layout
            subtitle="پنل مدیریت و مشاهده نوبت‌های روزانه (ویژه صاحب‌کار)"
            mode="inner"
            navLinks={[
                { to: '/', label: '← صفحه اصلی' },
                { to: '/admin/settings', label: '⚙️ تنظیمات' },
                { to: '/booking', label: '+ ثبت نوبت' },
            ]}
            onLogout={logout}
            footerSuffix="پنل نوبت‌های صاحب‌کار"
        >
            <AlertBox id="alert-box" type={alert?.type ?? 'success'} message={alert?.message ?? null} />

            <Card variant="filter" as="section">
                <div className="filter-input-group">
                    <label htmlFor="date-picker">📅 انتخاب تاریخ:</label>
                    <input
                        type="date"
                        id="date-picker"
                        className="date-input-control"
                        value={selectedDate}
                        onChange={(e) => {
                            if (e.target.value) setSelectedDate(e.target.value);
                        }}
                    />
                    <Button
                        id="today-btn"
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setSelectedDate(getTodayDateString())}
                    >
                        امروز
                    </Button>
                </div>

                <div id="stats-container" className="appointments-stats">
                    <div className="stat-pill">
                        مجموع نوبت‌ها: <strong id="total-count">{toPersianDigits(appointments.length)}</strong>
                    </div>
                    <div className="stat-pill">
                        فعال:{' '}
                        <strong id="active-count" style={{ color: 'var(--status-active-color)' }}>
                            {toPersianDigits(activeCount)}
                        </strong>
                    </div>
                    <div className="stat-pill">
                        لغو شده:{' '}
                        <strong id="cancelled-count" style={{ color: 'var(--status-cancelled-color)' }}>
                            {toPersianDigits(cancelledCount)}
                        </strong>
                    </div>
                </div>
            </Card>

            <section className="appointments-section">
                {viewState === 'loading' && (
                    <StateMessage
                        id="loading-state"
                        state="loading"
                        message="در حال دریافت فهرست نوبت‌ها از سرور..."
                    />
                )}

                {viewState === 'error' && (
                    <StateMessage
                        id="error-state"
                        state="error"
                        message={errorMessage}
                        retryLabel="تلاش مجدد"
                        onRetry={() => fetchAppointments(selectedDate)}
                    />
                )}

                {viewState === 'empty' && (
                    <StateMessage
                        id="empty-state"
                        state="empty"
                        emptyIcon="📭"
                        message="هیچ نوبتی برای این تاریخ ثبت نشده است."
                    />
                )}

                {viewState === 'ready' && (
                    <AppointmentsTable
                        appointments={appointments}
                        cancellingId={cancellingId}
                        onCancelClick={handleCancelClick}
                    />
                )}
            </section>
        </Layout>
    );
}
