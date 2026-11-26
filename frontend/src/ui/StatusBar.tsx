export type ServerConnectionState = 'loading' | 'success' | 'error';

interface StatusBarProps {
    status: ServerConnectionState;
    text: string;
}

export function StatusBar({ status, text }: StatusBarProps) {
    return (
        <div id="status-bar" className={`status-bar ${status}`}>
            <span className="status-indicator" />
            <span id="status-text">{text}</span>
        </div>
    );
}
