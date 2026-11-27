export interface WorkingDay {
    day_of_week: number;
    day_name: string;
    start_time: string;
    end_time: string;
    is_closed: boolean;
}

export interface AffectedAppointment {
    id: number;
    name: string;
    date: string;
    time: string;
    service_name: string;
}

export interface WorkingHoursSaveResponse {
    status: string;
    message?: string;
    days: WorkingDay[];
    affected_appointments_count: number;
    affected_appointments: AffectedAppointment[];
    warning: string | null;
}

export interface TimeOffItem {
    id: number;
    date: string;
    day_name: string;
    is_full_day: boolean;
    start_time: string | null;
    end_time: string | null;
    reason: string | null;
    created_at?: string;
}

export interface TimeOffCreateResponse {
    status: string;
    message?: string;
    time_off?: TimeOffItem;
    affected_appointments_count: number;
    affected_appointments: AffectedAppointment[];
    warning: string | null;
}
