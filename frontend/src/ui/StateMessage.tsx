import { Button } from './Button';

export type SkeletonVariant = 'cards' | 'rows' | 'slots' | 'form';

interface StateMessageProps {
    state: 'loading' | 'error' | 'empty';
    message: string;
    retryLabel?: string;
    onRetry?: () => void;
    emptyIcon?: string;
    skeletonVariant?: SkeletonVariant;
    id?: string;
}

function SkeletonLoader({ variant }: { variant: SkeletonVariant }) {
    if (variant === 'cards') {
        return (
            <div className="skeleton-grid-cards" aria-hidden="true">
                {[1, 2, 3, 4].map((item) => (
                    <div key={item} className="skeleton-card">
                        <div className="skeleton-box skeleton-line w-3/4 h-5" />
                        <div className="skeleton-box skeleton-line w-1/3 h-4 mt-3" />
                        <div className="flex justify-between items-center mt-5 pt-3 border-t border-[#f1f5f9]">
                            <div className="skeleton-box skeleton-line w-1/3 h-5" />
                            <div className="skeleton-box skeleton-line w-20 h-8 rounded-lg" />
                        </div>
                    </div>
                ))}
            </div>
        );
    }

    if (variant === 'slots') {
        return (
            <div className="skeleton-grid-slots" aria-hidden="true">
                {[1, 2, 3, 4, 5, 6, 7, 8].map((item) => (
                    <div key={item} className="skeleton-box skeleton-slot" />
                ))}
            </div>
        );
    }

    if (variant === 'rows') {
        return (
            <div className="skeleton-rows" aria-hidden="true">
                {[1, 2, 3, 4].map((item) => (
                    <div key={item} className="skeleton-row">
                        <div className="skeleton-box skeleton-line w-24 h-4" />
                        <div className="skeleton-box skeleton-line w-32 h-4" />
                        <div className="skeleton-box skeleton-line w-28 h-4 hidden sm:block" />
                        <div className="skeleton-box skeleton-line w-20 h-6 rounded-full" />
                    </div>
                ))}
            </div>
        );
    }

    return (
        <div className="skeleton-form" aria-hidden="true">
            <div className="skeleton-box skeleton-line w-1/2 h-5" />
            <div className="skeleton-box skeleton-line w-full h-11 mt-3" />
            <div className="skeleton-box skeleton-line w-full h-11 mt-3" />
        </div>
    );
}

export function StateMessage({
    state,
    message,
    retryLabel = 'دوباره تلاش کن',
    onRetry,
    emptyIcon = '📭',
    skeletonVariant,
    id,
}: StateMessageProps) {
    if (state === 'loading') {
        return (
            <div id={id} className="state-message state-loading-wrapper" aria-busy="true">
                {skeletonVariant ? (
                    <>
                        <SkeletonLoader variant={skeletonVariant} />
                        <p className="text-xs text-[#6b7a90] mt-3">{message}</p>
                    </>
                ) : (
                    <>
                        <div className="spinner" />
                        <p>{message}</p>
                    </>
                )}
            </div>
        );
    }

    if (state === 'error') {
        return (
            <div id={id} className="state-message error" role="alert">
                <span className="text-2xl block mb-2" aria-hidden="true">
                    ⚠️
                </span>
                <p className="text-[#991b1b] font-medium">{message}</p>
                {onRetry && (
                    <Button
                        type="button"
                        variant="secondary"
                        onClick={onRetry}
                        style={{ marginTop: '14px' }}
                    >
                        🔄 {retryLabel}
                    </Button>
                )}
            </div>
        );
    }

    return (
        <div id={id} className="state-message state-empty">
            <span style={{ fontSize: '2.2rem', display: 'block', marginBottom: '8px' }} aria-hidden="true">
                {emptyIcon}
            </span>
            <p className="text-[#475569] font-medium">{message}</p>
        </div>
    );
}
