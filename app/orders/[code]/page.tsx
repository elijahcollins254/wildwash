"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { getLatestActualPrice } from "@/lib/utils/orderPricing";

type StatusPoint = {
  key: string;
  label: string;
  subtitle?: string;
  timestamp?: string;
  done?: boolean;
};

type Order = {
  id?: number;
  code: string;
  createdAt?: string;
  user?: string;
  userName?: string;
  userEmail?: string;
  userPhone?: string;
  serviceLocation?: string;
  serviceName?: string;
  address?: string;
  pickupAddress?: string;
  dropoffAddress?: string;
  items: number;
  weightKg?: number;
  package: string;
  price: string;
  priceDisplay?: string | null;
  actual_price?: string | null; // price entered by staff
  status: string;
  eta?: string;
  deliveredAt?: string;
  rider?: { name: string; phone?: string };
  statusLog?: StatusPoint[];
  is_paid?: boolean;
  order_type?: string;
  payment_method?: string | null; // 'mpesa', 'bnpl', 'tradein', 'gift', etc.
  payment_summary?: {
    estimate_total: number | null;
    final_total: number | null;
    paid_amount: number;
    overpaid_amount: number;
    pending_amount: number;
    remaining_amount: number;
    payable_amount: number;
    paid_percent: number;
    price_finalized: boolean;
  };
};

type OrderParams = {
  code: string;
};

// Helper function to extract phone number from address
function extractPhoneFromAddress(address?: string): { cleanAddress: string; phone: string | null } {
  if (!address) return { cleanAddress: address ?? "", phone: null };
  
  // Match phone number patterns like +254718693484 or (contact: +254718693484)
  const phoneMatch = address.match(/\(?contact:\s*(\+?[\d\s\-]+)\)?/i);
  
  if (phoneMatch && phoneMatch[1]) {
    const phone = phoneMatch[1].trim();
    const cleanAddress = address.replace(/\s*\(?contact:\s*[\d\s\-\(\)]+\)?\s*$/i, "").trim();
    return { cleanAddress, phone };
  }
  
  return { cleanAddress: address, phone: null };
}

