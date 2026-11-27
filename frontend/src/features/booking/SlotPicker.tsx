import { toPersianDigits } from '../../lib/formatters';
import { DEFAULT_SLOTS } from './constants';
import type { SlotsStatus } from './useAvailableSlots';
import type { SlotInfo } from './types';

interface SlotPickerProps {
    status: SlotsStatus;
    slots: SlotInfo[];
    closureReason?: string | null;
    selectedTime: string;
    onSelect: (time: string) => void;
}

export function SlotPicker({
    status,
    slots,
    closureReason,
    selectedTime,
    onSelect,
}: SlotPickerProps) {
    return (
        <div id="slots-container" className="slots-grid">
            {status === 'no-date' && (
                <div className="slots-empty-notice">ابتدا تاریخ را انتخاب فرمایید.</div>
            )}

            {status === 'loading' && (
                <div className="slots-loading">در حال بررسی ساعت‌های آزاد...</div>
            )}

            {status === 'closed' && (
                <div className="slots-empty-notice">
                    🚫 {closureReason || 'این روز تعطیل است.'} لطفاً تاریخ دیگری را انتخاب فرمایید.
                </div>
            )}

            {status === 'full' && (
                <div className="slots-empty-notice">
                    متأسفانه برای این تاریخ تمامی نوبت‌ها رزرو شده است. لطفاً تاریخ دیگری را انتخاب فرمایید.
                </div>
            )}

            {status === 'ready' &&
                slots.map((slot) =>
                    slot.available ? (
                        <button
                            key={slot.time}
                            type="button"
                            className={`slot-btn${selectedTime === slot.time ? ' selected' : ''}`}
                            data-time={slot.time}
                            onClick={() => onSelect(slot.time)}
                        >
                            <span className="slot-time">{toPersianDigits(slot.time)}</span>
                            <span className="slot-badge-free">آزاد</span>
                        </button>
                    ) : (
                        <button
                            key={slot.time}
                            type="button"
                            className="slot-btn disabled"
                            data-time={slot.time}
                            disabled
                        >
                            <span className="slot-time">{toPersianDigits(slot.time)}</span>
                            <span className="slot-badge-taken">پر شده</span>
                        </button>
                    )
                )}

            {status === 'fallback' &&
                DEFAULT_SLOTS.map((time) => (
                    <button
                        key={time}
                        type="button"
                        className={`slot-btn${selectedTime === time ? ' selected' : ''}`}
                        data-time={time}
                        onClick={() => onSelect(time)}
                    >
                        <span className="slot-time">{toPersianDigits(time)}</span>
                        <span className="slot-badge-free">انتخاب</span>
                    </button>
                ))}
        </div>
    );
}
