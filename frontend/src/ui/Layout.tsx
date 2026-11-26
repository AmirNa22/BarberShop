import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

interface NavAction {
    to: string;
    label: string;
}

interface LayoutProps {
    subtitle: string;
    mode?: 'home' | 'inner';
    navLinks?: [NavAction, NavAction];
    footerText?: string;
    children: ReactNode;
}

export function Layout({
    subtitle,
    mode = 'home',
    navLinks,
    footerText = '© ۱۴۰۳ Amir Style Studio - سیستم نوبت‌دهی محلی',
    children,
}: LayoutProps) {
    return (
        <div className="container">
            <header className="header">
                <div>
                    <div className="logo-area">
                        <span className="logo-icon">💈</span>
                        <h1>Amir Style Studio</h1>
                    </div>
                    <p className="subtitle">{subtitle}</p>
                </div>

                {mode === 'home' ? (
                    <div className="header-cta">
                        <Link to="/booking" className="btn btn-primary btn-cta">
                            📅 رزرو آنلاین نوبت
                        </Link>
                        <Link to="/appointments" className="btn btn-secondary btn-cta">
                            📋 لیست نوبت‌ها (صاحب‌کار)
                        </Link>
                    </div>
                ) : (
                    navLinks && (
                        <div className="header-nav">
                            <Link to={navLinks[0].to} className="nav-link">
                                {navLinks[0].label}
                            </Link>
                            <span className="nav-divider">|</span>
                            <Link to={navLinks[1].to} className="nav-link">
                                {navLinks[1].label}
                            </Link>
                        </div>
                    )
                )}
            </header>

            <main className="main-content">{children}</main>

            <footer className="footer">
                <p>{footerText}</p>
            </footer>
        </div>
    );
}
