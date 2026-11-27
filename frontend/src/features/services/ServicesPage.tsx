import { useCallback, useEffect, useRef, useState } from 'react';
import { extractApiErrors, requestJson, toFriendlyErrorMessage, type ApiErrorBody } from '../../lib/api';
import { Layout, StateMessage, StatusBar, type ServerConnectionState } from '../../ui';
import { useSettings } from '../settings/SettingsContext';
import { ServiceCard } from './ServiceCard';
import type { HealthResponse, ServiceItem } from './types';

export function ServicesPage() {
    const { shopName } = useSettings();
    const [serverStatus, setServerStatus] = useState<ServerConnectionState>('loading');
    const [statusText, setStatusText] = useState<string>('در حال بررسی اتصال به سرور...');

    const [services, setServices] = useState<ServiceItem[]>([]);
    const [servicesState, setServicesState] = useState<'loading' | 'error' | 'ready'>('loading');
    const [servicesErrorMsg, setServicesErrorMsg] = useState<string>(
        'دریافت فهرست خدمات از سرور انجام نشد. لطفاً دوباره تلاش کنید.'
    );

    // شمارنده درخواست: پاسخ درخواست‌های قدیمی‌تر نادیده گرفته می‌شود
    const statusRequestId = useRef(0);
    const servicesRequestId = useRef(0);

    const checkServerStatus = useCallback(async () => {
        const id = ++statusRequestId.current;
        setServerStatus('loading');
        setStatusText('در حال بررسی اتصال به سرور...');
        try {
            const result = await requestJson<HealthResponse>('/api/test');
            if (id !== statusRequestId.current) return;
            if (!result.ok) throw new Error('خطا در پاسخ سرور');
            setServerStatus('success');
            setStatusText(result.data?.message || 'ارتباط با سرور برقرار است');
        } catch {
            if (id !== statusRequestId.current) return;
            setServerStatus('error');
            setStatusText('اتصال به سرور برقرار نیست');
        }
    }, []);

    const loadServices = useCallback(async () => {
        const id = ++servicesRequestId.current;
        setServicesState('loading');
        try {
            const result = await requestJson<ServiceItem[] | ApiErrorBody>('/api/services');
            if (id !== servicesRequestId.current) return;
            if (!result.ok || !Array.isArray(result.data)) {
                if (result.status >= 500) {
                    setServicesErrorMsg('مشکل موقتی در سرور پیش آمده است. لطفاً کمی بعد دوباره تلاش کنید.');
                } else {
                    const parsed = extractApiErrors(
                        !Array.isArray(result.data) ? result.data : null,
                        'دریافت خدمات از سرور انجام نشد. لطفاً از روشن بودن سرور اطمینان حاصل کنید.'
                    );
                    setServicesErrorMsg(parsed.message);
                }
                setServicesState('error');
                return;
            }
            setServices(result.data);
            setServicesState('ready');
        } catch (err) {
            if (id !== servicesRequestId.current) return;
            setServicesErrorMsg(
                toFriendlyErrorMessage(
                    err,
                    'دریافت خدمات از سرور انجام نشد. لطفاً از روشن بودن سرور اطمینان حاصل کنید.'
                )
            );
            setServicesState('error');
        }
    }, []);

    useEffect(() => {
        document.title = `${shopName} | سامانه نوبت‌دهی آنلاین`;
        checkServerStatus();
        loadServices();
    }, [checkServerStatus, loadServices, shopName]);

    const handleRetry = () => {
        checkServerStatus();
        loadServices();
    };

    return (
        <Layout subtitle="خدمات تخصصی اصلاح و پیرایش آقایان" mode="home">
            <StatusBar status={serverStatus} text={statusText} />

            <section className="services-section">
                <div className="section-header">
                    <h2>لیست خدمات و تعرفه‌ها</h2>
                    <p>یکی از خدمات زیر را برای مشاهده و رزرو انتخاب کنید:</p>
                </div>

                {servicesState === 'loading' && (
                    <StateMessage
                        id="services-loading"
                        state="loading"
                        skeletonVariant="cards"
                        message="در حال بارگذاری خدمات..."
                    />
                )}

                {servicesState === 'error' && (
                    <StateMessage
                        id="services-error"
                        state="error"
                        message={servicesErrorMsg}
                        onRetry={handleRetry}
                    />
                )}

                {servicesState === 'ready' && services.length === 0 && (
                    <StateMessage
                        id="services-empty"
                        state="empty"
                        emptyIcon="✂️"
                        message="در حال حاضر هیچ خدمتی ثبت یا فعال نشده است."
                    />
                )}

                {servicesState === 'ready' && services.length > 0 && (
                    <div id="services-grid" className="services-grid">
                        {services.map((service) => (
                            <ServiceCard key={service.id} service={service} />
                        ))}
                    </div>
                )}
            </section>
        </Layout>
    );
}
