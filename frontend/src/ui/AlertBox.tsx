interface AlertBoxProps {
    type?: 'success' | 'error';
    message: string | null;
    id?: string;
}

export function AlertBox({ type = 'error', message, id }: AlertBoxProps) {
    if (!message) return null;

    return (
        <div id={id} className={`alert-box alert-${type}`} role="alert">
            {message}
        </div>
    );
}
