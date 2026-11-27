import { Link } from 'react-router-dom';
import { formatPrice, toPersianDigits } from '../../lib/formatters';
import { Button, Card } from '../../ui';
import type { AppointmentSummary } from './types';

interface BookingConfirmationProps {
    appointment: AppointmentSummary;
    onBookAnother: () => void;
}

export function BookingConfirmation({ appointment, onBookAnother }: BookingConfirmationProps) {
    const trackingUrl = appointment.tracking_code
        ? `/track?phone=${encodeURIComponent(appointment.phone)}&code=${encodeURIComponent(appointment.tracking_code)}`
        : '/track';

    return (
        <Card variant="confirmation" as="section" id="confirmation-section">
            <div className="confirmation-header">
                <span className="confirmation-icon">🎉</span>
                <h2>نوبت شما با موفقیت ثبت شد!</h2>
                <p>لطفاً کد پیگیری ۶ رقمی زیر را برای مشاهده یا لغو نوبت نزد خود نگه دارید:</p>
            </div>

            {appointment.tracking_code && (
                <div className="tracking-code-highlight">
                    <span className="text-sm text-[#475569]">کد پیگیری ۶ رقمی شما:</span>
                    <strong id="summary-tracking-code" dir="ltr" className="tracking-code-value">
                        {appointment.tracking_code}
                    </strong>
                    <span className="text-xs text-[#64748b]">
                        (با شماره موبایل و این کد می‌توانید در صفحه «پیگیری نوبت» وضعیت رزرو خود را ببینید)
                    </span>
                </div>
            )}

            <div className="summary-box">
                <div className="summary-item">
                    <span className="summary-label">شناسه نوبت:</span>
                    <span id="summary-id" className="summary-value badge">
                        #{toPersianDigits(appointment.id)}
                    </span>
                </div>
                <div className="summary-item">
                    <span className="summary-label">نام مشتری:</span>
                    <span id="summary-name" className="summary-value" title={appointment.name}>
                        {appointment.name}
                    </span>
                </div>
                <div className="summary-item">
                    <span className="summary-label">شماره موبایل:</span>
                    <span id="summary-phone" className="summary-value" dir="ltr">
                        {appointment.phone}
                    </span>
                </div>
                <div className="summary-item">
                    <span className="summary-label">خدمات انتخاب‌شده:</span>
                    <span id="summary-service" className="summary-value" title={appointment.service_name}>
                        {appointment.service_name}
                    </span>
                </div>
                {appointment.duration !== undefined && (
                    <div className="summary-item">
                        <span className="summary-label">مدت کل نوبت:</span>
                        <span id="summary-duration" className="summary-value">
                            {toPersianDigits(appointment.duration)} دقیقه
                        </span>
                    </div>
                )}
                {appointment.total_price !== undefined && appointment.total_price > 0 && (
                    <div className="summary-item">
                        <span className="summary-label">هزینه کل:</span>
                        <span id="summary-price" className="summary-value">
                            {formatPrice(appointment.total_price)}
                        </span>
                    </div>
                )}
                <div className="summary-item">
                    <span className="summary-label">تاریخ رزرو:</span>
                    <span id="summary-date" className="summary-value">{appointment.date}</span>
                </div>
                <div className="summary-item">
                    <span className="summary-label">ساعت حضور:</span>
                    <span id="summary-time" className="summary-value highlight">
                        {appointment.end_time
                            ? `از ${toPersianDigits(appointment.time)} تا ${toPersianDigits(appointment.end_time)}`
                            : toPersianDigits(appointment.time)}
                    </span>
                </div>
            </div>

            <div className="confirmation-actions">
                <Link to={trackingUrl} className="btn btn-primary">
                    🔍 پیگیری یا لغو این نوبت
                </Link>
                <Button variant="secondary" onClick={onBookAnother}>
                    ثبت یک نوبت دیگر
                </Button>
                <Link to="/" className="btn btn-secondary">
                    بازگشت به صفحه اصلی
                </Link>
            </div>
        </Card>
    );
}
