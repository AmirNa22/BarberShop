import { useEffect, useState } from 'react';
import { requestJson } from '../../lib/api';
import type { SlotInfo, SlotsResponse } from './types';

export type SlotsStatus = 'no-date' | 'loading' | 'ready' | 'closed' | 'full' | 'fallback';

/**
 * دریافت وضعیت اسلات‌های یک تاریخ از سرور با در نظر گرفتن تعطیلی روز و مرخصی‌ها.
 */
export function useAvailableSlots(date: string, refreshKey: number) {
    const [slots, setSlots] = useState<SlotInfo[]>([]);
    const [status, setStatus] = useState<SlotsStatus>('loading');
    const [closureReason, setClosureReason] = useState<string | null>(null);

    useEffect(() => {
        if (!date) {
            setSlots([]);
            setClosureReason(null);
            setStatus('no-date');
            return;
        }

        let cancelled = false;
        setStatus('loading');
        setClosureReason(null);

        (async () => {
            try {
                const result = await requestJson<SlotsResponse>(
                    `/api/available-slots?date=${encodeURIComponent(date)}`
                );
                if (cancelled) return;
                if (!result.ok || !result.data) throw new Error('خطا در دریافت وضعیت اسلات‌ها');

                if (result.data.is_closed) {
                    setSlots([]);
                    setClosureReason(result.data.closure_reason || 'این روز تعطیل است.');
                    setStatus('closed');
                    return;
                }

                setSlots(result.data.slots);
                const availableCount = result.data.slots.filter((s) => s.available).length;
                setStatus(availableCount === 0 ? 'full' : 'ready');
            } catch {
                if (cancelled) return;
                setSlots([]);
                setClosureReason(null);
                setStatus('fallback');
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [date, refreshKey]);

    return { slots, status, closureReason };
}
