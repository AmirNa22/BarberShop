import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
    NETWORK_ERROR_MESSAGE,
    isNetworkError,
    requestJson,
} from '../../lib/api';
import {
    getTodayDateString,
    normalizeDigits,
    toPersianDigits,
} from '../../lib/formatters';
import { AlertBox, Button, Card, Layout } from '../../ui';
import { BookingConfirmation } from './BookingConfirmation';
import { SlotPicker } from './SlotPicker';
import { useAvailableSlots } from './useAvailableSlots';
import type {
    ApiErrorBody,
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

    const [formError, setFormError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [appointment, setAppointment] = useState<AppointmentSummary | null>(null);

    const slotsRef = useRef<HTMLDivElement>(null);
    const errorRef = useRef<HTMLDivElement>(null);
    const nameInputRef = useRef<HTMLInputElement>(null);
    const phoneInputRef = useRef<HTMLInputElement>(null);

    const { slots, status: slotsStatus } = useAvailableSlots(date, slotsRefreshKey);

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

    const showError = (message: string) => {
        setFormError(message);
        // پس از رندر پیام، صفحه به کادر خطا اسکرول می‌شود
        setTimeout(() => errorRef.current?.scrollIntoView({ behavior: 'smooth' }), 0);
    };

    const handleDateChange = (value: string) => {
        setDate(value);
        setTime('');
    };

    const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setFormError(null);

        const normalizedPhone = normalizeDigits(phone.trim());
        const trimmedName = name.trim();

        const payload: BookingPayload = {
            name: trimmedName,
            phone: normalizedPhone,
            service_name: serviceName,
            date,
            time: time.trim(),
        };

        if (!payload.name || !payload.phone || !payload.service_name || !payload.date) {
            showError('لطفاً تمامی فیلدهای نام، شماره تماس، نوع خدمت و تاریخ را تکمیل فرمایید.');
            return;
        }

        if (!payload.time) {
            showError('⚠️ لطفاً یکی از ساعت‌های آزاد را از بین گزینه‌ها انتخاب فرمایید.');
            slotsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            return;
        }

        if (payload.name.length > 50) {
            showError('⚠️ نام و نام خانوادگی نباید بیشتر از ۵۰ کاراکتر باشد.');
            nameInputRef.current?.focus();
            return;
        }

        if (payload.name.length < 2) {
            showError('⚠️ نام و نام خانوادگی باید حداقل دارای ۲ کاراکتر باشد.');
            nameInputRef.current?.focus();
            return;
        }

        if (!/^09\d{9}$/.test(payload.phone)) {
            showError('⚠️ شماره موبایل نامعتبر است. شماره باید ۱۱ رقم بوده و با ۰۹ شروع شود (مثال: 09123456789).');
            phoneInputRef.current?.focus();
            return;
        }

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
                throw new Error(result.data?.message || 'خطا در ثبت نوبت');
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
            showError(`⚠️ ${message}`);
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
                { to: '/appointments', label: '📋 لیست نوبت‌ها (صاحب‌کار)' },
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

                    <form id="booking-form" className="booking-form" onSubmit={handleSubmit}>
                        <div className="form-group">
                            <label htmlFor="customer-name">نام و نام خانوادگی:</label>
                            <input
                                ref={nameInputRef}
                                type="text"
                                id="customer-name"
                                name="name"
                                required
                                maxLength={50}
                                placeholder="مثال: علی احمدی"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                            />
                        </div>

                        <div className="form-group">
                            <label htmlFor="customer-phone">شماره موبایل:</label>
                            <input
                                ref={phoneInputRef}
                                type="tel"
                                id="customer-phone"
                                name="phone"
                                required
                                maxLength={11}
                                pattern="09[0-9]{9}"
                                title="شماره موبایل باید ۱۱ رقم بوده و با ۰۹ شروع شود (مثال: 09123456789)"
                                placeholder="مثال: 09123456789"
                                dir="ltr"
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                            />
                        </div>

                        <div className="form-group">
                            <label htmlFor="service-select">نوع خدمت:</label>
                            <select
                                id="service-select"
                                name="service_name"
                                required
                                value={serviceName}
                                onChange={(e) => setServiceName(e.target.value)}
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
                        </div>

                        <div className="form-group">
                            <label htmlFor="date-input">تاریخ و روز حضور:</label>
                            <div className="date-picker-card">
                                <input
                                    type="date"
                                    id="date-input"
                                    name="date"
                                    required
                                    min={todayStr}
                                    value={date}
                                    onChange={(e) => handleDateChange(e.target.value)}
                                />
                                <span className="date-picker-hint">📅 روز مورد نظر خود را انتخاب فرمایید</span>
                            </div>
                        </div>

                        <div className="form-group">
                            <label>ساعت‌های در دسترس (اسلات‌های ۳۰ دقیقه‌ای):</label>
                            <div ref={slotsRef}>
                                <SlotPicker
                                    status={slotsStatus}
                                    slots={slots}
                                    selectedTime={time}
                                    onSelect={setTime}
                                />
                            </div>
                            {time && (
                                <div id="selected-slot-preview" className="selected-slot-preview">
                                    ✓ ساعت انتخابی شما: <strong id="selected-slot-time">{toPersianDigits(time)}</strong>
                                </div>
                            )}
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
