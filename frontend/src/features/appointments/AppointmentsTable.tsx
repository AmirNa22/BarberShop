import { formatPrice, toPersianDigits } from '../../lib/formatters';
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
                        <th>بازه زمانی</th>
                        <th>کد پیگیری</th>
                        <th>نام مشتری</th>
                        <th>شماره موبایل</th>
                        <th>خدمات</th>
                        <th>مدت / مبلغ</th>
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
                                    <span className="time-cell">
                                        {apt.end_time
                                            ? `${apt.time} - ${apt.end_time}`
                                            : apt.time}
                                    </span>
                                </td>
                                <td>
                                    <span dir="ltr" className="text-xs font-mono font-bold text-[#14213D]">
                                        {apt.tracking_code || '-'}
                                    </span>
                                </td>
                                <td className="customer-name-cell">
                                    <strong className="cell-truncate" title={apt.name}>
                                        {apt.name}
                                    </strong>
                                </td>
                                <td>
                                    <span dir="ltr">{apt.phone}</span>
                                </td>
                                <td>
                                    <span className="cell-truncate" title={apt.service_name}>
                                        {apt.service_name}
                                    </span>
                                </td>
                                <td>
                                    <div className="text-xs text-[#475569]">
                                        {apt.duration ? `${toPersianDigits(apt.duration)} دقیقه` : '۳۰ دقیقه'}
                                        {apt.total_price && apt.total_price > 0
                                            ? ` · ${formatPrice(apt.total_price)}`
                                            : ''}
                                    </div>
                                </td>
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
