import { useEffect, useState } from 'react';
import { extractApiErrors, requestJson, toFriendlyErrorMessage, type ApiErrorBody } from '../../lib/api';
import type { SlotInfo, SlotsResponse, WorkingHoursRange } from './types';

export type SlotsStatus =
    | 'no-services'
    | 'no-date'
    | 'loading'
    | 'ready'
    | 'closed'
    | 'full'
    | 'error';

/**
 * دریافت ساعت‌های شروع آزاد متناسب با مجموع مدت خدمات انتخاب‌شده، ساعات کاری، مرخصی و نوبت‌های فعال.
 */
export function useAvailableSlots(
    date: string,
    serviceIds: number[],
    refreshKey: number
) {
    const [slots, setSlots] = useState<SlotInfo[]>([]);
    const [status, setStatus] = useState<SlotsStatus>('no-services');
    const [closureReason, setClosureReason] = useState<string | null>(null);
    const [workingHours, setWorkingHours] = useState<WorkingHoursRange | null>(null);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    const serviceIdsKey = serviceIds.join(',');

    useEffect(() => {
        if (!serviceIdsKey) {
            setSlots([]);
            setClosureReason(null);
            setWorkingHours(null);
            setErrorMessage(null);
            setStatus('no-services');
            return;
        }

        if (!date) {
            setSlots([]);
            setClosureReason(null);
            setWorkingHours(null);
            setErrorMessage(null);
            setStatus('no-date');
            return;
        }

        let cancelled = false;
        setStatus('loading');
        setClosureReason(null);
        setErrorMessage(null);

        (async () => {
            try {
                const params = new URLSearchParams({
                    date,
                    service_ids: serviceIdsKey,
                });
                const result = await requestJson<SlotsResponse & ApiErrorBody>(
                    `/api/available-slots?${params.toString()}`
                );
                if (cancelled) return;
                if (!result.ok || !result.data) {
                    const parsed = extractApiErrors(result.data, 'دریافت ساعت‌های آزاد انجام نشد. لطفاً دوباره تلاش کنید.');
                    throw new Error(parsed.message);
                }

                setWorkingHours(result.data.working_hours ?? null);

                if (result.data.is_closed) {
                    setSlots([]);
                    setClosureReason(result.data.closure_reason || 'این روز تعطیل است.');
                    setStatus('closed');
                    return;
                }

                const availableSlots = (result.data.slots || []).filter((s) => s.available);
                setSlots(availableSlots);
                setStatus(availableSlots.length === 0 ? 'full' : 'ready');
            } catch (err) {
                if (cancelled) return;
                setSlots([]);
                setClosureReason(null);
                setWorkingHours(null);
                setErrorMessage(
                    toFriendlyErrorMessage(err, 'دریافت ساعت‌های آزاد از سرور انجام نشد. لطفاً دوباره تلاش کنید.')
                );
                setStatus('error');
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [date, serviceIdsKey, refreshKey]);

    return { slots, status, closureReason, workingHours, errorMessage };
}
