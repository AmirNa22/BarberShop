import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppointmentsPage } from './features/appointments/AppointmentsPage';
import { BookingPage } from './features/booking/BookingPage';
import { ServicesPage } from './features/services/ServicesPage';

export default function App() {
    return (
        <BrowserRouter>
            <Routes>
                <Route path="/" element={<ServicesPage />} />
                <Route path="/index.html" element={<Navigate to="/" replace />} />
                <Route path="/booking" element={<BookingPage />} />
                <Route path="/booking.html" element={<Navigate to="/booking" replace />} />
                <Route path="/appointments" element={<AppointmentsPage />} />
                <Route path="/appointments.html" element={<Navigate to="/appointments" replace />} />
            </Routes>
        </BrowserRouter>
    );
}
