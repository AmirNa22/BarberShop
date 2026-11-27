import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
    extractApiErrors,
    requestJson,
    toFriendlyErrorMessage,
    type ApiErrorBody,
} from '../../lib/api';
import { normalizeDigits } from '../../lib/formatters';
import { AlertBox, Button, Card, FieldError, Layout, StateMessage } from '../../ui';
import { useAuth } from '../auth/AuthContext';
import { ServicesSettingsPanel } from './ServicesSettingsPanel';
import { useSettings } from './SettingsContext';
import { WorkingHoursSettingsPanel } from './WorkingHoursSettingsPanel';
import type {
    PublicSettings,
    UpdateAdminAccountResponse,
    UpdateSettingsResponse,
} from './types';

type SettingsTab = 'general' | 'working-hours' | 'services' | 'account';

const TABS: { id: SettingsTab; label: string }[] = [
    { id: 'general', label: '🏪 تنظیمات عمومی و قوانین' },
    { id: 'working-hours', label: '⏰ ساعت کاری، تعطیلی و مرخصی' },
    { id: 'services', label: '✂️ مدیریت خدمات' },
    { id: 'account', label: '🔐 موبایل و رمز ورود' },
];

const IR_PHONE_REGEX = /^09\d{9}$/;

function isValidTab(value: string | null): value is SettingsTab {
    return value === 'general' || value === 'working-hours' || value === 'services' || value === 'account';
}

