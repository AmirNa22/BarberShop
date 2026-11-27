export interface SlotInfo {
    time: string;
    end_time?: string;
    available: boolean;
}

export interface WorkingHoursRange {
    start_time: string;
    end_time: string;
}

export interface SlotsResponse {
    date: string;
    is_closed?: boolean;
    closure_reason?: string | null;
    total_duration?: number;
    total_price?: number;
    working_hours?: WorkingHoursRange | null;
    slots: SlotInfo[];
}

export interface BookingPayload {
    name: string;
    phone: string;
    service_ids: number[];
    date: string;
    time: string;
}

export interface BookedServiceDetail {
    id: number;
    name: string;
    price: number;
    duration: number;
}

export interface AppointmentSummary {
    id: number;
    tracking_code?: string;
    name: string;
    phone: string;
    service_name: string;
    date: string;
    time: string;
    end_time?: string;
    duration?: number;
    total_price?: number;
    services?: BookedServiceDetail[];
    status: string;
}

export interface CreateAppointmentResponse {
    status: string;
    message?: string;
    appointment: AppointmentSummary;
}

export interface ApiErrorBody {
    status?: string;
    message?: string;
}
