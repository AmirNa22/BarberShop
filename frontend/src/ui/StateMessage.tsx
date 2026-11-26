import { Button } from './Button';

interface StateMessageProps {
    state: 'loading' | 'error' | 'empty';
    message: string;
    retryLabel?: string;
    onRetry?: () => void;
    emptyIcon?: string;
    id?: string;
}

export function StateMessage({
    state,
    message,
    retryLabel = 'تلاش مجدد',
    onRetry,
    emptyIcon = '📭',
    id,
}: StateMessageProps) {
    if (state === 'loading') {
        return (
            <div id={id} className="state-message">
                <div className="spinner" />
                <p>{message}</p>
            </div>
        );
    }

    if (state === 'error') {
        return (
            <div id={id} className="state-message error">
                <p>{message}</p>
                {onRetry && (
                    <Button
                        variant="secondary"
                        onClick={onRetry}
                        style={{ marginTop: '12px' }}
                    >
                        {retryLabel}
                    </Button>
                )}
            </div>
        );
    }

    return (
        <div id={id} className="state-message">
            <span style={{ fontSize: '2rem', display: 'block', marginBottom: '8px' }}>
                {emptyIcon}
            </span>
            <p>{message}</p>
        </div>
    );
}
