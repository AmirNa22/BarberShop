import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Layout, StateMessage } from '../../ui';
import { useAuth } from './AuthContext';

export function ProtectedRoute() {
    const { isAuthenticated, isChecking } = useAuth();
    const location = useLocation();

    if (isChecking) {
        return (
            <Layout
                subtitle="پنل مدیریت و مشاهده نوبت‌های روزانه (ویژه صاحب‌کار)"
                mode="inner"
                navLinks={[
                    { to: '/', label: '← بازگشت به صفحه اصلی' },
                    { to: '/booking', label: '+ ثبت نوبت جدید' },
                ]}
            >
                <StateMessage
                    state="loading"
                    message="در حال بررسی اعتبار نشست مدیریت..."
                />
            </Layout>
        );
    }

    if (!isAuthenticated) {
        return <Navigate to="/admin/login" replace state={{ from: location }} />;
    }

    return <Outlet />;
}
