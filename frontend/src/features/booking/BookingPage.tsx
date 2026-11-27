import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
    NETWORK_ERROR_MESSAGE,
    extractApiErrors,
    isNetworkError,
    requestJson,
    type ApiErrorBody,
} from '../../lib/api';
import {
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

export function BookingPage() {
    const [searchParams] = useSearchParams();
    const preselectedService = searchParams.get('service');

    const [services, setServices] = useState<ServiceItem[]>([]);
    const [servicesState, setServicesState] = useState<ServicesLoadState>('loading');

    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [serviceName, setServiceName] = useState('');
    const [date, setDate] = useState<string>(getTodayDateString());
    const [time, setTime] = useState('');
    const [slotsRefreshKey, setSlotsRefreshKey] = useState(0);

    const [fieldErrors, setFieldErrors] = useState<BookingFieldErrors>({});
    const [formError, setFormError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [appointment, setAppointment] = useState<AppointmentSummary | null>(null);

    const slotsRef = useRef<HTMLDivElement>(null);
    const errorRef = useRef<HTMLDivElement>(null);
    const nameInputRef = useRef<HTMLInputElement>(null);
    const phoneInputRef = useRef<HTMLInputElement>(null);
    const serviceSelectRef = useRef<HTMLSelectElement>(null);
    const dateInputRef = useRef<HTMLInputElement>(null);

    const { slots, status: slotsStatus, closureReason } = useAvailableSlots(date, slotsRefreshKey);

    useEffect(() => {
        document.title = 'رزرو نوبت آنلاین | Amir Style Studio';
    }, []);

    // بارگذاری لیست خدمات و انتخاب خودکار خدمت پیشنهادی از آدرس (?service=...)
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
                    if (match) setServiceName(match.name);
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

    const currentValues = (overrides: Partial<BookingFormValues> = {}): BookingFormValues => ({
        name,
        phone,
        service_name: serviceName,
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
        if (errors.name) {
            nameInputRef.current?.focus();
        } else if (errors.phone) {
            phoneInputRef.current?.focus();
        } else if (errors.service_name) {
            serviceSelectRef.current?.focus();
        } else if (errors.date) {
            dateInputRef.current?.focus();
        } else if (errors.time) {
            slotsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
    };

    const handleDateChange = (value: string) => {
        setDate(value);
        setTime('');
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
        clearOrUpdateFieldError('time', currentValues({ time: selectedTime }));
    };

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
            service_name: values.service_name.trim(),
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
                const knownFields: BookingField[] = ['name', 'phone', 'service_name', 'date', 'time'];
                for (const key of knownFields) {
                    if (parsed.fieldErrors[key]) {
                        mappedFieldErrors[key] = parsed.fieldErrors[key];
                    }
                }

                if (Object.keys(mappedFieldErrors).length > 0) {
                    setFieldErrors(mappedFieldErrors);
                    focusFirstError(mappedFieldErrors);
                }

                // در خطاهای 400 / 409 یا خطاهای بدون فیلد مشخص، پیام خوانا در کادر بالای فرم هم نمایش داده شود
                if (result.status !== 422 || Object.keys(mappedFieldErrors).length === 0) {
                    setFormError(`⚠️ ${parsed.message}`);
                    setTimeout(() => errorRef.current?.scrollIntoView({ behavior: 'smooth' }), 0);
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
        setServiceName('');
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
                        <h2>مشخصات نوبت</h2>
                        <p>لطفاً اطلاعات زیر را با دقت تکمیل کنید (ساعات کاری: ۱۰:۰۰ الی ۲۰:۰۰)</p>
                    </div>

                    <div ref={errorRef}>
                        <AlertBox id="form-error" type="error" message={formError} />
                    </div>

                    <form id="booking-form" className="booking-form" noValidate onSubmit={handleSubmit}>
                        <div className="form-group">
                            <label htmlFor="customer-name">نام و نام خانوادگی:</label>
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

                        <div className="form-group">
                            <label htmlFor="service-select">نوع خدمت:</label>
                            <select
                                ref={serviceSelectRef}
                                id="service-select"
                                name="service_name"
                                className={fieldErrors.service_name ? 'input-error' : undefined}
                                aria-invalid={Boolean(fieldErrors.service_name)}
                                aria-describedby={fieldErrors.service_name ? 'service-error' : undefined}
                                value={serviceName}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    setServiceName(val);
                                    clearOrUpdateFieldError('service_name', currentValues({ service_name: val }));
                                }}
                                onBlur={() => handleFieldBlur('service_name')}
                            >
                                {servicesState === 'loading' && (
                                    <option value="">در حال دریافت لیست خدمات...</option>
                                )}
                                {servicesState === 'error' && (
                                    <option value="">⚠️ خطا در بارگذاری خدمات (عدم اتصال به سرور)</option>
                                )}
                                {servicesState === 'ready' && (
                                    <>
                                        <option value="">-- لطفاً یک خدمت را انتخاب کنید --</option>
                                        {services.map((service) => (
                                            <option key={service.id} value={service.name}>
                                                {`${service.name} (${toPersianDigits(service.duration)} دقیقه - ${Number(service.price).toLocaleString('fa-IR')} تومان)`}
                                            </option>
                                        ))}
                                    </>
                                )}
                            </select>
                            <FieldError id="service-error" message={fieldErrors.service_name} />
                        </div>

                        <div className="form-group">
                            <label htmlFor="date-input">تاریخ و روز حضور:</label>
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
                                <span className="date-picker-hint">📅 روز مورد نظر خود را انتخاب فرمایید</span>
                            </div>
                            <FieldError id="date-error" message={fieldErrors.date} />
                        </div>

                        <div className="form-group">
                            <label>ساعت‌های در دسترس (اسلات‌های ۳۰ دقیقه‌ای):</label>
                            <div ref={slotsRef} className={fieldErrors.time ? 'slots-error' : undefined}>
                                <SlotPicker
                                    status={slotsStatus}
                                    slots={slots}
                                    closureReason={closureReason}
                                    selectedTime={time}
                                    onSelect={handleSlotSelect}
                                />
                            </div>
                            {time && (
                                <div id="selected-slot-preview" className="selected-slot-preview">
                                    ✓ ساعت انتخابی شما: <strong id="selected-slot-time">{toPersianDigits(time)}</strong>
                                </div>
                            )}
                            <FieldError id="time-error" message={fieldErrors.time} />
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
