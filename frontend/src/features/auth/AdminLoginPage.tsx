import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { normalizeDigits } from '../../lib/formatters';
import { AlertBox, Button, Card, FieldError, Layout } from '../../ui';
import { useSettings } from '../settings/SettingsContext';
import { useAuth, type LoginError } from './AuthContext';

type LoginField = 'phone' | 'password';
type LoginFieldErrors = Partial<Record<LoginField, string>>;

const IR_PHONE_REGEX = /^09\d{9}$/;

export function AdminLoginPage() {
    const { shopName } = useSettings();
    const { isAuthenticated, isChecking, login } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();

    const fromPath =
        (location.state as { from?: { pathname?: string } } | null)?.from?.pathname ||
        '/admin/appointments';

    const [phone, setPhone] = useState('');
    const [password, setPassword] = useState('');
    const [fieldErrors, setFieldErrors] = useState<LoginFieldErrors>({});
    const [formError, setFormError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);

    const phoneInputRef = useRef<HTMLInputElement>(null);
    const passwordInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        document.title = `ورود به پنل مدیریت | ${shopName}`;
    }, [shopName]);

    if (!isChecking && isAuthenticated) {
        return <Navigate to={fromPath} replace />;
    }

    const validateField = (field: LoginField, rawPhone: string, rawPassword: string): string | undefined => {
        if (field === 'phone') {
            const normalized = normalizeDigits(rawPhone.trim());
            if (!normalized) return 'وارد کردن شماره موبایل الزامی است.';
            if (!IR_PHONE_REGEX.test(normalized)) {
                return 'شماره موبایل نامعتبر است. شماره باید ۱۱ رقم بوده و با ۰۹ شروع شود (مثال: 09123456789).';
            }
            return undefined;
        }
        if (!rawPassword.trim()) {
            return 'وارد کردن رمز عبور الزامی است.';
        }
        return undefined;
    };

    const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setFormError(null);

        const errors: LoginFieldErrors = {};
        const phoneErr = validateField('phone', phone, password);
        const passErr = validateField('password', phone, password);
        if (phoneErr) errors.phone = phoneErr;
        if (passErr) errors.password = passErr;

        if (Object.keys(errors).length > 0) {
            setFieldErrors(errors);
            if (errors.phone) phoneInputRef.current?.focus();
            else if (errors.password) passwordInputRef.current?.focus();
            return;
        }

        setFieldErrors({});
        setSubmitting(true);
        try {
            await login(phone, password);
            navigate(fromPath, { replace: true });
        } catch (err) {
            const loginErr = err as LoginError;
            const nextFieldErrors: LoginFieldErrors = {};
            if (loginErr.fieldErrors?.phone) nextFieldErrors.phone = loginErr.fieldErrors.phone;
            if (loginErr.fieldErrors?.password) nextFieldErrors.password = loginErr.fieldErrors.password;

            if (Object.keys(nextFieldErrors).length > 0) {
                setFieldErrors(nextFieldErrors);
            }
            if (loginErr.status !== 422 || Object.keys(nextFieldErrors).length === 0) {
                setFormError(`⚠️ ${loginErr.message || 'خطا در ورود به پنل مدیریت.'}`);
            }
        } finally {
            setSubmitting(false);
        }
    };

    const getInputClassName = (hasError: boolean) =>
        [
            'form-control w-full px-4 py-3 text-[0.95rem] bg-white border-[1.5px] rounded-[10px] text-[#14213D] outline-none transition-all duration-200',
            hasError ? 'input-error' : '',
        ]
            .filter(Boolean)
            .join(' ');

    return (
        <Layout
            subtitle="ورود امن به پنل مدیریت صاحب آرایشگاه"
            mode="inner"
            navLinks={[
                { to: '/', label: '← بازگشت به صفحه اصلی' },
                { to: '/booking', label: '+ ثبت نوبت جدید' },
            ]}
        >
            <Card
                variant="form"
                as="section"
                id="admin-login-section"
                style={{ maxWidth: '480px', margin: '0 auto 30px' }}
            >
                <div className="section-header">
                    <h2>ورود صاحب آرایشگاه</h2>
                    <p>برای مشاهده و مدیریت نوبت‌ها با شماره موبایل و رمز عبور وارد شوید.</p>
                </div>

                <AlertBox id="login-error" type="error" message={formError} />

                <form id="admin-login-form" noValidate onSubmit={handleSubmit}>
                    <div className="form-group">
                        <label htmlFor="admin-phone">شماره موبایل:</label>
                        <input
                            ref={phoneInputRef}
                            type="tel"
                            id="admin-phone"
                            name="phone"
                            maxLength={11}
                            dir="ltr"
                            placeholder="مثال: 09123456789"
                            className={getInputClassName(Boolean(fieldErrors.phone))}
                            aria-invalid={Boolean(fieldErrors.phone)}
                            value={phone}
                            onChange={(e) => {
                                const val = e.target.value;
                                setPhone(val);
                                if (fieldErrors.phone) {
                                    const err = validateField('phone', val, password);
                                    setFieldErrors((prev) => ({ ...prev, phone: err }));
                                }
                            }}
                            onBlur={() => {
                                const err = validateField('phone', phone, password);
                                setFieldErrors((prev) => ({ ...prev, phone: err }));
                            }}
                        />
                        <FieldError id="admin-phone-error" message={fieldErrors.phone} />
                    </div>

                    <div className="form-group">
                        <label htmlFor="admin-password">رمز عبور:</label>
                        <input
                            ref={passwordInputRef}
                            type="password"
                            id="admin-password"
                            name="password"
                            dir="ltr"
                            placeholder="رمز عبور پنل مدیریت"
                            className={getInputClassName(Boolean(fieldErrors.password))}
                            aria-invalid={Boolean(fieldErrors.password)}
                            value={password}
                            onChange={(e) => {
                                const val = e.target.value;
                                setPassword(val);
                                if (fieldErrors.password) {
                                    const err = validateField('password', phone, val);
                                    setFieldErrors((prev) => ({ ...prev, password: err }));
                                }
                            }}
                            onBlur={() => {
                                const err = validateField('password', phone, password);
                                setFieldErrors((prev) => ({ ...prev, password: err }));
                            }}
                        />
                        <FieldError id="admin-password-error" message={fieldErrors.password} />
                    </div>

                    <Button type="submit" block loading={submitting}>
                        <span>{submitting ? 'در حال ورود...' : 'ورود به پنل مدیریت'}</span>
                    </Button>
                </form>
            </Card>
        </Layout>
    );
}
