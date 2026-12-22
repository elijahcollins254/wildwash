'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import RouteGuard from '@/components/RouteGuard';
import { client } from '@/lib/api/client';
import { ArrowLeft, CalendarDays, MapPin, Phone } from 'lucide-react';

type ScheduledOrderDetails = {
  order_code: string;
  title: string;
  customer: string;
  phone: string;
  location: string;
  building: string;
  street: string;
  location_latitude: number | null;
  location_longitude: number | null;
  date: string;
  time: string;
  reference: string;
  services: number[];
  service_details: Array<{ id: number; name: string; price: string | number }>;
  estimated_total: string | number;
};

function isScheduledOrderDetails(value: unknown): value is ScheduledOrderDetails {
  if (!value || typeof value !== 'object') return false;
  const order = value as Record<string, unknown>;
  return typeof order.order_code === 'string'
    && typeof order.title === 'string'
    && typeof order.customer === 'string'
    && typeof order.phone === 'string'
    && typeof order.location === 'string'
    && typeof order.building === 'string'
    && typeof order.street === 'string'
    && (typeof order.location_latitude === 'number' || order.location_latitude === null)
    && (typeof order.location_longitude === 'number' || order.location_longitude === null)
    && typeof order.date === 'string'
    && typeof order.time === 'string'
    && typeof order.reference === 'string'
    && Array.isArray(order.services)
    && order.services.every((id) => typeof id === 'number')
    && Array.isArray(order.service_details)
    && (typeof order.estimated_total === 'number' || typeof order.estimated_total === 'string');
}

function formatPrice(value: string | number): string {
  const amount = Number(value);
  return Number.isFinite(amount)
    ? `KES ${amount.toLocaleString('en-KE', { minimumFractionDigits: 2 })}`
    : 'Unavailable';
}

function ScheduleOrderDetailsPage() {
  const params = useParams<{ id: string }>();
  const [order, setOrder] = useState<ScheduledOrderDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    client.get(`/orders/scheduled/order/${encodeURIComponent(params.id)}/`)
      .then((payload: unknown) => {
        if (!isScheduledOrderDetails(payload)) {
          throw new Error('The schedule API returned invalid order details.');
        }
        if (active) setOrder(payload);
      })
      .catch((loadError: unknown) => {
        console.error('Unable to load scheduled order details.', loadError);
        if (active) {
          setError(loadError instanceof Error ? loadError.message : 'Unable to load order details.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [params.id]);

  const pinUrl = order && order.location_latitude !== null && order.location_longitude !== null
    ? `https://www.google.com/maps/search/?api=1&query=${order.location_latitude},${order.location_longitude}`
    : order && (order.location || order.building || order.street)
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        order.location || [order.building, order.street].filter(Boolean).join(', '),
      )}`
      : null;

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 dark:bg-slate-950 sm:px-6">
      <div className="mx-auto max-w-2xl">
        <Link href="/rider" className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-red-600 dark:text-slate-300">
          <ArrowLeft className="h-4 w-4" />
          Back to rider dashboard
        </Link>
        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
            Loading order…
          </div>
        ) : error ? (
          <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-5 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
            {error}
          </div>
        ) : order ? (
          <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <header className="border-b border-slate-100 p-6 dark:border-slate-800">
              <p className="text-sm font-semibold uppercase tracking-wide text-red-600 dark:text-red-400">{order.order_code}</p>
              <h1 className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{order.title}</h1>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                <CalendarDays className="mr-1 inline h-4 w-4" />
                {order.date} at {order.time}
              </p>
            </header>
            <div className="space-y-5 p-6">
              <section>
                <h2 className="font-semibold text-slate-900 dark:text-white">Customer</h2>
                <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{order.customer || 'Not provided'}</p>
                {order.phone && (
                  <a href={`tel:${order.phone}`} className="mt-2 inline-flex items-center gap-2 text-sm text-red-600 hover:underline dark:text-red-400">
                    <Phone className="h-4 w-4" />
                    {order.phone}
                  </a>
                )}
              </section>
              <section>
                <h2 className="font-semibold text-slate-900 dark:text-white">Location</h2>
                <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
                  {order.location || [order.building, order.street].filter(Boolean).join(', ') || 'No location provided'}
                </p>
                {pinUrl && (
                  <a href={pinUrl} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-2 text-sm font-semibold text-red-600 hover:underline dark:text-red-400">
                    <MapPin className="h-4 w-4" />
                    Open location pin
                  </a>
                )}
              </section>
              {order.service_details.length > 0 && (
                <section>
                  <h2 className="font-semibold text-slate-900 dark:text-white">Services</h2>
                  <ul className="mt-2 space-y-2">
                    {order.service_details.map((service) => (
                      <li key={service.id} className="flex justify-between gap-4 text-sm text-slate-700 dark:text-slate-300">
                        <span>{service.name}</span>
                        <span>{formatPrice(service.price)}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 border-t border-slate-100 pt-3 text-right text-sm font-semibold dark:border-slate-800">
                    Estimated total: {formatPrice(order.estimated_total)}
                  </p>
                </section>
              )}
              {order.reference && (
                <p className="text-sm text-slate-600 dark:text-slate-300">Reference: {order.reference}</p>
              )}
            </div>
          </article>
        ) : null}
      </div>
    </main>
  );
}

export default function ScheduleOrderPage() {
  return (
    <RouteGuard requireRider>
      <ScheduleOrderDetailsPage />
    </RouteGuard>
  );
}
