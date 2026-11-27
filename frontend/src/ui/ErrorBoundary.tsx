import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from './Button';

interface ErrorBoundaryProps {
    children: ReactNode;
}

interface ErrorBoundaryState {
    hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
    constructor(props: ErrorBoundaryProps) {
        super(props);
        this.state = { hasError: false };
    }

    static getDerivedStateFromError(): ErrorBoundaryState {
        return { hasError: true };
    }

    componentDidCatch(error: Error, info: ErrorInfo) {
        console.error('Unhandled UI error:', error, info);
    }

    private handleReload = () => {
        window.location.reload();
    };

    private handleGoHome = () => {
        this.setState({ hasError: false });
        window.location.assign('/');
    };

    render() {
        if (this.state.hasError) {
            return (
                <div className="container">
                    <header className="header">
                        <div>
                            <div className="logo-area">
                                <span className="logo-icon">💈</span>
                                <h1>Amir Style Studio</h1>
                            </div>
                            <p className="subtitle">سامانه نوبت‌دهی آنلاین</p>
                        </div>
                    </header>

                    <main className="main-content" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <section className="form-card" style={{ maxWidth: '520px', width: '100%', textAlign: 'center' }}>
                            <span style={{ fontSize: '2.5rem', display: 'block', marginBottom: '12px' }}>
                                ⚠️
                            </span>
                            <h2 style={{ color: 'var(--color-navy)', fontSize: '1.35rem', fontWeight: 800, marginBottom: '10px' }}>
                                مشکل موقتی پیش آمده است
                            </h2>
                            <p style={{ color: 'var(--text-muted)', fontSize: '0.94rem', marginBottom: '24px' }}>
                                متأسفانه هنگام نمایش این صفحه خطای غیرمنتظره‌ای رخ داد. لطفاً صفحه را دوباره بارگذاری کنید یا به صفحه اصلی برگردید.
                            </p>
                            <div className="confirmation-actions">
                                <Button type="button" variant="primary" onClick={this.handleReload}>
                                    بارگذاری مجدد
                                </Button>
                                <Button type="button" variant="secondary" onClick={this.handleGoHome}>
                                    بازگشت به صفحه اصلی
                                </Button>
                            </div>
                        </section>
                    </main>

                    <footer className="footer">
                        <p>© ۱۴۰۳ Amir Style Studio - سیستم نوبت‌دهی محلی</p>
                    </footer>
                </div>
            );
        }

        return this.props.children;
    }
}
