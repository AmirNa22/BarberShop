import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppointmentsPage } from './features/appointments/AppointmentsPage';
import { AdminLoginPage } from './features/auth/AdminLoginPage';
import { AuthProvider } from './features/auth/AuthContext';
import { ProtectedRoute } from './features/auth/ProtectedRoute';
import { BookingPage } from './features/booking/BookingPage';
import { AdminServicesPage } from './features/services/AdminServicesPage';
import { ServicesPage } from './features/services/ServicesPage';
import { TrackAppointmentPage } from './features/tracking/TrackAppointmentPage';
import { AdminWorkingHoursPage } from './features/working-hours/AdminWorkingHoursPage';
import { ErrorBoundary } from './ui';

export default function App() {
    return (
        <ErrorBoundary>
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
                            <Route path="/admin/services" element={<AdminServicesPage />} />
                            <Route path="/admin/working-hours" element={<AdminWorkingHoursPage />} />
                            <Route path="/appointments" element={<Navigate to="/admin/appointments" replace />} />
                            <Route path="/appointments.html" element={<Navigate to="/admin/appointments" replace />} />
                        </Route>
                    </Routes>
                </BrowserRouter>
            </AuthProvider>
        </ErrorBoundary>
    );
}
