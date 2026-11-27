import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
    NETWORK_ERROR_MESSAGE,
    extractApiErrors,
    isNetworkError,
    requestJson,
    type ApiErrorBody,
} from '../../lib/api';
import {
    formatPrice,
    getTodayDateString,
    normalizeDigits,
    toPersianDigits,
} from '../../lib/formatters';
import { AlertBox, Button, Card, FieldError, Layout } from '../../ui';
import { BookingConfirmation } from './BookingConfirmation';
import { SlotPicker } from './SlotPicker';
import { useAvailableSlots } from './useAvailableSlots';
import {
    validateBookingField,
    validateBookingForm,
    type BookingField,
    type BookingFieldErrors,
    type BookingFormValues,
} from './validation';
import type {
    AppointmentSummary,
    BookingPayload,
    CreateAppointmentResponse,
} from './types';
import type { ServiceItem } from '../services/types';

type ServicesLoadState = 'loading' | 'ready' | 'error';

function formatDurationSummary(totalMinutes: number): string {
    if (totalMinutes < 60) {
        return `${toPersianDigits(totalMinutes)} دقیقه`;
    }
    const hours = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    if (mins === 0) {
        return `${toPersianDigits(hours)} ساعت (${toPersianDigits(totalMinutes)} دقیقه)`;
    }
    return `${toPersianDigits(hours)} ساعت و ${toPersianDigits(mins)} دقیقه (${toPersianDigits(totalMinutes)} دقیقه)`;
}

