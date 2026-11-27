export interface SlotInfo {
    time: string;
    available: boolean;
}

export interface SlotsResponse {
    date: string;
    is_closed?: boolean;
    closure_reason?: string | null;
    slots: SlotInfo[];
}

export interface BookingPayload {
    name: string;
    phone: string;
    service_name: string;
    date: string;
    time: string;
}

export interface AppointmentSummary {
    id: number;
    name: string;
    phone: string;
    service_name: string;
    date: string;
    time: string;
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
