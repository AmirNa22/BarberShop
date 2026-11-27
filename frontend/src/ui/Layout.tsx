import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useSettings } from '../features/settings/SettingsContext';

interface NavAction {
    to: string;
    label: string;
}

interface LayoutProps {
    subtitle: string;
    mode?: 'home' | 'inner';
    navLinks?: NavAction[];
    onLogout?: () => void;
    footerText?: string;
    footerSuffix?: string;
    children: ReactNode;
}

function getCurrentPersianYear(): string {
    try {
        return new Intl.DateTimeFormat('fa-IR-u-ca-persian', { year: 'numeric' }).format(new Date());
    } catch {
        return String(new Date().getFullYear());
    }
}

export function Layout({
    subtitle,
    mode = 'home',
    navLinks,
    onLogout,
    footerText,
    footerSuffix = 'سیستم نوبت‌دهی آنلاین',
    children,
}: LayoutProps) {
    const { shopName } = useSettings();
    const resolvedFooter = footerText || `© ${getCurrentPersianYear()} ${shopName} - ${footerSuffix}`;

    return (
        <div className="container">
            <header className="header">
                <div>
                    <div className="logo-area">
                        <span className="logo-icon">💈</span>
                        <h1>{shopName}</h1>
                    </div>
                    <p className="subtitle">{subtitle}</p>
                </div>

                {mode === 'home' ? (
                    <div className="header-cta">
                        <Link to="/booking" className="btn btn-primary btn-cta">
                            📅 رزرو آنلاین نوبت
                        </Link>
                        <Link to="/track" className="btn btn-secondary btn-cta">
                            🔍 پیگیری نوبت
                        </Link>
                        <Link to="/admin/appointments" className="btn btn-secondary btn-cta">
                            📋 پنل مدیریت (صاحب‌کار)
                        </Link>
                    </div>
                ) : (
                    navLinks && navLinks.length > 0 && (
                        <div className="header-nav" style={{ flexWrap: 'wrap' }}>
                            {navLinks.map((item, idx) => (
                                <Fragment key={item.to}>
                                    {idx > 0 && <span className="nav-divider">|</span>}
                                    <Link to={item.to} className="nav-link">
                                        {item.label}
                                    </Link>
                                </Fragment>
                            ))}
                            {onLogout && (
                                <>
                                    <span className="nav-divider">|</span>
                                    <button
                                        type="button"
                                        id="logout-btn"
                                        className="nav-link"
                                        style={{ cursor: 'pointer', background: 'rgba(255, 107, 91, 0.2)', border: 'none' }}
                                        onClick={onLogout}
                                    >
                                        🚪 خروج از پنل
                                    </button>
                                </>
                            )}
                        </div>
                    )
                )}
            </header>

            <main className="main-content">{children}</main>

            <footer className="footer">
                <p>{resolvedFooter}</p>
            </footer>
        </div>
    );
}