export function AdminSettingsPage() {
    const [searchParams, setSearchParams] = useSearchParams();
    const initialTab = searchParams.get('tab');
    const [activeTab, setActiveTab] = useState<SettingsTab>(isValidTab(initialTab) ? initialTab : 'general');

    const { admin, logout, updateAdmin } = useAuth();
    const { shopName, applySettings } = useSettings();

    const [loadingGeneral, setLoadingGeneral] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    // تنظیمات عمومی
    const [formShopName, setFormShopName] = useState('');
    const [deadlineHours, setDeadlineHours] = useState('2');
    const [generalErrors, setGeneralErrors] = useState<Record<string, string>>({});
    const [savingGeneral, setSavingGeneral] = useState(false);

    // حساب ورود مدیر
    const [adminPhone, setAdminPhone] = useState(admin?.phone || '');
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [accountErrors, setAccountErrors] = useState<Record<string, string>>({});
    const [savingAccount, setSavingAccount] = useState(false);

    const [alert, setAlert] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

    const showAlert = useCallback((message: string, type: 'success' | 'error' = 'success') => {
        setAlert({ type, message });
    }, []);

    const clearAlert = useCallback(() => {
        setAlert(null);
    }, []);

    useEffect(() => {
        document.title = `تنظیمات سامانه | ${shopName}`;
    }, [shopName]);

    useEffect(() => {
        if (admin?.phone) {
            setAdminPhone(admin.phone);
        }
    }, [admin?.phone]);

    const fetchGeneralSettings = useCallback(async () => {
        setLoadingGeneral(true);
        setLoadError(null);
        try {
            const res = await requestJson<PublicSettings & ApiErrorBody>(
                '/api/admin/settings',
                {},
                { auth: true }
            );
            if (!res.ok || !res.data) {
                throw new Error(res.data?.message || 'خطا در دریافت تنظیمات از سرور');
            }
            setFormShopName(res.data.shop_name);
            setDeadlineHours(String(res.data.cancellation_deadline_hours));
        } catch (err) {
            setLoadError(
                toFriendlyErrorMessage(err, 'دریافت تنظیمات از سرور انجام نشد. لطفاً دوباره تلاش کنید.')
            );
        } finally {
            setLoadingGeneral(false);
        }
    }, []);

    useEffect(() => {
        fetchGeneralSettings();
    }, [fetchGeneralSettings]);

    const handleTabSwitch = (tab: SettingsTab) => {
        setActiveTab(tab);
        clearAlert();
        setSearchParams(tab === 'general' ? {} : { tab }, { replace: true });
    };

    const handleSaveGeneral = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        clearAlert();

        const cleanName = formShopName.trim().replace(/\s+/g, ' ');
        const cleanHoursStr = normalizeDigits(deadlineHours.trim());
        const errs: Record<string, string> = {};

        if (!cleanName || cleanName.length < 2) {
            errs.shop_name = 'نام آرایشگاه باید حداقل ۲ کاراکتر باشد.';
        } else if (cleanName.length > 80) {
            errs.shop_name = 'نام آرایشگاه نباید بیشتر از ۸۰ کاراکتر باشد.';
        }

        const parsedHours = Number(cleanHoursStr);
        if (cleanHoursStr === '' || !Number.isInteger(parsedHours) || parsedHours < 0 || parsedHours > 72) {
            errs.cancellation_deadline_hours = 'مهلت لغو نوبت باید عددی صحیح بین ۰ تا ۷۲ ساعت باشد.';
        }

        if (Object.keys(errs).length > 0) {
            setGeneralErrors(errs);
            return;
        }

        setGeneralErrors({});
        setSavingGeneral(true);
        try {
            const result = await requestJson<UpdateSettingsResponse & ApiErrorBody>(
                '/api/admin/settings',
                {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        shop_name: cleanName,
                        cancellation_deadline_hours: parsedHours,
                    }),
                },
                { auth: true }
            );

            if (!result.ok || !result.data?.settings) {
                const parsed = extractApiErrors(result.data, 'خطا در ذخیره تنظیمات عمومی');
                setGeneralErrors(parsed.fieldErrors);
                showAlert(`⚠️ ${parsed.message}`, 'error');
                return;
            }

            applySettings(result.data.settings);
            setFormShopName(result.data.settings.shop_name);
            setDeadlineHours(String(result.data.settings.cancellation_deadline_hours));
            showAlert(`✅ ${result.data.message || 'تنظیمات عمومی با موفقیت ذخیره شد.'}`, 'success');
        } catch (err) {
            showAlert(
                `⚠️ ${toFriendlyErrorMessage(err, 'ذخیره تنظیمات عمومی انجام نشد. لطفاً دوباره تلاش کنید.')}`,
                'error'
            );
        } finally {
            setSavingGeneral(false);
        }
    };

    const handleSaveAccount = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        clearAlert();

        const cleanPhone = normalizeDigits(adminPhone.trim());
        const errs: Record<string, string> = {};

        if (!IR_PHONE_REGEX.test(cleanPhone)) {
            errs.phone = 'شماره موبایل باید ۱۱ رقم بوده و با ۰۹ شروع شود.';
        }
        if (!currentPassword.trim()) {
            errs.current_password = 'وارد کردن رمز عبور فعلی الزامی است.';
        }
        if (newPassword) {
            if (!newPassword.trim()) {
                errs.new_password = 'رمز عبور جدید نمی‌تواند فقط شامل فاصله باشد.';
            } else if (newPassword.length < 6) {
                errs.new_password = 'رمز عبور جدید باید حداقل ۶ کاراکتر باشد.';
            } else if (newPassword !== confirmPassword) {
                errs.confirm_password = 'تکرار رمز عبور جدید با رمز جدید مطابقت ندارد.';
            }
        } else if (confirmPassword) {
            errs.new_password = 'لطفاً رمز عبور جدید را وارد کنید.';
        }

        if (Object.keys(errs).length > 0) {
            setAccountErrors(errs);
            return;
        }

        setAccountErrors({});
        setSavingAccount(true);
        try {
            const result = await requestJson<UpdateAdminAccountResponse & ApiErrorBody>(
                '/api/admin/account',
                {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        phone: cleanPhone,
                        current_password: currentPassword,
                        new_password: newPassword || null,
                    }),
                },
                { auth: true }
            );

            if (!result.ok || !result.data?.admin) {
                const parsed = extractApiErrors(result.data, 'خطا در به‌روزرسانی اطلاعات ورود');
                setAccountErrors(parsed.fieldErrors);
                showAlert(`⚠️ ${parsed.message}`, 'error');
                return;
            }

            updateAdmin(result.data.admin);
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');
            showAlert(`✅ ${result.data.message || 'مشخصات حساب مدیر با موفقیت به‌روزرسانی شد.'}`, 'success');
        } catch (err) {
            showAlert(
                `⚠️ ${toFriendlyErrorMessage(err, 'تغییر مشخصات حساب مدیر انجام نشد. لطفاً دوباره تلاش کنید.')}`,
                'error'
            );
        } finally {
            setSavingAccount(false);
        }
    };

    return (
        <Layout
            subtitle="تنظیمات یکپارچه آرایشگاه: عمومی، ساعات کاری، خدمات و امنیت ورود"
            mode="inner"
            navLinks={[
                { to: '/', label: '← صفحه اصلی' },
                { to: '/admin/appointments', label: '📋 مدیریت نوبت‌ها' },
                { to: '/booking', label: '+ ثبت نوبت' },
            ]}
            onLogout={logout}
            footerSuffix="تنظیمات پنل مدیریت"
        >
            <nav className="settings-tabs" aria-label="بخش‌های تنظیمات">
                {TABS.map((tab) => (
                    <button
                        key={tab.id}
                        type="button"
                        id={`settings-tab-${tab.id}`}
                        className={`settings-tab-btn${activeTab === tab.id ? ' active' : ''}`}
                        onClick={() => handleTabSwitch(tab.id)}
                    >
                        {tab.label}
                    </button>
                ))}
            </nav>

            <AlertBox id="settings-alert" type={alert?.type ?? 'success'} message={alert?.message ?? null} />

            {activeTab === 'general' && (
                <>
                    {loadingGeneral && (
                        <Card variant="form" as="section">
                            <StateMessage
                                id="settings-loading"
                                state="loading"
                                skeletonVariant="form"
                                message="در حال بارگذاری تنظیمات..."
                            />
                        </Card>
                    )}

                    {!loadingGeneral && loadError && (
                        <Card variant="form" as="section">
                            <StateMessage
                                id="settings-error"
                                state="error"
                                message={loadError}
                                onRetry={fetchGeneralSettings}
                            />
                        </Card>
                    )}

                    {!loadingGeneral && !loadError && (
                        <Card variant="form" as="section" id="general-settings-section">
                            <div className="section-header" style={{ marginBottom: '20px' }}>
                                <h2>تنظیمات عمومی و قوانین مشتری</h2>
                                <p>نام نمایشی آرایشگاه و مهلت مجاز لغو نوبت توسط مشتریان (قانون R9) را تنظیم کنید.</p>
                            </div>

                            <form id="general-settings-form" noValidate onSubmit={handleSaveGeneral}>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="form-group">
                                        <label htmlFor="setting-shop-name">نام آرایشگاه:</label>
                                        <input
                                            type="text"
                                            id="setting-shop-name"
                                            maxLength={80}
                                            className={generalErrors.shop_name ? 'input-error' : undefined}
                                            value={formShopName}
                                            onChange={(e) => {
                                                setFormShopName(e.target.value);
                                                if (generalErrors.shop_name) {
                                                    setGeneralErrors((prev) => ({ ...prev, shop_name: '' }));
                                                }
                                            }}
                                        />
                                        <FieldError id="shop-name-error" message={generalErrors.shop_name} />
                                    </div>

                                    <div className="form-group">
                                        <label htmlFor="setting-deadline-hours">
                                            مهلت لغو نوبت توسط مشتری (ساعت پیش از شروع):
                                        </label>
                                        <input
                                            type="text"
                                            inputMode="numeric"
                                            id="setting-deadline-hours"
                                            dir="ltr"
                                            className={`form-control${generalErrors.cancellation_deadline_hours ? ' input-error' : ''}`}
                                            value={deadlineHours}
                                            onChange={(e) => {
                                                setDeadlineHours(e.target.value);
                                                if (generalErrors.cancellation_deadline_hours) {
                                                    setGeneralErrors((prev) => ({
                                                        ...prev,
                                                        cancellation_deadline_hours: '',
                                                    }));
                                                }
                                            }}
                                        />
                                        <FieldError
                                            id="deadline-hours-error"
                                            message={generalErrors.cancellation_deadline_hours}
                                        />
                                    </div>
                                </div>

                                <Button type="submit" id="save-general-settings-btn" loading={savingGeneral}>
                                    {savingGeneral ? 'در حال ذخیره...' : '💾 ذخیره تنظیمات عمومی'}
                                </Button>
                            </form>
                        </Card>
                    )}
                </>
            )}

            {activeTab === 'working-hours' && (
                <WorkingHoursSettingsPanel onAlert={showAlert} onClearAlert={clearAlert} />
            )}

            {activeTab === 'services' && (
                <ServicesSettingsPanel onAlert={showAlert} onClearAlert={clearAlert} />
            )}

            {activeTab === 'account' && (
                <Card variant="form" as="section" id="account-settings-section">
                    <div className="section-header" style={{ marginBottom: '20px' }}>
                        <h2>حساب کاربری و رمز ورود مدیر</h2>
                        <p>برای تغییر شماره موبایل یا رمز عبور، وارد کردن رمز عبور فعلی الزامی است.</p>
                    </div>

                    <form id="account-settings-form" noValidate onSubmit={handleSaveAccount}>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="form-group">
                                <label htmlFor="account-phone">شماره موبایل ورود مدیر:</label>
                                <input
                                    type="tel"
                                    id="account-phone"
                                    maxLength={11}
                                    dir="ltr"
                                    className={accountErrors.phone ? 'input-error' : undefined}
                                    value={adminPhone}
                                    onChange={(e) => {
                                        setAdminPhone(e.target.value);
                                        if (accountErrors.phone) {
                                            setAccountErrors((prev) => ({ ...prev, phone: '' }));
                                        }
                                    }}
                                />
                                <FieldError id="account-phone-error" message={accountErrors.phone} />
                            </div>

                            <div className="form-group">
                                <label htmlFor="account-current-password">رمز عبور فعلی (اجباری):</label>
                                <input
                                    type="password"
                                    id="account-current-password"
                                    dir="ltr"
                                    placeholder="رمز عبور فعلی خود را وارد کنید"
                                    className={accountErrors.current_password ? 'input-error' : undefined}
                                    value={currentPassword}
                                    onChange={(e) => {
                                        setCurrentPassword(e.target.value);
                                        if (accountErrors.current_password) {
                                            setAccountErrors((prev) => ({ ...prev, current_password: '' }));
                                        }
                                    }}
                                />
                                <FieldError
                                    id="current-password-error"
                                    message={accountErrors.current_password}
                                />
                            </div>

                            <div className="form-group">
                                <label htmlFor="account-new-password">رمز عبور جدید (اختیاری):</label>
                                <input
                                    type="password"
                                    id="account-new-password"
                                    dir="ltr"
                                    placeholder="حداقل ۶ کاراکتر (در صورت تغییر)"
                                    className={accountErrors.new_password ? 'input-error' : undefined}
                                    value={newPassword}
                                    onChange={(e) => {
                                        setNewPassword(e.target.value);
                                        if (accountErrors.new_password) {
                                            setAccountErrors((prev) => ({ ...prev, new_password: '' }));
                                        }
                                    }}
                                />
                                <FieldError id="new-password-error" message={accountErrors.new_password} />
                            </div>

                            <div className="form-group">
                                <label htmlFor="account-confirm-password">تکرار رمز عبور جدید:</label>
                                <input
                                    type="password"
                                    id="account-confirm-password"
                                    dir="ltr"
                                    placeholder="رمز عبور جدید را مجدداً وارد کنید"
                                    className={accountErrors.confirm_password ? 'input-error' : undefined}
                                    value={confirmPassword}
                                    onChange={(e) => {
                                        setConfirmPassword(e.target.value);
                                        if (accountErrors.confirm_password) {
                                            setAccountErrors((prev) => ({ ...prev, confirm_password: '' }));
                                        }
                                    }}
                                />
                                <FieldError
                                    id="confirm-password-error"
                                    message={accountErrors.confirm_password}
                                />
                            </div>
                        </div>

                        <Button type="submit" id="save-account-settings-btn" loading={savingAccount}>
                            {savingAccount ? 'در حال به‌روزرسانی...' : '🔐 به‌روزرسانی شماره و رمز ورود'}
                        </Button>
                    </form>
                </Card>
            )}
        </Layout>
    );
}
