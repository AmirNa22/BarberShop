import { useEffect, useState } from 'react';
import { requestJson } from '../../lib/api';
import type { SlotInfo, SlotsResponse } from './types';

export type SlotsStatus = 'no-date' | 'loading' | 'ready' | 'full' | 'fallback';

/**
 * دریافت وضعیت اسلات‌های یک تاریخ از سرور.
 * refreshKey برای بارگذاری مجدد همان تاریخ (مثلاً پس از «ثبت یک نوبت دیگر») استفاده می‌شود.
 */
export function useAvailableSlots(date: string, refreshKey: number) {
    const [slots, setSlots] = useState<SlotInfo[]>([]);
    const [status, setStatus] = useState<SlotsStatus>('loading');

    useEffect(() => {
        if (!date) {
            setSlots([]);
            setStatus('no-date');
            return;
        }

        let cancelled = false;
        setStatus('loading');

        (async () => {
            try {
                const result = await requestJson<SlotsResponse>(
                    `/api/available-slots?date=${encodeURIComponent(date)}`
                );
                if (cancelled) return;
                if (!result.ok || !result.data) throw new Error('خطا در دریافت وضعیت اسلات‌ها');

                setSlots(result.data.slots);
                const availableCount = result.data.slots.filter((s) => s.available).length;
                setStatus(availableCount === 0 ? 'full' : 'ready');
            } catch {
                if (cancelled) return;
                setSlots([]);
                setStatus('fallback');
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [date, refreshKey]);

    return { slots, status };
}
