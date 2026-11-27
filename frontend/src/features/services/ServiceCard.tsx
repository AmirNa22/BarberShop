import { Link } from 'react-router-dom';
import { formatPrice, toPersianDigits } from '../../lib/formatters';
import { Card } from '../../ui';
import type { ServiceItem } from './types';

interface ServiceCardProps {
    service: ServiceItem;
}

export function ServiceCard({ service }: ServiceCardProps) {
    return (
        <Card variant="service">
            <div className="service-card-top min-w-0">
                <h3 className="service-name text-clamp-2" title={service.name}>
                    {service.name}
                </h3>
                <span className="service-duration">
                    ⏱ {toPersianDigits(service.duration)} دقیقه
                </span>
            </div>
            <div className="service-card-bottom">
                <div>
                    <span className="service-price-label">هزینه خدمت:</span>
                    <div className="service-price">{formatPrice(service.price)}</div>
                </div>
                <Link
                    to={`/booking?service=${encodeURIComponent(service.name)}`}
                    className="btn btn-sm btn-service-book"
                >
                    رزرو نوبت ←
                </Link>
            </div>
        </Card>
    );
}
