import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppointmentsPage } from './features/appointments/AppointmentsPage';
import { AdminLoginPage } from './features/auth/AdminLoginPage';
import { AuthProvider } from './features/auth/AuthContext';
import { ProtectedRoute } from './features/auth/ProtectedRoute';
import { BookingPage } from './features/booking/BookingPage';
import { ServicesPage } from './features/services/ServicesPage';
import { AdminSettingsPage } from './features/settings/AdminSettingsPage';
import { SettingsProvider } from './features/settings/SettingsContext';
import { TrackAppointmentPage } from './features/tracking/TrackAppointmentPage';
import { ErrorBoundary } from './ui';

export default function App() {
    return (
        <ErrorBoundary>
            <SettingsProvider>
                <AuthProvider>
                    <BrowserRouter>
                        <Routes>
                            <Route path="/" element={<ServicesPage />} />
                            <Route path="/index.html" element={<Navigate to="/" replace />} />
                            <Route path="/booking" element={<BookingPage />} />
                            <Route path="/booking.html" element={<Navigate to="/booking" replace />} />
                            <Route path="/track" element={<TrackAppointmentPage />} />
                            <Route path="/admin/login" element={<AdminLoginPage />} />

                            <Route element={<ProtectedRoute />}>
                                <Route path="/admin" element={<Navigate to="/admin/appointments" replace />} />
                                <Route path="/admin/appointments" element={<AppointmentsPage />} />
                                <Route path="/admin/settings" element={<AdminSettingsPage />} />
                                <Route path="/appointments" element={<Navigate to="/admin/appointments" replace />} />
                                <Route path="/appointments.html" element={<Navigate to="/admin/appointments" replace />} />
                            </Route>
                        </Routes>
                    </BrowserRouter>
                </AuthProvider>
            </SettingsProvider>
        </ErrorBoundary>
    );
}
