import { toPersianDigits } from '../../lib/formatters';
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
}

export function SlotPicker({
    status,
    slots,
    totalDuration,
    closureReason,
    errorMessage,
    selectedTime,
    onSelect,
}: SlotPickerProps) {
    return (
        <div id="slots-container" className="slots-grid">
            {status === 'no-services' && (
                <div className="slots-empty-notice">
                    ابتدا حداقل یک خدمت را انتخاب کنید تا زمان‌های متناسب با مدت‌زمان آن نمایش داده شود.
                </div>
            )}

            {status === 'no-date' && (
                <div className="slots-empty-notice">ابتدا تاریخ حضور را انتخاب فرمایید.</div>
            )}

            {status === 'loading' && (
                <div className="slots-loading">در حال محاسبه ساعت‌های آزاد بر اساس مدت خدمات...</div>
            )}

            {status === 'closed' && (
                <div className="slots-empty-notice">
                    🚫 {closureReason || 'این روز تعطیل است.'} لطفاً تاریخ دیگری را انتخاب فرمایید.
                </div>
            )}

            {status === 'full' && (
                <div className="slots-empty-notice">
                    متأسفانه در این تاریخ زمان خالی کافی برای مجموع مدت خدمات انتخاب‌شده ({toPersianDigits(totalDuration)} دقیقه) وجود ندارد. لطفاً تاریخ یا خدمات دیگری انتخاب فرمایید.
                </div>
            )}

            {status === 'error' && (
                <div className="slots-empty-notice text-[#c62828]">
                    ⚠️ {errorMessage || 'خطا در برقراری ارتباط با سرور برای دریافت ساعت‌های آزاد.'}
                </div>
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
