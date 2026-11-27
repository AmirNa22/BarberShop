export interface ServiceItem {
    id: number;
    name: string;
    price: number;
    duration: number;
    is_active: boolean;
}

export interface HealthResponse {
    status: string;
    message?: string;
}

export interface ServiceMutationResponse {
    status: string;
    message?: string;
    service?: ServiceItem;
    service_id?: number;
}
