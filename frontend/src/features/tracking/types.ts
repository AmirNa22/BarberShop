import type { BookedServiceDetail } from '../booking/types';

export interface TrackedAppointment {
    id: number;
    tracking_code: string;
    name: string;
    phone: string;
    service_name: string;
    date: string;
    time: string;
    end_time: string;
    duration: number;
    total_price: number;
    services: BookedServiceDetail[];
    status: 'active' | 'cancelled' | string;
    can_cancel: boolean;
    cancel_disabled_reason: string | null;
    cancellation_deadline: string;
    cancellation_deadline_hours: number;
}

export interface TrackAppointmentResponse {
    status: string;
    message?: string;
    appointment?: TrackedAppointment;
}
