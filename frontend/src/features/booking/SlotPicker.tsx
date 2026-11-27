import { toPersianDigits } from '../../lib/formatters';
import { StateMessage } from '../../ui';
import type { SlotsStatus } from './useAvailableSlots';
import type { SlotInfo } from './types';

interface SlotPickerProps {
    status: SlotsStatus;
    slots: SlotInfo[];
    totalDuration: number;
    closureReason?: string | null;
    errorMessage?: string | null;
    selectedTime: string;
    onSelect: (time: string) => void;
    onRetry?: () => void;
}

export function SlotPicker({
    status,
    slots,
    totalDuration,
    closureReason,
    errorMessage,
    selectedTime,
    onSelect,
    onRetry,
}: SlotPickerProps) {
    return (
        <div id="slots-container" className="slots-grid">
            {status === 'no-services' && (
                <StateMessage
                    state="empty"
                    emptyIcon="✂️"
                    message="ابتدا حداقل یک خدمت را انتخاب کنید تا زمان‌های متناسب با مدت‌زمان آن نمایش داده شود."
                />
            )}

            {status === 'no-date' && (
                <StateMessage
                    state="empty"
                    emptyIcon="📅"
                    message="ابتدا تاریخ حضور را انتخاب فرمایید."
                />
            )}

            {status === 'loading' && (
                <StateMessage
                    state="loading"
                    skeletonVariant="slots"
                    message="در حال محاسبه ساعت‌های آزاد بر اساس مدت خدمات..."
                />
            )}

            {status === 'closed' && (
                <StateMessage
                    state="empty"
                    emptyIcon="🚫"
                    message={`${closureReason || 'این روز تعطیل است.'} لطفاً تاریخ دیگری را انتخاب فرمایید.`}
                />
            )}

            {status === 'full' && (
                <StateMessage
                    state="empty"
                    emptyIcon="📭"
                    message={`متأسفانه در این تاریخ زمان خالی کافی برای مجموع مدت خدمات انتخاب‌شده (${toPersianDigits(totalDuration)} دقیقه) وجود ندارد. لطفاً تاریخ یا خدمات دیگری انتخاب فرمایید.`}
                />
            )}

            {status === 'error' && (
                <StateMessage
                    state="error"
                    message={errorMessage || 'برقراری ارتباط با سرور برای دریافت ساعت‌های آزاد ناموفق بود.'}
                    onRetry={onRetry}
                />
            )}

            {status === 'ready' &&
                slots.map((slot) => (
                    <button
                        key={slot.time}
                        type="button"
                        className={`slot-btn${selectedTime === slot.time ? ' selected' : ''}`}
                        data-time={slot.time}
                        onClick={() => onSelect(slot.time)}
                    >
                        <span className="slot-time">{toPersianDigits(slot.time)}</span>
                        <span className="slot-badge-free">
                            {slot.end_time ? `تا ${toPersianDigits(slot.end_time)}` : 'آزاد'}
                        </span>
                    </button>
                ))}
        </div>
    );
}