export function BookingPage() {
    const [searchParams] = useSearchParams();
    const preselectedService = searchParams.get('service');

    const [services, setServices] = useState<ServiceItem[]>([]);
    const [servicesState, setServicesState] = useState<ServicesLoadState>('loading');

    const [selectedServiceIds, setSelectedServiceIds] = useState<number[]>([]);
    const [date, setDate] = useState<string>(getTodayDateString());
    const [time, setTime] = useState('');
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [slotsRefreshKey, setSlotsRefreshKey] = useState(0);

    const [fieldErrors, setFieldErrors] = useState<BookingFieldErrors>({});
    const [formError, setFormError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [appointment, setAppointment] = useState<AppointmentSummary | null>(null);

    const servicesBoxRef = useRef<HTMLDivElement>(null);
    const slotsRef = useRef<HTMLDivElement>(null);
    const errorRef = useRef<HTMLDivElement>(null);
    const nameInputRef = useRef<HTMLInputElement>(null);
    const phoneInputRef = useRef<HTMLInputElement>(null);
    const dateInputRef = useRef<HTMLInputElement>(null);

    const selectedServices = useMemo(
        () => services.filter((s) => selectedServiceIds.includes(s.id)),
        [services, selectedServiceIds]
    );
    const totalDuration = useMemo(
        () => selectedServices.reduce((sum, s) => sum + s.duration, 0),
        [selectedServices]
    );
    const totalPrice = useMemo(
        () => selectedServices.reduce((sum, s) => sum + s.price, 0),
        [selectedServices]
    );

    const {
        slots,
        status: slotsStatus,
        closureReason,
        workingHours,
        errorMessage: slotsError,
    } = useAvailableSlots(date, selectedServiceIds, slotsRefreshKey);

    useEffect(() => {
        document.title = 'رزرو نوبت آنلاین | Amir Style Studio';
    }, []);

    // بارگذاری لیست خدمات فعال و انتخاب خودکار خدمت پیشنهادی از آدرس (?service=...)
    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const result = await requestJson<ServiceItem[]>('/api/services');
                if (cancelled) return;
                if (!result.ok || !Array.isArray(result.data)) {
                    throw new Error('خطا در دریافت خدمات');
                }
                setServices(result.data);
                setServicesState('ready');

                if (preselectedService) {
                    const match = result.data.find(
                        (s) => s.name.trim() === preselectedService.trim()
                    );
                    if (match) {
                        setSelectedServiceIds([match.id]);
                    }
                }
            } catch {
                if (cancelled) return;
                setServicesState('error');
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [preselectedService]);

    // اگر ساعت انتخاب‌شده پس از فیلتر شدن دیگر در اسلات‌های مجاز نبود، پاک شود
    useEffect(() => {
        if (!time) return;
        if (slotsStatus === 'ready' && !slots.some((s) => s.time === time)) {
            setTime('');
        } else if (slotsStatus === 'closed' || slotsStatus === 'full' || slotsStatus === 'no-services') {
            setTime('');
        }
    }, [slots, slotsStatus, time]);

    const currentValues = (overrides: Partial<BookingFormValues> = {}): BookingFormValues => ({
        name,
        phone,
        service_ids: selectedServiceIds,
        date,
        time,
        ...overrides,
    });

    const clearOrUpdateFieldError = (field: BookingField, values: BookingFormValues) => {
        if (!fieldErrors[field]) return;
        const msg = validateBookingField(field, values);
        setFieldErrors((prev) => {
            const next = { ...prev };
            if (msg) next[field] = msg;
            else delete next[field];
            return next;
        });
    };

    const handleFieldBlur = (field: BookingField) => {
        const msg = validateBookingField(field, currentValues());
        setFieldErrors((prev) => {
            const next = { ...prev };
            if (msg) next[field] = msg;
            else delete next[field];
            return next;
        });
    };

    const focusFirstError = (errors: BookingFieldErrors) => {
        if (errors.service_ids) {
            servicesBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        } else if (errors.date) {
            dateInputRef.current?.focus();
        } else if (errors.time) {
            slotsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        } else if (errors.name) {
            nameInputRef.current?.focus();
        } else if (errors.phone) {
            phoneInputRef.current?.focus();
        }
    };

    const toggleService = (serviceId: number) => {
        const nextIds = selectedServiceIds.includes(serviceId)
            ? selectedServiceIds.filter((id) => id !== serviceId)
            : [...selectedServiceIds, serviceId];

        setSelectedServiceIds(nextIds);
        setTime('');
        setFormError(null);
        const nextValues = currentValues({ service_ids: nextIds, time: '' });
        clearOrUpdateFieldError('service_ids', nextValues);
        if (fieldErrors.time) {
            setFieldErrors((prev) => {
                const next = { ...prev };
                delete next.time;
                return next;
            });
        }
    };

    const handleDateChange = (value: string) => {
        setDate(value);
        setTime('');
        setFormError(null);
        const nextValues = currentValues({ date: value, time: '' });
        clearOrUpdateFieldError('date', nextValues);
        if (fieldErrors.time) {
            setFieldErrors((prev) => {
                const next = { ...prev };
                delete next.time;
                return next;
            });
        }
    };

    const handleSlotSelect = (selectedTime: string) => {
        setTime(selectedTime);
        setFormError(null);
        clearOrUpdateFieldError('time', currentValues({ time: selectedTime }));
    };

    const selectedSlotObj = slots.find((s) => s.time === time);

    const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setFormError(null);

        const values = currentValues();
        const clientErrors = validateBookingForm(values);

        if (Object.keys(clientErrors).length > 0) {
            setFieldErrors(clientErrors);
            focusFirstError(clientErrors);
            return;
        }

        setFieldErrors({});
        const payload: BookingPayload = {
            name: values.name.trim().replace(/\s+/g, ' '),
            phone: normalizeDigits(values.phone.trim()),
            service_ids: values.service_ids,
            date: values.date.trim(),
            time: values.time.trim(),
        };

        setSubmitting(true);
        try {
            const result = await requestJson<CreateAppointmentResponse & ApiErrorBody>(
                '/api/appointments',
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                }
            );

            if (!result.ok || !result.data?.appointment) {
                const parsed = extractApiErrors(result.data, 'خطا در ثبت نوبت');
                const mappedFieldErrors: BookingFieldErrors = {};
                const knownFields: BookingField[] = ['name', 'phone', 'service_ids', 'date', 'time'];
                for (const key of knownFields) {
                    if (parsed.fieldErrors[key]) {
                        mappedFieldErrors[key] = parsed.fieldErrors[key];
                    }
                }
                if (parsed.fieldErrors.service_name && !mappedFieldErrors.service_ids) {
                    mappedFieldErrors.service_ids = parsed.fieldErrors.service_name;
                }

                if (Object.keys(mappedFieldErrors).length > 0) {
                    setFieldErrors(mappedFieldErrors);
                    focusFirstError(mappedFieldErrors);
                }

                if (result.status !== 422 || Object.keys(mappedFieldErrors).length === 0) {
                    setFormError(`⚠️ ${parsed.message}`);
                    setTimeout(() => errorRef.current?.scrollIntoView({ behavior: 'smooth' }), 0);
                }
                // همگام‌سازی مجدد ساعت‌های آزاد در صورت بروز تداخل هم‌زمان
                if (result.status === 409 || result.status === 400) {
                    setSlotsRefreshKey((k) => k + 1);
                }
                return;
            }

            setAppointment(result.data.appointment);
            setTimeout(
                () => document.getElementById('confirmation-section')?.scrollIntoView({ behavior: 'smooth' }),
                0
            );
        } catch (err) {
            let message = err instanceof Error && err.message ? err.message : 'خطای ناشناخته رخ داده است.';
            if (isNetworkError(err)) {
                message = NETWORK_ERROR_MESSAGE;
            }
            setFormError(`⚠️ ${message}`);
            setTimeout(() => errorRef.current?.scrollIntoView({ behavior: 'smooth' }), 0);
        } finally {
            setSubmitting(false);
        }
    };

    const handleBookAnother = () => {
        setName('');
        setPhone('');
        setSelectedServiceIds([]);
        setDate(getTodayDateString());
        setTime('');
        setFieldErrors({});
        setFormError(null);
        setSlotsRefreshKey((k) => k + 1);
        setAppointment(null);
    };

    const todayStr = getTodayDateString();

    return (
        <Layout
            subtitle="فرم ثبت نوبت آنلاین"
            mode="inner"
            navLinks={[
                { to: '/', label: '← بازگشت به صفحه اصلی' },
                { to: '/admin/appointments', label: '📋 پنل مدیریت (صاحب‌کار)' },
            ]}
        >
            {appointment ? (
                <BookingConfirmation appointment={appointment} onBookAnother={handleBookAnother} />
            ) : (
                <Card variant="form" as="section" id="booking-section">
                    <div className="section-header">
                        <h2>رزرو آنلاین نوبت</h2>
                        <p>ابتدا یک یا چند خدمت را انتخاب کنید، سپس روز و ساعت مناسب خود را برگزینید.</p>
                    </div>

                    <div ref={errorRef}>
                        <AlertBox id="form-error" type="error" message={formError} />
                    </div>

                    <form id="booking-form" className="booking-form" noValidate onSubmit={handleSubmit}>
                        {/* گام ۱: انتخاب یک یا چند خدمت */}
                        <div className="form-group">
                            <label>۱. انتخاب خدمات مورد نظر (می‌توانید چند خدمت را هم‌زمان انتخاب کنید):</label>

                            <div
                                ref={servicesBoxRef}
                                id="service-selector"
                                className={`multi-service-grid${fieldErrors.service_ids ? ' slots-error' : ''}`}
                            >
                                {servicesState === 'loading' && (
                                    <div className="slots-empty-notice">در حال دریافت لیست خدمات از سرور...</div>
                                )}
                                {servicesState === 'error' && (
                                    <div className="slots-empty-notice text-[#c62828]">
                                        ⚠️ خطا در بارگذاری خدمات (لطفاً از اتصال به سرور اطمینان حاصل کنید).
                                    </div>
                                )}
                                {servicesState === 'ready' && services.length === 0 && (
                                    <div className="slots-empty-notice">در حال حاضر هیچ خدمت فعالی برای رزرو وجود ندارد.</div>
                                )}
                                {servicesState === 'ready' &&
                                    services.map((service) => {
                                        const isChecked = selectedServiceIds.includes(service.id);
                                        return (
                                            <label
                                                key={service.id}
                                                className={`service-option-card${isChecked ? ' selected' : ''}`}
                                            >
                                                <input
                                                    type="checkbox"
                                                    checked={isChecked}
                                                    onChange={() => toggleService(service.id)}
                                                    className="sr-only"
                                                />
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="flex items-center gap-2.5">
                                                        <span
                                                            className={`service-check-box${isChecked ? ' checked' : ''}`}
                                                            aria-hidden="true"
                                                        >
                                                            {isChecked ? '✓' : ''}
                                                        </span>
                                                        <span className="font-bold text-[#14213D]">
                                                            {service.name}
                                                        </span>
                                                    </div>
                                                    <span className="service-duration">
                                                        ⏱ {toPersianDigits(service.duration)} دقیقه
                                                    </span>
                                                </div>
                                                <div className="mt-2 text-left text-sm font-semibold text-[#FF6B5B]">
                                                    {formatPrice(service.price)}
                                                </div>
                                            </label>
                                        );
                                    })}
                            </div>

                            {selectedServices.length > 0 && (
                                <div id="booking-summary-box" className="booking-summary-box">
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <div>
                                            <span className="text-xs text-[#64748b] block">
                                                خدمات انتخاب‌شده ({toPersianDigits(selectedServices.length)} مورد):
                                            </span>
                                            <strong className="text-sm text-[#14213D]">
                                                {selectedServices.map((s) => s.name).join(' + ')}
                                            </strong>
                                        </div>
                                        <div className="flex flex-wrap gap-4 text-sm">
                                            <div>
                                                <span className="text-[#64748b]">مدت کل: </span>
                                                <strong id="total-duration-value" className="text-[#14213D]">
                                                    {formatDurationSummary(totalDuration)}
                                                </strong>
                                            </div>
                                            <div>
                                                <span className="text-[#64748b]">هزینه کل: </span>
                                                <strong id="total-price-value" className="text-[#FF6B5B]">
                                                    {formatPrice(totalPrice)}
                                                </strong>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}

                            <FieldError id="service-error" message={fieldErrors.service_ids} />
                        </div>

                        {/* گام ۲: انتخاب تاریخ حضور */}
                        <div className="form-group">
                            <label htmlFor="date-input">۲. تاریخ و روز حضور:</label>
                            <div className={`date-picker-card${fieldErrors.date ? ' input-error' : ''}`}>
                                <input
                                    ref={dateInputRef}
                                    type="date"
                                    id="date-input"
                                    name="date"
                                    min={todayStr}
                                    className={fieldErrors.date ? 'input-error' : undefined}
                                    aria-invalid={Boolean(fieldErrors.date)}
                                    aria-describedby={fieldErrors.date ? 'date-error' : undefined}
                                    value={date}
                                    onChange={(e) => handleDateChange(e.target.value)}
                                    onBlur={() => handleFieldBlur('date')}
                                />
                                <span className="date-picker-hint">
                                    {workingHours
                                        ? `📅 ساعت کاری این روز: ${toPersianDigits(workingHours.start_time)} الی ${toPersianDigits(workingHours.end_time)}`
                                        : '📅 روز مورد نظر خود را انتخاب فرمایید'}
                                </span>
                            </div>
                            <FieldError id="date-error" message={fieldErrors.date} />
                        </div>

                        {/* گام ۳: ساعت‌های شروع مجاز بر اساس مدت کل خدمات */}
                        <div className="form-group">
                            <label>
                                ۳. ساعت‌های شروع در دسترس
                                {totalDuration > 0
                                    ? ` (فیلترشده برای ${toPersianDigits(totalDuration)} دقیقه):`
                                    : ':'}
                            </label>
                            <div ref={slotsRef} className={fieldErrors.time ? 'slots-error' : undefined}>
                                <SlotPicker
                                    status={slotsStatus}
                                    slots={slots}
                                    totalDuration={totalDuration}
                                    closureReason={closureReason}
                                    errorMessage={slotsError}
                                    selectedTime={time}
                                    onSelect={handleSlotSelect}
                                />
                            </div>
                            {time && (
                                <div id="selected-slot-preview" className="selected-slot-preview">
                                    ✓ بازه حضور انتخابی شما:{' '}
                                    <strong id="selected-slot-time">
                                        {selectedSlotObj?.end_time
                                            ? `از ${toPersianDigits(time)} تا ${toPersianDigits(selectedSlotObj.end_time)}`
                                            : toPersianDigits(time)}
                                    </strong>{' '}
                                    {totalDuration > 0 && `(${toPersianDigits(totalDuration)} دقیقه)`}
                                </div>
                            )}
                            <FieldError id="time-error" message={fieldErrors.time} />
                        </div>

                        {/* گام ۴: مشخصات تماس مشتری */}
                        <div className="form-group">
                            <label htmlFor="customer-name">۴. نام و نام خانوادگی:</label>
                            <input
                                ref={nameInputRef}
                                type="text"
                                id="customer-name"
                                name="name"
                                maxLength={50}
                                placeholder="مثال: علی احمدی"
                                className={fieldErrors.name ? 'input-error' : undefined}
                                aria-invalid={Boolean(fieldErrors.name)}
                                aria-describedby={fieldErrors.name ? 'name-error' : undefined}
                                value={name}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    setName(val);
                                    clearOrUpdateFieldError('name', currentValues({ name: val }));
                                }}
                                onBlur={() => handleFieldBlur('name')}
                            />
                            <FieldError id="name-error" message={fieldErrors.name} />
                        </div>

                        <div className="form-group">
                            <label htmlFor="customer-phone">شماره موبایل:</label>
                            <input
                                ref={phoneInputRef}
                                type="tel"
                                id="customer-phone"
                                name="phone"
                                maxLength={11}
                                placeholder="مثال: 09123456789"
                                dir="ltr"
                                className={fieldErrors.phone ? 'input-error' : undefined}
                                aria-invalid={Boolean(fieldErrors.phone)}
                                aria-describedby={fieldErrors.phone ? 'phone-error' : undefined}
                                value={phone}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    setPhone(val);
                                    clearOrUpdateFieldError('phone', currentValues({ phone: val }));
                                }}
                                onBlur={() => handleFieldBlur('phone')}
                            />
                            <FieldError id="phone-error" message={fieldErrors.phone} />
                        </div>

                        <Button type="submit" block loading={submitting}>
                            <span id="btn-text">{submitting ? 'در حال ثبت نوبت...' : 'ثبت نهایی نوبت'}</span>
                        </Button>
                    </form>
                </Card>
            )}
        </Layout>
    );
}
