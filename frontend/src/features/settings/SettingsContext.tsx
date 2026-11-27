import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useState,
    type ReactNode,
} from 'react';
import { requestJson } from '../../lib/api';
import type { PublicSettings } from './types';

interface SettingsContextValue {
    shopName: string;
    cancellationDeadlineHours: number;
    loaded: boolean;
    refreshSettings: () => Promise<void>;
    applySettings: (next: PublicSettings) => void;
}

const DEFAULT_FALLBACK_SETTINGS: PublicSettings = {
    shop_name: 'سامانه نوبت‌دهی آرایشگاه',
    cancellation_deadline_hours: 2,
};

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
    const [settings, setSettings] = useState<PublicSettings>(DEFAULT_FALLBACK_SETTINGS);
    const [loaded, setLoaded] = useState(false);

    const refreshSettings = useCallback(async () => {
        try {
            const result = await requestJson<PublicSettings>('/api/settings/public');
            if (result.ok && result.data?.shop_name) {
                setSettings({
                    shop_name: result.data.shop_name,
                    cancellation_deadline_hours: Number(result.data.cancellation_deadline_hours ?? 2),
                });
            }
        } catch {
            // حفظ مقدار جایگزین بدون کرش در صورت قطعی سرور
        } finally {
            setLoaded(true);
        }
    }, []);

    useEffect(() => {
        refreshSettings();
    }, [refreshSettings]);

    const applySettings = useCallback((next: PublicSettings) => {
        setSettings(next);
        setLoaded(true);
    }, []);

    return (
        <SettingsContext.Provider
            value={{
                shopName: settings.shop_name,
                cancellationDeadlineHours: settings.cancellation_deadline_hours,
                loaded,
                refreshSettings,
                applySettings,
            }}
        >
            {children}
        </SettingsContext.Provider>
    );
}

export function useSettings(): SettingsContextValue {
    const ctx = useContext(SettingsContext);
    if (!ctx) {
        throw new Error('useSettings باید درون SettingsProvider استفاده شود.');
    }
    return ctx;
}
