export interface AdminUser {
    id: number;
    phone: string;
}

export interface LoginResponse {
    status: string;
    access_token: string;
    token_type: string;
    admin: AdminUser;
}

export interface MeResponse {
    status: string;
    admin: AdminUser;
}
