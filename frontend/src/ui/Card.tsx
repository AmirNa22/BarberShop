import type { HTMLAttributes, ReactNode } from 'react';

type CardVariant = 'form' | 'service' | 'confirmation' | 'filter';

interface CardProps extends HTMLAttributes<HTMLElement> {
    variant?: CardVariant;
    as?: 'div' | 'section';
    children: ReactNode;
}

const VARIANT_CLASS: Record<CardVariant, string> = {
    form: 'form-card',
    service: 'service-card',
    confirmation: 'confirmation-card',
    filter: 'filter-card',
};

export function Card({
    variant = 'form',
    as: Component = 'div',
    className = '',
    children,
    ...rest
}: CardProps) {
    const classes = [VARIANT_CLASS[variant], className].filter(Boolean).join(' ');
    return (
        <Component className={classes} {...rest}>
            {children}
        </Component>
    );
}
