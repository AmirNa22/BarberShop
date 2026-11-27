import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useState,
    type ReactNode,
} from 'react';
import {
    clearAdminToken,
    extractApiErrors,
    getAdminToken,
    requestJson,
    setAdminToken,
    setUnauthorizedHandler,
    toFriendlyErrorMessage,
    type ApiErrorBody,
} from '../../lib/api';
import { normalizeDigits } from '../../lib/formatters';
import type { AdminUser, LoginResponse, MeResponse } from './types';

export interface LoginError extends Error {
    status?: number;
    fieldErrors?: Record<string, string>;
}

interface AuthContextValue {
    admin: AdminUser | null;
    isAuthenticated: boolean;
    isChecking: boolean;
    login: (phone: string, password: string) => Promise<void>;
    logout: () => void;
    updateAdmin: (nextAdmin: AdminUser) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [admin, setAdmin] = useState<AdminUser | null>(null);
    const [isChecking, setIsChecking] = useState<boolean>(() => Boolean(getAdminToken()));

    const logout = useCallback(() => {
        clearAdminToken();
        setAdmin(null);
    }, []);

    const updateAdmin = useCallback((nextAdmin: AdminUser) => {
        setAdmin(nextAdmin);
    }, []);

    useEffect(() => {
        setUnauthorizedHandler(() => {
            setAdmin(null);
        });
        return () => setUnauthorizedHandler(null);
    }, []);

    useEffect(() => {
        const token = getAdminToken();
        if (!token) {
            setIsChecking(false);
            return;
        }

        let cancelled = false;
        (async () => {
            try {
                const result = await requestJson<MeResponse>('/api/auth/me', {}, { auth: true });
                if (cancelled) return;
                if (result.ok && result.data?.admin) {
                    setAdmin(result.data.admin);
                } else {
                    clearAdminToken();
                    setAdmin(null);
                }
            } catch {
                if (cancelled) return;
                clearAdminToken();
                setAdmin(null);
            } finally {
                if (!cancelled) setIsChecking(false);
            }
        })();

        return () => {
            cancelled = true;
        };
    }, []);

    const login = useCallback(async (phone: string, password: string) => {
        const normalizedPhone = normalizeDigits(phone.trim());
        try {
            const result = await requestJson<LoginResponse & ApiErrorBody>('/api/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ phone: normalizedPhone, password }),
            });

            if (!result.ok || !result.data?.access_token) {
                const parsed = extractApiErrors(result.data, 'شماره موبایل یا رمز عبور اشتباه است.');
                const err = new Error(parsed.message) as LoginError;
                err.status = result.status;
                err.fieldErrors = parsed.fieldErrors;
                throw err;
            }

            setAdminToken(result.data.access_token);
            setAdmin(result.data.admin);
        } catch (err) {
            const existing = err as LoginError;
            if (existing?.status) {
                throw err;
            }
            throw new Error(toFriendlyErrorMessage(err, 'ورود به پنل مدیریت انجام نشد. لطفاً دوباره تلاش کنید.'));
        }
    }, []);

    return (
        <AuthContext.Provider
            value={{
                admin,
                isAuthenticated: Boolean(admin),
                isChecking,
                login,
                logout,
                updateAdmin,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth(): AuthContextValue {
    const ctx = useContext(AuthContext);
    if (!ctx) {
        throw new Error('useAuth باید درون AuthProvider استفاده شود.');
    }
    return ctx;
}
