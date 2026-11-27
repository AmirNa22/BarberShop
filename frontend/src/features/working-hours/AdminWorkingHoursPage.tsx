import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
    NETWORK_ERROR_MESSAGE,
    extractApiErrors,
    isNetworkError,
    requestJson,
    type ApiErrorBody,
} from '../../lib/api';
import { getTodayDateString, toPersianDigits } from '../../lib/formatters';
import { AlertBox, Button, Card, FieldError, Layout, StateMessage } from '../../ui';
import { useAuth } from '../auth/AuthContext';
import type {
    AffectedAppointment,
    TimeOffCreateResponse,
    TimeOffItem,
    WorkingDay,
    WorkingHoursSaveResponse,
} from './types';

type LoadState = 'loading' | 'error' | 'ready';

export function AdminWorkingHoursPage() {
    const { logout } = useAuth();

    const [days, setDays] = useState<WorkingDay[]>([]);
    const [timeOffList, setTimeOffList] = useState<TimeOffItem[]>([]);
    const [loadState, setLoadState] = useState<LoadState>('loading');
    const [loadError, setLoadError] = useState('⚠️ خطا در دریافت اطلاعات ساعات کاری از سرور.');

    const [savingDays, setSavingDays] = useState(false);

    const [leaveMode, setLeaveMode] = useState<'full_day' | 'hourly'>('full_day');
    const [date, setDate] = useState<string>(getTodayDateString());
    const [startTime, setStartTime] = useState('14:00');
    const [endTime, setEndTime] = useState('16:00');
    const [reason, setReason] = useState('');
    const [formErrors, setFormErrors] = useState<Record<string, string>>({});
    const [savingTimeOff, setSavingTimeOff] = useState(false);
    const [deletingId, setDeletingId] = useState<number | null>(null);

    const [alert, setAlert] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
    const [conflictWarning, setConflictWarning] = useState<{
        message: string;
        appointments: AffectedAppointment[];
    } | null>(null);

    const alertTimerRef = useRef<number | null>(null);

    const showAlert = useCallback((message: string, type: 'success' | 'error' = 'success') => {
        if (alertTimerRef.current !== null) {
            window.clearTimeout(alertTimerRef.current);
        }
        setAlert({ type, message });
        alertTimerRef.current = window.setTimeout(() => {
            setAlert(null);
            alertTimerRef.current = null;
        }, 6000);
    }, []);

    useEffect(() => {
        document.title = 'ساعت کاری و مرخصی | Amir Style Studio';
        return () => {
            if (alertTimerRef.current !== null) {
                window.clearTimeout(alertTimerRef.current);
            }
        };
    }, []);

    const fetchAll = useCallback(async () => {
        setLoadState('loading');
        try {
            const [whRes, toRes] = await Promise.all([
                requestJson<WorkingDay[] | ApiErrorBody>('/api/admin/working-hours', {}, { auth: true }),
                requestJson<TimeOffItem[] | ApiErrorBody>('/api/admin/time-off', {}, { auth: true }),
            ]);

            if (!whRes.ok || !Array.isArray(whRes.data)) {
                throw new Error('خطا در دریافت ساعات کاری هفته');
            }
            if (!toRes.ok || !Array.isArray(toRes.data)) {
                throw new Error('خطا در دریافت لیست تعطیلات و مرخصی‌ها');
            }

            setDays(whRes.data);
            setTimeOffList(toRes.data);
            setLoadState('ready');
        } catch (err) {
            setLoadError(
                `⚠️ ${isNetworkError(err) ? NETWORK_ERROR_MESSAGE : err instanceof Error ? err.message : 'خطا در بارگذاری'}`
            );
            setLoadState('error');
        }
    }, []);

    useEffect(() => {
        fetchAll();
    }, [fetchAll]);

    const handleDayChange = (dayIndex: number, patch: Partial<WorkingDay>) => {
        setDays((prev) =>
            prev.map((d) => (d.day_of_week === dayIndex ? { ...d, ...patch } : d))
        );
    };

    const handleSaveWorkingHours = async (e: FormEvent) => {
        e.preventDefault();
        setAlert(null);
        setConflictWarning(null);

        for (const day of days) {
            if (!day.is_closed && day.start_time >= day.end_time) {
                showAlert(
                    `⚠️ در روز ${day.day_name} ساعت شروع باید قبل از ساعت پایان باشد.`,
                    'error'
                );
                return;
            }
        }

        setSavingDays(true);
        try {
            const result = await requestJson<WorkingHoursSaveResponse & ApiErrorBody>(
                '/api/admin/working-hours',
                {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        days: days.map((d) => ({
                            day_of_week: d.day_of_week,
                            start_time: d.start_time,
                            end_time: d.end_time,
                            is_closed: d.is_closed,
                        })),
                    }),
                },
                { auth: true }
            );

            if (!result.ok || !result.data) {
                const parsed = extractApiErrors(result.data, 'خطا در ذخیره ساعات کاری');
                throw new Error(parsed.message);
            }

            setDays(result.data.days);
            showAlert(result.data.message || 'برنامه ساعات کاری ذخیره شد.', 'success');
            if (result.data.warning) {
                setConflictWarning({
                    message: result.data.warning,
                    appointments: result.data.affected_appointments || [],
                });
            }
        } catch (err) {
            showAlert(
                `⚠️ ${isNetworkError(err) ? NETWORK_ERROR_MESSAGE : err instanceof Error ? err.message : 'خطا در ذخیره'}`,
                'error'
            );
        } finally {
            setSavingDays(false);
        }
    };

    const handleCreateTimeOff = async (e: FormEvent) => {
        e.preventDefault();
        setAlert(null);
        setConflictWarning(null);

        const errs: Record<string, string> = {};
        if (!date.trim()) errs.date = 'انتخاب تاریخ الزامی است.';
        if (leaveMode === 'hourly') {
            if (!startTime) errs.start_time = 'ساعت شروع را وارد کنید.';
            if (!endTime) errs.end_time = 'ساعت پایان را وارد کنید.';
            if (startTime && endTime && startTime >= endTime) {
                errs.end_time = 'ساعت پایان باید بعد از ساعت شروع باشد.';
            }
        }
        if (Object.keys(errs).length > 0) {
            setFormErrors(errs);
            return;
        }

        setFormErrors({});
        setSavingTimeOff(true);
        try {
            const payload = {
                date: date.trim(),
                is_full_day: leaveMode === 'full_day',
                start_time: leaveMode === 'hourly' ? startTime : null,
                end_time: leaveMode === 'hourly' ? endTime : null,
                reason: reason.trim() || null,
            };

            const result = await requestJson<TimeOffCreateResponse & ApiErrorBody>(
                '/api/admin/time-off',
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                },
                { auth: true }
            );

            if (!result.ok || !result.data) {
                const parsed = extractApiErrors(result.data, 'خطا در ثبت تعطیلی یا مرخصی');
                if (Object.keys(parsed.fieldErrors).length > 0) {
                    setFormErrors(parsed.fieldErrors);
                }
                showAlert(`⚠️ ${parsed.message}`, 'error');
                return;
            }

            showAlert(result.data.message || 'تعطیلی یا مرخصی با موفقیت ثبت شد.', 'success');
            if (result.data.warning) {
                setConflictWarning({
                    message: result.data.warning,
                    appointments: result.data.affected_appointments || [],
                });
            }
            setReason('');
            await fetchAll();
        } catch (err) {
            showAlert(
                `⚠️ ${isNetworkError(err) ? NETWORK_ERROR_MESSAGE : err instanceof Error ? err.message : 'خطای سرور'}`,
                'error'
            );
        } finally {
            setSavingTimeOff(false);
        }
    };

    const handleDeleteTimeOff = async (item: TimeOffItem) => {
        if (!window.confirm(`آیا از حذف مورد ثبت‌شده برای تاریخ ${item.date} مطمئن هستید؟`)) {
            return;
        }
        setDeletingId(item.id);
        try {
            const result = await requestJson<{ status: string; message?: string } & ApiErrorBody>(
                `/api/admin/time-off/${item.id}`,
                { method: 'DELETE' },
                { auth: true }
            );
            if (!result.ok) {
                const parsed = extractApiErrors(result.data, 'خطا در حذف مورد');
                throw new Error(parsed.message);
            }
            showAlert(result.data?.message || 'حذف شد.', 'success');
            await fetchAll();
        } catch (err) {
            showAlert(
                `⚠️ ${isNetworkError(err) ? NETWORK_ERROR_MESSAGE : err instanceof Error ? err.message : 'خطای حذف'}`,
                'error'
            );
        } finally {
            setDeletingId(null);
        }
    };

    return (
        <Layout
            subtitle="تنظیم ساعات کاری هفته، تعطیلات خاص و مرخصی ساعتی (ویژه صاحب‌کار)"
            mode="inner"
            navLinks={[
                { to: '/', label: '← صفحه اصلی' },
                { to: '/admin/appointments', label: '📋 مدیریت نوبت‌ها' },
                { to: '/admin/services', label: '✂️ مدیریت خدمات' },
            ]}
            onLogout={logout}
            footerText="© ۱۴۰۳ Amir Style Studio - مدیریت ساعات کاری"
        >
            <AlertBox id="working-hours-alert" type={alert?.type ?? 'success'} message={alert?.message ?? null} />

            {conflictWarning && (
                <div
                    id="conflict-warning-box"
                    className="alert-box"
                    role="alert"
                    style={{
                        background: '#fffbeb',
                        color: '#92400e',
                        border: '1px solid #fcd34d',
                    }}
                >
                    <p style={{ fontWeight: 700, marginBottom: conflictWarning.appointments.length ? '8px' : 0 }}>
                        ⚠️ {conflictWarning.message}
                    </p>
                    {conflictWarning.appointments.length > 0 && (
                        <ul style={{ paddingRight: '18px', fontSize: '0.88rem', listStyle: 'disc' }}>
                            {conflictWarning.appointments.map((apt) => (
                                <li key={apt.id}>
                                    {apt.date} ساعت {toPersianDigits(apt.time)} — {apt.name} ({apt.service_name})
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            )}

            {loadState === 'loading' && (
                <StateMessage state="loading" message="در حال دریافت برنامه ساعات کاری..." />
            )}

            {loadState === 'error' && (
                <StateMessage
                    state="error"
                    message={loadError}
                    retryLabel="تلاش مجدد"
                    onRetry={fetchAll}
                />
            )}

            {loadState === 'ready' && (
                <>
                    <Card variant="form" as="section" id="weekly-hours-section">
                        <div className="section-header" style={{ marginBottom: '20px' }}>
                            <h2>برنامه ساعات کاری هفته</h2>
                            <p>برای هر روز ساعت شروع و پایان را تعیین کنید یا آن روز را تعطیل بزنید.</p>
                        </div>

                        <form onSubmit={handleSaveWorkingHours}>
                            <div className="table-responsive" style={{ marginBottom: '18px' }}>
                                <table className="appointments-table">
                                    <thead>
                                        <tr>
                                            <th>روز هفته</th>
                                            <th>ساعت شروع</th>
                                            <th>ساعت پایان</th>
                                            <th>وضعیت روز</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {days.map((day) => (
                                            <tr key={day.day_of_week} style={{ opacity: day.is_closed ? 0.72 : 1 }}>
                                                <td>
                                                    <strong>{day.day_name}</strong>
                                                </td>
                                                <td>
                                                    <input
                                                        type="time"
                                                        className="date-input-control"
                                                        dir="ltr"
                                                        disabled={day.is_closed}
                                                        value={day.start_time}
                                                        onChange={(e) =>
                                                            handleDayChange(day.day_of_week, {
                                                                start_time: e.target.value,
                                                            })
                                                        }
                                                    />
                                                </td>
                                                <td>
                                                    <input
                                                        type="time"
                                                        className="date-input-control"
                                                        dir="ltr"
                                                        disabled={day.is_closed}
                                                        value={day.end_time}
                                                        onChange={(e) =>
                                                            handleDayChange(day.day_of_week, {
                                                                end_time: e.target.value,
                                                            })
                                                        }
                                                    />
                                                </td>
                                                <td>
                                                    <label
                                                        style={{
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            gap: '8px',
                                                            cursor: 'pointer',
                                                            fontWeight: 600,
                                                        }}
                                                    >
                                                        <input
                                                            type="checkbox"
                                                            checked={day.is_closed}
                                                            onChange={(e) =>
                                                                handleDayChange(day.day_of_week, {
                                                                    is_closed: e.target.checked,
                                                                })
                                                            }
                                                        />
                                                        <span>{day.is_closed ? 'تعطیل' : 'باز'}</span>
                                                    </label>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            <Button type="submit" loading={savingDays}>
                                <span>{savingDays ? 'در حال ذخیره...' : 'ذخیره برنامه هفتگی'}</span>
                            </Button>
                        </form>
                    </Card>

                    <Card variant="form" as="section" id="time-off-form-section">
                        <div className="section-header" style={{ marginBottom: '20px' }}>
                            <h2>ثبت تعطیلی تاریخ خاص یا مرخصی ساعتی</h2>
                            <p>می‌توانید کل یک روز خاص را تعطیل کنید یا چند ساعت مرخصی بگذارید.</p>
                        </div>

                        <form id="time-off-form" noValidate onSubmit={handleCreateTimeOff}>
                            <div
                                style={{
                                    display: 'grid',
                                    gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                                    gap: '16px',
                                }}
                            >
                                <div className="form-group" style={{ marginBottom: 0 }}>
                                    <label htmlFor="timeoff-type">نوع بازه:</label>
                                    <select
                                        id="timeoff-type"
                                        value={leaveMode}
                                        onChange={(e) => {
                                            setLeaveMode(e.target.value as 'full_day' | 'hourly');
                                            setFormErrors({});
                                        }}
                                    >
                                        <option value="full_day">تعطیلی کل روز</option>
                                        <option value="hourly">مرخصی چندساعته</option>
                                    </select>
                                </div>

                                <div className="form-group" style={{ marginBottom: 0 }}>
                                    <label htmlFor="timeoff-date">تاریخ:</label>
                                    <input
                                        type="date"
                                        id="timeoff-date"
                                        className={`date-input-control${formErrors.date ? ' input-error' : ''}`}
                                        style={{ width: '100%', padding: '11px 14px' }}
                                        value={date}
                                        onChange={(e) => setDate(e.target.value)}
                                    />
                                    <FieldError message={formErrors.date} />
                                </div>

                                {leaveMode === 'hourly' && (
                                    <>
                                        <div className="form-group" style={{ marginBottom: 0 }}>
                                            <label htmlFor="timeoff-start">از ساعت:</label>
                                            <input
                                                type="time"
                                                id="timeoff-start"
                                                dir="ltr"
                                                className={`date-input-control${formErrors.start_time ? ' input-error' : ''}`}
                                                style={{ width: '100%', padding: '11px 14px' }}
                                                value={startTime}
                                                onChange={(e) => setStartTime(e.target.value)}
                                            />
                                            <FieldError message={formErrors.start_time} />
                                        </div>

                                        <div className="form-group" style={{ marginBottom: 0 }}>
                                            <label htmlFor="timeoff-end">تا ساعت:</label>
                                            <input
                                                type="time"
                                                id="timeoff-end"
                                                dir="ltr"
                                                className={`date-input-control${formErrors.end_time ? ' input-error' : ''}`}
                                                style={{ width: '100%', padding: '11px 14px' }}
                                                value={endTime}
                                                onChange={(e) => setEndTime(e.target.value)}
                                            />
                                            <FieldError message={formErrors.end_time} />
                                        </div>
                                    </>
                                )}

                                <div className="form-group" style={{ marginBottom: 0 }}>
                                    <label htmlFor="timeoff-reason">توضیح (اختیاری):</label>
                                    <input
                                        type="text"
                                        id="timeoff-reason"
                                        maxLength={120}
                                        placeholder="مثال: کار اداری / مراسم"
                                        value={reason}
                                        onChange={(e) => setReason(e.target.value)}
                                    />
                                </div>
                            </div>

                            <div style={{ marginTop: '20px' }}>
                                <Button type="submit" loading={savingTimeOff}>
                                    <span>{savingTimeOff ? 'در حال ثبت...' : '+ ثبت تعطیلی / مرخصی'}</span>
                                </Button>
                            </div>
                        </form>
                    </Card>

                    <section className="appointments-section">
                        {timeOffList.length === 0 ? (
                            <StateMessage
                                state="empty"
                                emptyIcon="📅"
                                message="هیچ تعطیلی تاریخ خاص یا مرخصی ساعتی ثبت نشده است."
                            />
                        ) : (
                            <div className="table-responsive">
                                <table className="appointments-table">
                                    <thead>
                                        <tr>
                                            <th>تاریخ</th>
                                            <th>روز</th>
                                            <th>نوع</th>
                                            <th>بازه ساعتی</th>
                                            <th>توضیح</th>
                                            <th>عملیات</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {timeOffList.map((item) => (
                                            <tr key={item.id}>
                                                <td>
                                                    <strong>{item.date}</strong>
                                                </td>
                                                <td>{item.day_name}</td>
                                                <td>
                                                    <span
                                                        className={`badge-status ${
                                                            item.is_full_day ? 'badge-cancelled' : 'badge-active'
                                                        }`}
                                                    >
                                                        {item.is_full_day ? 'تعطیلی کل روز' : 'مرخصی ساعتی'}
                                                    </span>
                                                </td>
                                                <td dir="ltr">
                                                    {item.is_full_day
                                                        ? 'کل روز'
                                                        : `${toPersianDigits(item.start_time)} تا ${toPersianDigits(item.end_time)}`}
                                                </td>
                                                <td>{item.reason || '-'}</td>
                                                <td>
                                                    <button
                                                        type="button"
                                                        className="btn-cancel"
                                                        disabled={deletingId === item.id}
                                                        onClick={() => handleDeleteTimeOff(item)}
                                                    >
                                                        {deletingId === item.id ? 'در حال حذف...' : 'حذف'}
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </section>
                </>
            )}
        </Layout>
    );
}
