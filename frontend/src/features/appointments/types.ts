export interface AppointmentItem {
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
    status: 'active' | 'cancelled' | string;
    created_at?: string;
}

export interface CancelAppointmentResponse {
    status: string;
    message?: string;
    appointment_id?: number;
    status_code?: string;
}
