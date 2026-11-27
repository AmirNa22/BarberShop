import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
    extractApiErrors,
    requestJson,
    toFriendlyErrorMessage,
    type ApiErrorBody,
} from '../../lib/api';
import {
    formatPrice,
    getTodayDateString,
    normalizeDigits,
    toPersianDigits,
} from '../../lib/formatters';
import { AlertBox, Button, Card, FieldError, Layout, StateMessage } from '../../ui';
import { useSettings } from '../settings/SettingsContext';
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
type BookingStep = 1 | 2 | 3 | 4;

const STEPS: { id: BookingStep; title: string }[] = [
    { id: 1, title: 'انتخاب خدمت‌ها' },
    { id: 2, title: 'انتخاب روز و زمان' },
    { id: 3, title: 'نام و موبایل' },
    { id: 4, title: 'تأیید نهایی' },
];

function formatDurationSummary(totalMinutes: number): string {
    if (totalMinutes <= 0) return '۰ دقیقه';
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
    const { shopName } = useSettings();
    const [searchParams] = useSearchParams();
    const preselectedService = searchParams.get('service');

    const [services, setServices] = useState<ServiceItem[]>([]);
    const [servicesState, setServicesState] = useState<ServicesLoadState>('loading');
    const [servicesErrorMsg, setServicesErrorMsg] = useState<string>(
        'دریافت لیست خدمات از سرور انجام نشد. لطفاً دوباره تلاش کنید.'
    );

    const [step, setStep] = useState<BookingStep>(1);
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
        document.title = `رزرو نوبت آنلاین | ${shopName}`;
    }, [shopName]);

    // بارگذاری خدمات فعال و تیک زدن خودکار خدمت لینک‌شده از صفحه اصلی
    const loadServices = useCallback(async () => {
        setServicesState('loading');
        try {
            const result = await requestJson<ServiceItem[] | ApiErrorBody>('/api/services');
            if (!result.ok || !Array.isArray(result.data)) {
                const parsed = extractApiErrors(
                    !Array.isArray(result.data) ? result.data : null,
                    'دریافت لیست خدمات از سرور انجام نشد. لطفاً دوباره تلاش کنید.'
                );
                throw new Error(parsed.message);
            }
            setServices(result.data);
            setServicesState('ready');

            if (preselectedService) {
                const match = result.data.find(
                    (s) => s.name.trim() === preselectedService.trim()
                );
                if (match) {
                    setSelectedServiceIds((prev) => (prev.length === 0 ? [match.id] : prev));
                }
            }
        } catch (err) {
            setServicesErrorMsg(
                toFriendlyErrorMessage(err, 'دریافت لیست خدمات از سرور انجام نشد. لطفاً دوباره تلاش کنید.')
            );
            setServicesState('error');
        }
    }, [preselectedService]);

    useEffect(() => {
        loadServices();
    }, [loadServices]);

    // اگر ساعت انتخاب‌شده پس از فیلتر شدن دیگر معتبر نباشد، پاک شود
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

    const toggleService = (serviceId: number) => {
        const nextIds = selectedServiceIds.includes(serviceId)
            ? selectedServiceIds.filter((id) => id !== serviceId)
            : [...selectedServiceIds, serviceId];

        setSelectedServiceIds(nextIds);
        setTime('');
        setFormError(null);
        clearOrUpdateFieldError('service_ids', currentValues({ service_ids: nextIds, time: '' }));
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
        clearOrUpdateFieldError('date', currentValues({ date: value, time: '' }));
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

    const validateFields = (fields: BookingField[]): BookingFieldErrors => {
        const values = currentValues();
        const errs: BookingFieldErrors = {};
        for (const f of fields) {
            const msg = validateBookingField(f, values);
            if (msg) errs[f] = msg;
        }
        return errs;
    };

    const goNextFromStep = (current: BookingStep) => {
        setFormError(null);
        if (current === 1) {
            const errs = validateFields(['service_ids']);
            if (Object.keys(errs).length > 0) {
                setFieldErrors((prev) => ({ ...prev, ...errs }));
                return;
            }
            setStep(2);
        } else if (current === 2) {
            const errs = validateFields(['date', 'time']);
            if (Object.keys(errs).length > 0) {
                setFieldErrors((prev) => ({ ...prev, ...errs }));
                if (errs.date) dateInputRef.current?.focus();
                return;
            }
            setStep(3);
        } else if (current === 3) {
            const errs = validateFields(['name', 'phone']);
            if (Object.keys(errs).length > 0) {
                setFieldErrors((prev) => ({ ...prev, ...errs }));
                if (errs.name) nameInputRef.current?.focus();
                else if (errs.phone) phoneInputRef.current?.focus();
                return;
            }
            setStep(4);
        }
    };

    const selectedSlotObj = slots.find((s) => s.time === time);

    const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setFormError(null);

        const values = currentValues();
        const clientErrors = validateBookingForm(values);
        if (Object.keys(clientErrors).length > 0) {
            setFieldErrors(clientErrors);
            if (clientErrors.service_ids) setStep(1);
            else if (clientErrors.date || clientErrors.time) setStep(2);
            else if (clientErrors.name || clientErrors.phone) setStep(3);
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
                    if (mappedFieldErrors.service_ids) setStep(1);
                    else if (mappedFieldErrors.date || mappedFieldErrors.time) setStep(2);
                    else if (mappedFieldErrors.name || mappedFieldErrors.phone) setStep(3);
                }

                if (result.status !== 422 || Object.keys(mappedFieldErrors).length === 0) {
                    setFormError(`⚠️ ${parsed.message}`);
                    setTimeout(() => errorRef.current?.scrollIntoView({ behavior: 'smooth' }), 0);
                }
                if (result.status === 409 || result.status === 400) {
                    setStep(2);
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
            setFormError(`⚠️ ${toFriendlyErrorMessage(err, 'در ثبت نوبت مشکلی پیش آمد. لطفاً دوباره تلاش کنید.')}`);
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
        setStep(1);
        setFieldErrors({});
        setFormError(null);
        setSlotsRefreshKey((k) => k + 1);
        setAppointment(null);
    };

    const todayStr = getTodayDateString();

    return (
        <Layout
            subtitle="فرم ۴ مرحله‌ای رزرو آنلاین نوبت"
            mode="inner"
            navLinks={[
                { to: '/', label: '← صفحه اصلی' },
                { to: '/track', label: '🔍 پیگیری / لغو نوبت' },
                { to: '/admin/appointments', label: '📋 پنل مدیریت' },
            ]}
        >
            {appointment ? (
                <BookingConfirmation appointment={appointment} onBookAnother={handleBookAnother} />
            ) : (
                <Card variant="form" as="section" id="booking-section">
                    <div className="section-header">
                        <h2>رزرو آنلاین نوبت</h2>
                        <p>در ۴ گام ساده خدمات و زمان دلخواه خود را انتخاب و ثبت کنید.</p>
                    </div>

                    {/* نوار پیشرفت ۴ مرحله‌ای */}
                    <nav className="booking-stepper" aria-label="مراحل رزرو نوبت">
                        {STEPS.map((item) => {
                            const isActive = step === item.id;
                            const isCompleted = step > item.id;
                            return (
                                <button
                                    key={item.id}
                                    type="button"
                                    disabled={!isCompleted}
                                    onClick={() => {
                                        if (isCompleted) setStep(item.id);
                                    }}
                                    className={`step-pill${isActive ? ' active' : ''}${isCompleted ? ' completed' : ''}`}
                                >
                                    <span className="step-num">
                                        {isCompleted ? '✓' : toPersianDigits(item.id)}
                                    </span>
                                    <span className="step-title">{item.title}</span>
                                </button>
                            );
                        })}
                    </nav>

                    {/* باکس خلاصه پایدار در تمام ۴ مرحله */}
                    <div id="persistent-booking-summary" className="persistent-summary-card">
                        <div className="text-xs font-bold text-[#14213D] mb-2">
                            📌 خلاصه انتخاب‌های شما
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                            <div className="min-w-0">
                                <span className="text-xs text-[#64748b] block">خدمت‌های انتخابی:</span>
                                <strong
                                    className="text-[#14213D] text-clamp-2"
                                    title={selectedServices.map((s) => s.name).join(' + ')}
                                >
                                    {selectedServices.length > 0
                                        ? selectedServices.map((s) => s.name).join(' + ')
                                        : 'هنوز خدمتی انتخاب نشده'}
                                </strong>
                            </div>
                            <div>
                                <span className="text-xs text-[#64748b] block">مدت و هزینه کل:</span>
                                <strong id="total-duration-value" className="text-[#14213D]">
                                    {formatDurationSummary(totalDuration)}
                                </strong>
                                {' · '}
                                <strong id="total-price-value" className="text-[#FF6B5B]">
                                    {formatPrice(totalPrice)}
                                </strong>
                            </div>
                            <div>
                                <span className="text-xs text-[#64748b] block">روز و ساعت انتخابی:</span>
                                <strong className="text-[#14213D]">
                                    {time
                                        ? `${date} | ${selectedSlotObj?.end_time ? `${toPersianDigits(time)} تا ${toPersianDigits(selectedSlotObj.end_time)}` : toPersianDigits(time)}`
                                        : step >= 2 && date
                                          ? `${date} (در انتظار انتخاب ساعت)`
                                          : 'هنوز انتخاب نشده'}
                                </strong>
                            </div>
                        </div>
                    </div>

                    <div ref={errorRef}>
                        <AlertBox id="form-error" type="error" message={formError} />
                    </div>

                    <form id="booking-form" className="booking-form" noValidate onSubmit={handleSubmit}>
                        {/* گام ۱: انتخاب خدمات */}
                        {step === 1 && (
                            <div className="step-panel">
                                <div className="form-group">
                                    <label>گام ۱ — انتخاب یک یا چند خدمت:</label>

                                    <div
                                        id="service-selector"
                                        className={`multi-service-grid${fieldErrors.service_ids ? ' slots-error' : ''}`}
                                    >
                                        {servicesState === 'loading' && (
                                            <StateMessage
                                                state="loading"
                                                skeletonVariant="cards"
                                                message="در حال بارگذاری خدمات..."
                                            />
                                        )}
                                        {servicesState === 'error' && (
                                            <StateMessage
                                                state="error"
                                                message={servicesErrorMsg}
                                                onRetry={loadServices}
                                            />
                                        )}
                                        {servicesState === 'ready' && services.length === 0 && (
                                            <StateMessage
                                                state="empty"
                                                emptyIcon="✂️"
                                                message="در حال حاضر هیچ خدمت فعالی برای رزرو ثبت نشده است."
                                            />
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
                                                        <div className="flex items-start justify-between gap-2 min-w-0">
                                                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                                                <span
                                                                    className={`service-check-box${isChecked ? ' checked' : ''}`}
                                                                    aria-hidden="true"
                                                                >
                                                                    {isChecked ? '✓' : ''}
                                                                </span>
                                                                <span
                                                                    className="font-bold text-[#14213D] text-clamp-2"
                                                                    title={service.name}
                                                                >
                                                                    {service.name}
                                                                </span>
                                                            </div>
                                                            <span className="service-duration shrink-0">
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

                                    <FieldError id="service-error" message={fieldErrors.service_ids} />
                                </div>

                                <div className="flex justify-end">
                                    <Button
                                        type="button"
                                        id="step1-next-btn"
                                        onClick={() => goNextFromStep(1)}
                                    >
                                        مرحله بعد: انتخاب روز و زمان ←
                                    </Button>
                                </div>
                            </div>
                        )}

                        {/* گام ۲: انتخاب روز و ساعت */}
                        {step === 2 && (
                            <div className="step-panel">
                                <div className="form-group">
                                    <label htmlFor="date-input">گام ۲ — انتخاب تاریخ و روز حضور:</label>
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

                                <div className="form-group">
                                    <label>
                                        ساعت‌های شروع ممکن برای مدت {toPersianDigits(totalDuration)} دقیقه:
                                    </label>
                                    <div className={fieldErrors.time ? 'slots-error' : undefined}>
                                        <SlotPicker
                                            status={slotsStatus}
                                            slots={slots}
                                            totalDuration={totalDuration}
                                            closureReason={closureReason}
                                            errorMessage={slotsError}
                                            selectedTime={time}
                                            onSelect={handleSlotSelect}
                                            onRetry={() => setSlotsRefreshKey((k) => k + 1)}
                                        />
                                    </div>
                                    {time && (
                                        <div id="selected-slot-preview" className="selected-slot-preview">
                                            ✓ بازه حضور انتخابی:{' '}
                                            <strong id="selected-slot-time">
                                                {selectedSlotObj?.end_time
                                                    ? `از ${toPersianDigits(time)} تا ${toPersianDigits(selectedSlotObj.end_time)}`
                                                    : toPersianDigits(time)}
                                            </strong>{' '}
                                            ({toPersianDigits(totalDuration)} دقیقه)
                                        </div>
                                    )}
                                    <FieldError id="time-error" message={fieldErrors.time} />
                                </div>

                                <div className="flex flex-wrap justify-between gap-3">
                                    <Button type="button" variant="secondary" onClick={() => setStep(1)}>
                                        → بازگشت به انتخاب خدمات
                                    </Button>
                                    <Button type="button" id="step2-next-btn" onClick={() => goNextFromStep(2)}>
                                        مرحله بعد: نام و موبایل ←
                                    </Button>
                                </div>
                            </div>
                        )}

                        {/* گام ۳: نام و موبایل */}
                        {step === 3 && (
                            <div className="step-panel">
                                <div className="form-group">
                                    <label htmlFor="customer-name">گام ۳ — نام و نام خانوادگی:</label>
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

                                <div className="flex flex-wrap justify-between gap-3">
                                    <Button type="button" variant="secondary" onClick={() => setStep(2)}>
                                        → بازگشت به انتخاب روز و زمان
                                    </Button>
                                    <Button type="button" id="step3-next-btn" onClick={() => goNextFromStep(3)}>
                                        مرحله بعد: بررسی و تأیید ←
                                    </Button>
                                </div>
                            </div>
                        )}

                        {/* گام ۴: تأیید نهایی */}
                        {step === 4 && (
                            <div className="step-panel">
                                <div className="summary-box">
                                    <div className="summary-item">
                                        <span className="summary-label">نام مشتری:</span>
                                        <span className="summary-value" title={name.trim()}>
                                            {name.trim()}
                                        </span>
                                    </div>
                                    <div className="summary-item">
                                        <span className="summary-label">شماره موبایل:</span>
                                        <span className="summary-value" dir="ltr">
                                            {normalizeDigits(phone.trim())}
                                        </span>
                                    </div>
                                    <div className="summary-item">
                                        <span className="summary-label">خدمت‌های انتخاب‌شده:</span>
                                        <span
                                            className="summary-value"
                                            title={selectedServices.map((s) => s.name).join(' + ')}
                                        >
                                            {selectedServices.map((s) => s.name).join(' + ')}
                                        </span>
                                    </div>
                                    <div className="summary-item">
                                        <span className="summary-label">مدت کل:</span>
                                        <span className="summary-value">{formatDurationSummary(totalDuration)}</span>
                                    </div>
                                    <div className="summary-item">
                                        <span className="summary-label">هزینه کل:</span>
                                        <span className="summary-value">{formatPrice(totalPrice)}</span>
                                    </div>
                                    <div className="summary-item">
                                        <span className="summary-label">تاریخ حضور:</span>
                                        <span className="summary-value">{date}</span>
                                    </div>
                                    <div className="summary-item">
                                        <span className="summary-label">بازه حضور:</span>
                                        <span className="summary-value highlight">
                                            {selectedSlotObj?.end_time
                                                ? `از ${toPersianDigits(time)} تا ${toPersianDigits(selectedSlotObj.end_time)}`
                                                : toPersianDigits(time)}
                                        </span>
                                    </div>
                                </div>

                                <div className="flex flex-wrap justify-between gap-3">
                                    <Button type="button" variant="secondary" onClick={() => setStep(3)}>
                                        → ویرایش مشخصات
                                    </Button>
                                    <Button type="submit" loading={submitting}>
                                        <span id="btn-text">
                                            {submitting ? 'در حال ثبت نوبت...' : '✓ تأیید و ثبت نهایی نوبت'}
                                        </span>
                                    </Button>
                                </div>
                            </div>
                        )}
                    </form>
                </Card>
            )}
        </Layout>
    );
}
