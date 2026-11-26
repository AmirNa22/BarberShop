export interface ServiceItem {
    id: number;
    name: string;
    price: number;
    duration: number;
}

export interface HealthResponse {
    status: string;
    message?: string;
}
