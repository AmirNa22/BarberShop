interface StatusBadgeProps {
    status: 'active' | 'cancelled' | string;
}

export function StatusBadge({ status }: StatusBadgeProps) {
    const isActive = status === 'active';
    return (
        <span className={`badge-status ${isActive ? 'badge-active' : 'badge-cancelled'}`}>
            {isActive ? 'فعال' : 'لغو شده'}
        </span>
    );
}
