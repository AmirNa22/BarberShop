export interface PublicSettings {
    shop_name: string;
    cancellation_deadline_hours: number;
}

export interface UpdateSettingsResponse {
    status: string;
    message?: string;
    settings?: PublicSettings;
}

export interface UpdateAdminAccountResponse {
    status: string;
    message?: string;
    admin?: {
        id: number;
        phone: string;
    };
    password_changed?: boolean;
}
