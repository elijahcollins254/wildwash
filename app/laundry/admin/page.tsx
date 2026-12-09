"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ClipboardList,
  LoaderCircle,
  RefreshCw,
  TrendingUp,
} from "lucide-react";
import RouteGuard from "@/components/RouteGuard";
import { client } from "@/lib/api/client";

type LaundryOrder = {
  id: number;
  code: string;
  status: string;
  created_at?: string;
  customer_name?: string | null;
  customer_phone?: string | null;
  user?: { first_name?: string; last_name?: string; username?: string } | null;
  service_location?: { name?: string } | null;
  pickup_address?: string;
  dropoff_address?: string;
  price?: string | number | null;
};

type AnalyticsData = {
  summary: {
    total_orders: number;
    active_orders: number;
    created_today: number;
    delivered_today: number;
    paid_revenue: number;
    cash_revenue: number;
  };
  status_counts: { status: string; count: number }[];
  location_counts: {
    id: number;
    name: string;
    region?: string | null;
    total_orders: number;
    active_orders: number;
  }[];
  daily_orders: { date: string; count: number }[];
  calendar_days: { date: string; count: number }[];
  recent_orders: LaundryOrder[];
};

function money(value: number) {
  return `KES ${value.toLocaleString("en-KE", { maximumFractionDigits: 2 })}`;
}

function statusLabel(status: string) {
  return status.replaceAll("_", " ");
}

function orderCustomer(order: LaundryOrder) {
  return order.customer_name
    || [order.user?.first_name, order.user?.last_name].filter(Boolean).join(" ")
    || order.user?.username
    || "Customer";
}

function dateLabel(value?: string) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString("en-KE", { day: "numeric", month: "short" });
}

function errorMessage(error: unknown) {
  if (error instanceof TypeError && error.message === "Failed to fetch") {
    return "Could not connect to the Wildwash API. Check your connection and retry.";
  }
  return error instanceof Error ? error.message : "Unable to load laundry analytics.";
}

