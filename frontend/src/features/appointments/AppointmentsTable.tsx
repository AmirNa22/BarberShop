import { StatusBadge } from '../../ui';
import type { AppointmentItem } from './types';

interface AppointmentsTableProps {
    appointments: AppointmentItem[];
    cancellingId: number | null;
    onCancelClick: (appointment: AppointmentItem) => void;
}

export function AppointmentsTable({
    appointments,
    cancellingId,
    onCancelClick,
}: AppointmentsTableProps) {
    return (
        <div id="table-container" className="table-responsive">
            <table className="appointments-table">
                <thead>
                    <tr>
                        <th>ساعت</th>
                        <th>نام مشتری</th>
                        <th>شماره موبایل</th>
                        <th>نوع خدمت</th>
                        <th>وضعیت</th>
                        <th>عملیات</th>
                    </tr>
                </thead>
                <tbody id="appointments-tbody">
                    {appointments.map((apt) => {
                        const isActive = apt.status === 'active';
                        const isCancelling = cancellingId === apt.id;
                        return (
                            <tr key={apt.id}>
                                <td>
                                    <span className="time-cell">{apt.time}</span>
                                </td>
                                <td className="customer-name-cell">
                                    <strong>{apt.name}</strong>
                                </td>
                                <td>
                                    <span dir="ltr">{apt.phone}</span>
                                </td>
                                <td>{apt.service_name}</td>
                                <td>
                                    <StatusBadge status={apt.status} />
                                </td>
                                <td>
                                    {isActive ? (
                                        <button
                                            type="button"
                                            className="btn-cancel"
                                            disabled={isCancelling}
                                            onClick={() => onCancelClick(apt)}
                                        >
                                            {isCancelling ? 'در حال لغو...' : '✕ لغو نوبت'}
                                        </button>
                                    ) : (
                                        <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                                            -
                                        </span>
                                    )}
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}
