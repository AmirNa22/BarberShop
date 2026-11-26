import type { ButtonHTMLAttributes, ReactNode } from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'service-book';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: ButtonVariant;
    size?: 'md' | 'sm';
    block?: boolean;
    loading?: boolean;
    children: ReactNode;
}

export function Button({
    variant = 'primary',
    size = 'md',
    block = false,
    loading = false,
    className = '',
    children,
    disabled,
    ...rest
}: ButtonProps) {
    const classes = [
        'btn',
        variant === 'primary' ? 'btn-primary' : '',
        variant === 'secondary' ? 'btn-secondary' : '',
        variant === 'service-book' ? 'btn-service-book' : '',
        size === 'sm' ? 'btn-sm' : '',
        block ? 'btn-block' : '',
        className,
    ]
        .filter(Boolean)
        .join(' ');

    return (
        <button className={classes} disabled={disabled || loading} {...rest}>
            {children}
            {loading && <span className="spinner-small" />}
        </button>
    );
}