export default function LaundryAdminPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const year = month.getFullYear();
      const monthIndex = month.getMonth();
      const start = new Date(year, monthIndex, 1);
      const end = new Date(year, monthIndex + 1, 0);
      const iso = (date: Date) => [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, "0"),
        String(date.getDate()).padStart(2, "0"),
      ].join("-");
      const response = await client.get(
        `/orders/laundry/admin/?date_from=${iso(start)}&date_to=${iso(end)}`
      );
      setData(response as AnalyticsData);
    } catch (loadError) {
      setError(errorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const peakOrders = Math.max(1, ...(data?.daily_orders.map((day) => day.count) ?? []));
  const calendarCounts = new Map(
    (data?.calendar_days ?? []).map((day) => [day.date, day.count])
  );
  const calendarYear = month.getFullYear();
  const calendarMonth = month.getMonth();
  const monthTitle = month.toLocaleDateString("en-KE", { month: "long", year: "numeric" });
  const monthStart = new Date(calendarYear, calendarMonth, 1);
  const monthEnd = new Date(calendarYear, calendarMonth + 1, 0);
  const leadingBlankDays = monthStart.getDay();
  const calendarCells = [
    ...Array.from({ length: leadingBlankDays }, () => null),
    ...Array.from({ length: monthEnd.getDate() }, (_, index) => index + 1),
  ];

  return (
    <RouteGuard requireAdmin>
      <main className="min-h-screen bg-[#f7f8f6] px-3 py-4 text-slate-900 dark:bg-slate-950 dark:text-slate-100 sm:px-6 sm:py-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2">
              <Link
                href="/laundry"
                aria-label="Back to laundry orders"
                className="mt-1 rounded-lg border border-slate-200 bg-white p-2 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"
              >
                <ArrowLeft size={17} />
              </Link>
              <div>
                <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Laundry overview</h1>
                <p className="mt-0.5 text-xs text-slate-500">System-wide orders, payments, and location activity.</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void loadAnalytics()}
              disabled={loading}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"
            >
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh
            </button>
          </header>

          {error && (
            <div role="alert" className="mb-3 flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
              <span>{error}</span>
              <button type="button" onClick={() => void loadAnalytics()} className="shrink-0 font-semibold underline">Retry</button>
            </div>
          )}

          {loading && !data ? (
            <div className="flex min-h-48 items-center justify-center gap-2 text-sm text-slate-500">
              <LoaderCircle className="animate-spin" size={18} /> Loading analytics…
            </div>
          ) : data ? (
            <>
              <section aria-label="Laundry summary" className="mb-4 grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-5">
                <MetricCard label="Open orders" value={data.summary.active_orders} detail="Need action" icon={<ClipboardList size={16} />} />
                <MetricCard label="Created today" value={data.summary.created_today} detail="New orders" />
                <MetricCard label="Delivered today" value={data.summary.delivered_today} detail="Completed" />
                <MetricCard label="All orders" value={data.summary.total_orders} detail="Across all locations" />
                <MetricCard label="Paid revenue" value={money(data.summary.paid_revenue)} detail={`${money(data.summary.cash_revenue)} cash`} icon={<TrendingUp size={16} />} />
              </section>

              <section className="mb-4 grid gap-3 lg:grid-cols-[1.5fr_1fr]">
                <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                  <div className="mb-3 flex items-baseline justify-between gap-2">
                    <h2 className="text-sm font-semibold">Orders · last 14 days</h2>
                    <span className="text-[11px] text-slate-500">Daily volume</span>
                  </div>
                  <div className="flex h-32 items-end gap-1.5 sm:gap-2">
                    {data.daily_orders.map((day) => {
                      const height = Math.max(4, (day.count / peakOrders) * 100);
                      return (
                        <div key={day.date} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
                          <span className="text-[10px] text-slate-500">{day.count || ""}</span>
                          <div
                            title={`${day.date}: ${day.count} orders`}
                            className="w-full max-w-8 rounded-t bg-emerald-600/80"
                            style={{ height: `${height}%` }}
                          />
                          <span className="text-[9px] text-slate-400">{dateLabel(day.date)}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                  <h2 className="mb-2 text-sm font-semibold">Orders by status</h2>
                  {data.status_counts.length === 0 ? (
                    <p className="py-6 text-center text-xs text-slate-500">No orders yet.</p>
                  ) : (
                    <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                      {data.status_counts.map((item) => (
                        <li key={item.status} className="flex items-center justify-between gap-2 py-1.5 text-xs">
                          <span className="capitalize text-slate-600 dark:text-slate-300">{statusLabel(item.status)}</span>
                          <span className="font-semibold tabular-nums">{item.count}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>

              <section className="mb-4 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <h2 className="text-sm font-semibold">Order calendar</h2>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label="Previous month"
                      onClick={() => setMonth((current) => new Date(current.getFullYear(), current.getMonth() - 1, 1))}
                      className="h-8 rounded-md border border-slate-200 px-2 text-xs font-semibold dark:border-slate-700"
                    >
                      ‹
                    </button>
                    <span className="min-w-28 text-center text-xs font-semibold">{monthTitle}</span>
                    <button
                      type="button"
                      aria-label="Next month"
                      onClick={() => setMonth((current) => new Date(current.getFullYear(), current.getMonth() + 1, 1))}
                      className="h-8 rounded-md border border-slate-200 px-2 text-xs font-semibold dark:border-slate-700"
                    >
                      ›
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-7 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 text-xs dark:border-slate-700 dark:bg-slate-700">
                  {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((weekday) => (
                    <div key={weekday} className="bg-slate-50 px-1 py-1.5 text-center font-semibold text-slate-500 dark:bg-slate-950">
                      {weekday}
                    </div>
                  ))}
                  {calendarCells.map((day, index) => {
                    if (day === null) {
                      return <div key={`blank-${index}`} className="min-h-16 bg-white dark:bg-slate-900" />;
                    }
                    const date = new Date(calendarYear, calendarMonth, day);
                    const iso = [
                      date.getFullYear(),
                      String(date.getMonth() + 1).padStart(2, "0"),
                      String(date.getDate()).padStart(2, "0"),
                    ].join("-");
                    const count = calendarCounts.get(iso) ?? 0;
                    return (
                      <div key={iso} className="min-h-16 bg-white p-1.5 dark:bg-slate-900 sm:p-2">
                        <span className="text-[10px] font-semibold text-slate-500">{day}</span>
                        {count > 0 && (
                          <span className="mt-1 block rounded-md bg-emerald-50 px-1 py-1 text-center text-[10px] font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                            {count} {count === 1 ? "order" : "orders"}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="mb-4 grid gap-3 lg:grid-cols-[1fr_1.5fr]">
                <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                  <h2 className="mb-2 text-sm font-semibold">Laundry locations</h2>
                  {data.location_counts.length === 0 ? (
                    <p className="py-6 text-center text-xs text-slate-500">No location activity yet.</p>
                  ) : (
                    <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                      {data.location_counts.map((location) => (
                        <li key={location.id} className="flex items-center justify-between gap-3 py-2">
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold">{location.name}</p>
                            {location.region && <p className="text-[11px] text-slate-500">{location.region}</p>}
                          </div>
                          <p className="shrink-0 text-right text-xs tabular-nums">
                            <span className="font-semibold">{location.total_orders}</span>
                            <span className="text-slate-500"> · {location.active_orders} open</span>
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2 dark:border-slate-800">
                    <h2 className="text-sm font-semibold">Recent orders</h2>
                    <Link href="/laundry" className="text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-400">View queue</Link>
                  </div>
                  {data.recent_orders.length === 0 ? (
                    <p className="py-8 text-center text-xs text-slate-500">No recent orders.</p>
                  ) : (
                    <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                      {data.recent_orders.map((order) => (
                        <li key={order.id} className="flex min-w-0 items-center justify-between gap-3 px-3 py-2">
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold">{order.code} <span className="font-normal text-slate-500">· {orderCustomer(order)}</span></p>
                            <p className="truncate text-[11px] text-slate-500">{order.service_location?.name || "Unassigned"} · {dateLabel(order.created_at)}</p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="text-xs font-medium capitalize">{statusLabel(order.status)}</p>
                            <p className="text-[11px] text-slate-500">{order.price == null ? "—" : money(Number(order.price))}</p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>
            </>
          ) : (
            !error && <p className="py-12 text-center text-sm text-slate-500">Analytics are unavailable.</p>
          )}
        </div>
      </main>
    </RouteGuard>
  );
}

function MetricCard({
  label,
  value,
  detail,
  icon,
}: {
  label: string;
  value: string | number;
  detail: string;
  icon?: React.ReactNode;
}) {
  return (
    <article className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-slate-500">
        <span className="truncate">{label}</span>
        {icon}
      </div>
      <p className="mt-1 truncate text-lg font-bold tabular-nums">{value}</p>
      <p className="truncate text-[10px] text-slate-500">{detail}</p>
    </article>
  );
}