export default function OrderDetailsPage() {
  const params = useParams<OrderParams>();
  const router = useRouter();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const API_BASE = process.env.NEXT_PUBLIC_API_BASE || '';

  const handleProceedToCheckout = () => {
    router.push(`/checkout?order_id=${encodeURIComponent(order?.code ?? params.code)}`);
  };

  useEffect(() => {
    async function fetchOrder() {
      setLoading(true);
      setError(null);

      try {
        // Get auth token from wildwash_auth_state
        let token = null;
        if (typeof window !== 'undefined') {
          const authState = localStorage.getItem('wildwash_auth_state');
          if (authState) {
            try {
              const parsed = JSON.parse(authState);
              token = parsed?.token ?? parsed?.access ?? parsed?.key ?? null;
            } catch (e) {
              console.error('Error parsing auth state:', e);
            }
          }
        }

        const headers: Record<string, string> = { Accept: "application/json" };
        if (token) {
          headers["Authorization"] = `Token ${token}`;
        }

        const trackingUrl = `${API_BASE}/orders/${encodeURIComponent(params.code)}/track/`;
        const trackingResponse = await fetch(trackingUrl, {
          method: "GET",
          headers,
          credentials: 'same-origin',
        });

        let found: any;
        if (trackingResponse.ok) {
          found = await trackingResponse.json();
        } else if (trackingResponse.status === 404) {
          const response = await fetch(`${API_BASE}/orders?code=${encodeURIComponent(params.code)}`, {
            method: "GET",
            headers,
            credentials: 'same-origin',
          });
          if (!response.ok) throw new Error(`Server error ${response.status}`);
          const data = await response.json();
          found = data.results && Array.isArray(data.results)
            ? data.results[0]
            : Array.isArray(data) ? data[0] : data;
        } else {
          throw new Error(`Server error ${trackingResponse.status}`);
        }

        if (!found) {
          throw new Error("Order not found");
        }

        // normalize
        const { cleanAddress: cleanPickup, phone: pickupPhone } = extractPhoneFromAddress(found.pickup_address);
        const { cleanAddress: cleanDropoff } = extractPhoneFromAddress(found.dropoff_address);
        
        // Get actual price from staff input details
        const actualPriceNum = getLatestActualPrice(found.staff_input_details);
        
        // Get estimated price (always from package/calculation, not overridden by actual)
        const estimatedPrice = found.price_display ?? (found.total_price ? `KSh ${Number(found.total_price).toLocaleString()}` : (found.price ? `KSh ${Number(found.price).toLocaleString()}` : ""));
        const serviceLocation = typeof found.service_location === "string"
          ? found.service_location
          : typeof found.service_location?.name === "string"
            ? found.service_location.name
            : undefined;
        
        const mapped: Order = {
          id: found.id,
          code: found.code || `WW-${found.id}`,
          order_type: found.order_type,
          createdAt: found.created_at ?? found.createdAt ?? undefined,
          user: found.user ?? undefined,
          userName: found.customer_name ?? (found.user?.first_name && found.user?.last_name
            ? `${found.user.first_name} ${found.user.last_name}`
            : found.user?.username ?? undefined),
          userEmail: found.user?.email ?? undefined,
          userPhone: found.customer_phone ?? found.user?.phone ?? found.user?.phone_number ?? pickupPhone ?? undefined,
          serviceLocation,
          address: found.address ?? [...new Set([cleanPickup, cleanDropoff].filter(Boolean))].join(' / '),
          serviceName: found.service_name ?? (found.service && typeof found.service === "object" ? found.service.name : undefined),
          pickupAddress: cleanPickup ?? undefined,
          dropoffAddress: cleanDropoff ?? undefined,
          items: found.items ?? 0,
          weightKg: found.weight_kg ? Number(found.weight_kg) : undefined,
          package: (() => {
            if (typeof found.package === "string" && found.package) return found.package;
            if (found.service_name) return found.service_name;
            if (found.service && typeof found.service === "object") return found.service.name ?? "Standard";
            return found.package ?? "Standard";
          })(),
          price: estimatedPrice,
          priceDisplay: found.price_display ?? null,
          actual_price: actualPriceNum != null
            ? String(actualPriceNum)
            : found.actual_price != null ? String(found.actual_price) : null,
          status: mapStatus(found.status ?? found.status_code ?? ""),
          eta: found.estimated_delivery ? new Date(found.estimated_delivery).toLocaleString() : undefined,
          deliveredAt: found.delivered_at ? new Date(found.delivered_at).toLocaleString() : undefined,
          rider: found.rider ? { name: found.rider.username || found.rider.first_name || found.rider.name, phone: found.rider.phone } : undefined,
          statusLog: found.timeline ?? found.status_log ?? [],
          is_paid: found.is_paid ?? false,
          payment_method: found.payment_method ?? null,
          payment_summary: found.payment_summary ?? undefined,
        };

        setOrder(mapped);
      } catch (err: any) {
        console.error("Error fetching order:", err);
        setError(err?.message ?? "Failed to load order details");
      } finally {
        setLoading(false);
      }
    }

    if (params.code) {
      fetchOrder();
    }
  }, [params.code, API_BASE]);

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 dark:bg-slate-950 dark:text-slate-100 sm:py-12">
      <section className="mx-auto max-w-2xl">
        <Link
          href={order?.order_type === 'partner' ? '/' : '/orders'}
          className="text-sm font-medium text-red-600 hover:underline dark:text-red-400"
        >
          ← {order?.order_type === 'partner' ? 'Wildwash Home Services' : 'My orders'}
        </Link>

        {loading ? (
          <div role="status" className="mt-5 rounded-2xl bg-white p-5 text-sm text-slate-600 shadow-sm dark:bg-slate-900 dark:text-slate-300">
            Loading order…
          </div>
        ) : error ? (
          <div className="mt-5 rounded-2xl border border-red-200 bg-white p-5 shadow-sm dark:border-red-900 dark:bg-slate-900">
            <h1 className="text-lg font-bold">Order unavailable</h1>
            <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-300">{error}</p>
            <button type="button" onClick={() => window.location.reload()} className="mt-4 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold dark:border-slate-700">
              Try again
            </button>
          </div>
        ) : order ? (
          <article className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <header className="flex items-start justify-between gap-4 border-b border-slate-100 p-5 dark:border-slate-800 sm:p-6">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Order</p>
                <h1 className="mt-1 break-all font-mono text-lg font-bold">{order.code}</h1>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{order.serviceName ?? order.package}</p>
              </div>
              <span className="shrink-0 rounded-full bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
                {order.status}
              </span>
            </header>

            <div className="space-y-5 p-5 sm:p-6">
              <section aria-label="Order progress">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>{calcProgress(order.status)}% complete</span>
                  {order.eta && <span>ETA {order.eta}</span>}
                </div>
                <div
                  role="progressbar"
                  aria-label="Order progress"
                  aria-valuenow={calcProgress(order.status)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
                >
                  <div
                    className={`h-full rounded-full transition-all ${order.status.toLowerCase() === 'cancelled' ? 'bg-slate-400' : 'bg-red-500'}`}
                    style={{ width: `${calcProgress(order.status)}%` }}
                  />
                </div>
              </section>

              <dl className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Items</dt>
                  <dd className="mt-1 font-medium">{order.items}{order.weightKg ? ` · ${order.weightKg} kg` : ''}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Payment</dt>
                  <dd className={`mt-1 font-semibold ${order.is_paid ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>
                    {order.is_paid ? (order.payment_method === 'bnpl' ? 'Financed' : 'Paid') : 'Pending'}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Customer location / address</dt>
                  <dd className="mt-1 break-words font-medium">{order.address || order.pickupAddress || order.dropoffAddress || '—'}</dd>
                </div>
                {order.serviceLocation && (
                  <div className="col-span-2">
                    <dt className="text-xs text-slate-500 dark:text-slate-400">Service location</dt>
                    <dd className="mt-1 font-medium">{order.serviceLocation}</dd>
                  </div>
                )}
                {order.userName && (
                  <div>
                    <dt className="text-xs text-slate-500 dark:text-slate-400">Customer</dt>
                    <dd className="mt-1 font-medium">{order.userName}</dd>
                  </div>
                )}
                {order.userPhone && (
                  <div>
                    <dt className="text-xs text-slate-500 dark:text-slate-400">Phone</dt>
                    <dd className="mt-1 font-medium">
                      <a href={`tel:${order.userPhone}`} className="text-red-600 hover:underline dark:text-red-400">{order.userPhone}</a>
                    </dd>
                  </div>
                )}
              </dl>

              {order.payment_summary && (
                <section className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <h2 className="font-semibold">{order.payment_summary.price_finalized ? 'Final total' : 'Estimated total'}</h2>
                    <span className="font-bold">KES {order.payment_summary.final_total?.toLocaleString() ?? 'Pending'}</span>
                  </div>
                  <div className="mt-2 flex justify-between text-xs text-slate-600 dark:text-slate-300">
                    <span>Paid KES {order.payment_summary.paid_amount.toLocaleString()}</span>
                    <span>Remaining KES {order.payment_summary.remaining_amount.toLocaleString()}</span>
                  </div>
                  {!order.payment_summary.price_finalized && (
                    <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">The final price may change after staff review.</p>
                  )}
                </section>
              )}

              {order.statusLog && order.statusLog.length > 0 && (
                <details className="text-sm">
                  <summary className="cursor-pointer font-semibold">Order updates</summary>
                  <ol className="mt-3 space-y-3 border-l border-slate-200 pl-4 dark:border-slate-700">
                    {order.statusLog.map((point) => (
                      <li key={point.key}>
                        <div className="font-medium">{point.label}</div>
                        {point.timestamp && <time className="text-xs text-slate-500">{point.timestamp}</time>}
                        {point.subtitle && <p className="text-xs text-slate-600 dark:text-slate-300">{point.subtitle}</p>}
                      </li>
                    ))}
                  </ol>
                </details>
              )}

              <div className="flex flex-col gap-2 border-t border-slate-100 pt-4 dark:border-slate-800 sm:flex-row">
                {!order.is_paid && (order.payment_summary?.payable_amount ?? 1) > 0 && (
                  <button
                    type="button"
                    onClick={handleProceedToCheckout}
                    className="min-h-11 flex-1 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                  >
                    Proceed to checkout
                  </button>
                )}
                {((order.order_type === 'partner' && order.is_paid) ||
                  (order.order_type !== 'partner' && order.status.toLowerCase() === 'delivered')) && (
                  <Link
                    href={`/orders/${encodeURIComponent(order.code)}/rating`}
                    className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-red-600 px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950/30"
                  >
                    Rate this service
                  </Link>
                )}
              </div>
            </div>
          </article>
        ) : null}
      </section>
    </main>
  );
}

function calcProgress(status?: string) {
  if (!status) return 0;
  
  // Progress mapping for each status
  const progressMap: Record<string, number> = {
    requested: 10,
    received: 10,
    pending_assignment: 10,
    'pending rider assignment': 10,
    assigned_pickup: 20,
    'pickup assigned': 20,
    picked: 30,
    'picked up': 30,
    washing: 50,
    in_progress: 60,
    'in progress': 60,
    drying: 70,
    washed: 72,
    folded: 78,
    ready: 90,
    'ready for delivery': 90,
    pending_delivery: 90,
    'awaiting delivery': 90,
    assigned_delivery: 95,
    'out for delivery': 95,
    delivered: 100,
    cancelled: 0
  };
  
  return progressMap[status.toLowerCase()] ?? 0;
}

function mapStatus(s: string): string {
  const map: Record<string, string> = {
    requested: "Received",
    pending_assignment: "Pending Rider Assignment",
    assigned_pickup: "Pickup Assigned",
    picked: "Washing",
    in_progress: "Drying",
    washed: "Drying",
    folded: "Folded",
    ready: "Ready for Delivery",
    pending_delivery: "Awaiting Delivery",
    assigned_delivery: "Out for Delivery",
    delivered: "Delivered",
    cancelled: "Cancelled",
  };
  return map[s] || s || "Received";
}