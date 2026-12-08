"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  CreditCard,
  LoaderCircle,
  MapPin,
  MessageSquareText,
  Package,
  Plus,
  RefreshCw,
  Search,
  Send,
  Shirt,
  Truck,
  UserRound,
  Wallet,
  X,
} from "lucide-react";
import type { FormEvent, ReactNode } from "react";
import RouteGuard from "@/components/RouteGuard";
import { client } from "@/lib/api/client";
import { RootState } from "@/redux/store";
import { hasUserRole } from "@/lib/userRoles";
import { useSelector } from "react-redux";

type UserInfo = {
  id?: number;
  role?: string;
  roles?: string[];
  staff_type?: string;
  is_staff?: boolean;
  is_superuser?: boolean;
  service_location?: number | { id?: number; name?: string } | null;
};

type LaundryOrder = {
  id: number;
  code: string;
  status: string;
  created_at?: string;
  customer_name?: string | null;
  customer_phone?: string | null;
  user?: { first_name?: string; last_name?: string; username?: string; phone?: string } | null;
  service_name?: string | null;
  service_location?: { id?: number; name?: string } | null;
  pickup_address: string;
  dropoff_address: string;
  items: number;
  quantity?: number | null;
  weight_kg?: number | null;
  description?: string | null;
  price?: string | number | null;
  actual_price?: string | number | null;
  payment_method?: string | null;
  is_paid?: boolean;
  payment_summary?: {
    final_total?: number | null;
    paid_amount?: number;
    remaining_amount?: number;
    payable_amount?: number;
  };
  rider_name?: string | null;
  pickup_rider?: { first_name?: string; last_name?: string; username?: string } | null;
  delivery_rider?: { first_name?: string; last_name?: string; username?: string } | null;
};

type LaundryLocation = { id: number; name: string; region?: string; is_active?: boolean };
type LaundryService = { id: number; name: string; price?: string | number; is_active?: boolean };

type OrderDraft = {
  customer_name: string;
  customer_phone: string;
  pickup_address: string;
  dropoff_address: string;
  items: string;
  price: string;
  payment_method: string;
  description: string;
  status?: string;
};

const STATUSES = [
  ["requested", "Requested"],
  ["pending_assignment", "Awaiting pickup"],
  ["assigned_pickup", "Pickup assigned"],
  ["picked", "Picked up"],
  ["in_progress", "In laundry"],
  ["washed", "Washed"],
  ["folded", "Folded"],
  ["ready", "Ready"],
  ["pending_delivery", "Awaiting delivery"],
  ["assigned_delivery", "Delivery assigned"],
  ["delivered", "Delivered"],
  ["cancelled", "Cancelled"],
] as const;

const EMPTY_DRAFT: OrderDraft = {
  customer_name: "",
  customer_phone: "",
  pickup_address: "",
  dropoff_address: "",
  items: "1",
  price: "",
  payment_method: "",
  description: "",
};

function listFrom<T>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  if (value && typeof value === "object" && Array.isArray((value as { results?: unknown }).results)) {
    return (value as { results: T[] }).results;
  }
  return [];
}

function displayName(order: LaundryOrder) {
  return order.customer_name
    || [order.user?.first_name, order.user?.last_name].filter(Boolean).join(" ")
    || order.user?.username
    || "Customer";
}

function phoneNumber(order: LaundryOrder) {
  return order.customer_phone || order.user?.phone || "";
}

function statusLabel(status: string) {
  return STATUSES.find(([value]) => value === status)?.[1] || status.replaceAll("_", " ");
}

function money(value?: string | number | null) {
  if (value === undefined || value === null || value === "") return "—";
  const amount = Number(value);
  return Number.isFinite(amount) ? `KES ${amount.toLocaleString("en-KE")}` : String(value);
}

function dateLabel(value?: string) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleString("en-KE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

function getLocationId(user: UserInfo | null) {
  if (typeof user?.service_location === "number") return user.service_location;
  return user?.service_location?.id;
}

function isLaundryManager(user: UserInfo | null) {
  if (!user) return false;
  const hasRiderRole = hasUserRole(user.role, user.roles, "rider");
  return Boolean(
    user.is_superuser
    || (user.is_staff && !hasRiderRole)
    || hasUserRole(user.role, user.roles, "admin")
    || hasUserRole(user.role, user.roles, "staff")
    || ["washer", "folder", "fumigator"].some((role) =>
      hasUserRole(user.role, user.roles, role) || (!hasRiderRole && user.staff_type === role)
    )
  );
}

export default function LaundryPage() {
  const user = useSelector((state: RootState) => state.auth.user) as UserInfo | null;
  const authLoading = useSelector((state: RootState) => state.auth.isLoading);
  const manager = isLaundryManager(user);
  const riderView = !manager && hasUserRole(user?.role, user?.roles, "rider");
  const [orders, setOrders] = useState<LaundryOrder[]>([]);
  const [totalOrders, setTotalOrders] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sendingLink, setSendingLink] = useState<"payment" | "rating" | null>(null);
  const [recordingCash, setRecordingCash] = useState(false);
  const [cashAmount, setCashAmount] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selected, setSelected] = useState<LaundryOrder | null>(null);
  const [detailDraft, setDetailDraft] = useState<OrderDraft>(EMPTY_DRAFT);
  const [createOpen, setCreateOpen] = useState(false);
  const [createDraft, setCreateDraft] = useState<OrderDraft>(EMPTY_DRAFT);
  const [locations, setLocations] = useState<LaundryLocation[]>([]);
  const [services, setServices] = useState<LaundryService[]>([]);
  const [locationId, setLocationId] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [catalogError, setCatalogError] = useState("");

  const loadOrders = useCallback(async (requestedPage = 1) => {
    setLoading(true);
    setError("");
    try {
      const response = await client.get(`/orders/laundry/?page=${requestedPage}&page_size=100`);
      setOrders(listFrom<LaundryOrder>(response));
      setTotalOrders(Number(response?.count ?? 0));
      setPage(requestedPage);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load laundry orders.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading || !user) return;
    void loadOrders(1);
  }, [authLoading, user, loadOrders]);

  const loadCatalog = useCallback(async () => {
    setCatalogError("");
    const requests: Promise<unknown>[] = [client.get("/services/")];
    if (user?.is_superuser) requests.push(client.get("/users/locations/"));
    try {
      const [serviceResponse, locationResponse] = await Promise.all(requests);
      setServices(listFrom<LaundryService>(serviceResponse).filter((service) => service.is_active !== false));
      if (user?.is_superuser && locationResponse) {
        const activeLocations = listFrom<LaundryLocation>(locationResponse).filter((location) => location.is_active !== false);
        setLocations(activeLocations);
        setLocationId((current) => current || String(activeLocations[0]?.id ?? ""));
      }
    } catch (catalogLoadError) {
      setCatalogError(catalogLoadError instanceof Error ? catalogLoadError.message : "Unable to load service options.");
    }
  }, [user?.is_superuser]);

  const filteredOrders = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return orders.filter((order) => {
      if (statusFilter !== "all" && order.status !== statusFilter) return false;
      if (!normalizedQuery) return true;
      return [
        order.code,
        displayName(order),
        phoneNumber(order),
        order.pickup_address,
        order.dropoff_address,
        order.service_name,
      ].some((value) => String(value || "").toLowerCase().includes(normalizedQuery));
    });
  }, [orders, query, statusFilter]);

  const openOrder = (order: LaundryOrder) => {
    setSelected(order);
    setDetailDraft({
      customer_name: order.customer_name || displayName(order),
      customer_phone: phoneNumber(order),
      pickup_address: order.pickup_address || "",
      dropoff_address: order.dropoff_address || "",
      items: String(order.items ?? 1),
      price: order.price == null ? "" : String(order.price),
      payment_method: order.payment_method || "",
      description: order.description || "",
    });
    setCashAmount(String(order.payment_summary?.payable_amount ?? order.price ?? ""));
    setError("");
    setNotice("");
  };

  const openCreate = async () => {
    setCreateDraft(EMPTY_DRAFT);
    setServiceId("");
    setCreateOpen(true);
    await loadCatalog();
  };

  const createOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    const selectedService = services.find((service) => String(service.id) === serviceId);
    const assignedLocation = getLocationId(user);
    const payload: Record<string, unknown> = {
      ...createDraft,
      items: Number(createDraft.items),
      price: createDraft.price === "" ? null : Number(createDraft.price),
      payment_method: createDraft.payment_method || null,
      order_type: "manual",
      drop_off_type: "delivery",
      service_location: user?.is_superuser ? Number(locationId) : assignedLocation,
    };
    if (selectedService) {
      payload.services = [selectedService.id];
      payload.service_quantities = [{ service_id: selectedService.id, quantity: 1 }];
      if (!createDraft.price) payload.price = Number(selectedService.price ?? 0);
    }
    try {
      await client.post("/orders/laundry/", payload);
      setCreateOpen(false);
      setNotice("Laundry order created.");
      await loadOrders(1);
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Unable to create the order.");
    } finally {
      setSaving(false);
    }
  };

  const saveOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected) return;
    setSaving(true);
    setError("");
    setNotice("");
    const payload = {
      ...detailDraft,
      items: Number(detailDraft.items),
      price: detailDraft.price === "" ? null : Number(detailDraft.price),
      payment_method: detailDraft.payment_method || null,
    };
    try {
      const updated = await client.patch(`/orders/laundry/${encodeURIComponent(selected.code)}/`, payload);
      setSelected(updated);
      setDetailDraft({
        ...detailDraft,
        customer_name: updated.customer_name || detailDraft.customer_name,
        customer_phone: updated.customer_phone || detailDraft.customer_phone,
      });
      setCashAmount(String(updated.payment_summary?.payable_amount ?? updated.price ?? ""));
      setOrders((current) => current.map((order) => order.code === selected.code ? updated : order));
      setNotice("Order details saved.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Unable to save this order.");
    } finally {
      setSaving(false);
    }
  };

  const sendLink = async (type: "payment" | "rating") => {
    if (!selected) return;
    setSendingLink(type);
    setError("");
    setNotice("");
    try {
      await client.post(`/orders/laundry/${encodeURIComponent(selected.code)}/send-link/`, { type });
      setNotice(`${type === "payment" ? "Payment" : "Rating"} link sent to ${phoneNumber(selected)}.`);
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : "Unable to send the SMS.");
    } finally {
      setSendingLink(null);
    }
  };

  const recordCashPayment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected) return;
    setRecordingCash(true);
    setError("");
    setNotice("");
    const recordedAmount = Number(cashAmount);
    try {
      const response = await client.post(
        `/orders/laundry/${encodeURIComponent(selected.code)}/cash-payment/`,
        { amount: Number(cashAmount) },
      );
      setSelected(response.order);
      setOrders((current) => current.map((order) => order.code === selected.code ? response.order : order));
      setCashAmount(String(response.order.payment_summary?.payable_amount ?? ""));
      setNotice(`Cash payment of ${money(recordedAmount)} recorded.`);
    } catch (paymentError) {
      setError(paymentError instanceof Error ? paymentError.message : "Unable to record the cash payment.");
    } finally {
      setRecordingCash(false);
    }
  };

  const pages = Math.max(1, Math.ceil(totalOrders / 100));
  const paidAmount = selected?.payment_summary?.paid_amount ?? 0;
  const balance = selected?.payment_summary?.remaining_amount;
  const customerPhone = selected ? phoneNumber(selected) : "";

  return (
    <RouteGuard requireStaff>
      <main className="min-h-screen bg-[#f7f8f6] px-4 py-8 text-slate-900 dark:bg-slate-950 dark:text-slate-100 sm:px-7 lg:px-10">
        <div className="mx-auto max-w-7xl">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                <Shirt size={14} /> Operations
              </div>
              <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Laundry orders</h1>
              <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
                Track each order from collection through laundry and delivery.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void loadOrders(page)}
                disabled={loading}
                className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold shadow-sm transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"
              >
                <RefreshCw size={16} className={loading ? "animate-spin" : ""} /> Refresh
              </button>
              {manager && (
                <button
                  type="button"
                  onClick={() => void openCreate()}
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-800"
                >
                  <Plus size={17} /> New order
                </button>
              )}
            </div>
          </div>

          {(error || notice) && (
            <div
              role={error ? "alert" : "status"}
              className={`mb-5 flex items-start justify-between gap-4 rounded-xl border px-4 py-3 text-sm ${
                error
                  ? "border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
                  : "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
              }`}
            >
              <span>{error || notice}</span>
              <button type="button" aria-label="Dismiss message" onClick={() => { setError(""); setNotice(""); }}>
                <X size={16} />
              </button>
            </div>
          )}

          <section className="mb-5 grid gap-3 sm:grid-cols-3">
            <SummaryCard icon={<Package size={18} />} label="Orders on this page" value={String(orders.length)} />
            <SummaryCard
              icon={<Clock3 size={18} />}
              label="In progress on this page"
              value={String(orders.filter((order) => !["delivered", "cancelled"].includes(order.status)).length)}
            />
            <SummaryCard
              icon={<Check size={18} />}
              label="Total orders"
              value={totalOrders.toLocaleString("en-KE")}
            />
          </section>

          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-col gap-3 border-b border-slate-100 p-4 dark:border-slate-800 md:flex-row md:items-center md:justify-between">
              <div className="relative w-full md:max-w-sm">
                <Search size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search customer, order or address"
                  aria-label="Search laundry orders"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pl-10 pr-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                aria-label="Filter by order status"
                className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="all">All statuses</option>
                {STATUSES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>

            {loading ? (
              <div className="flex min-h-64 items-center justify-center gap-3 text-sm text-slate-500">
                <LoaderCircle className="animate-spin" size={20} /> Loading laundry orders…
              </div>
            ) : filteredOrders.length === 0 ? (
              <div className="flex min-h-64 flex-col items-center justify-center px-6 text-center">
                <Package size={30} className="mb-3 text-slate-300" />
                <p className="font-semibold">No orders found</p>
                <p className="mt-1 text-sm text-slate-500">Try another search or status filter.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[860px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-950/60">
                    <tr>
                      <th className="px-5 py-3 font-semibold">Order / customer</th>
                      <th className="px-5 py-3 font-semibold">Collection</th>
                      <th className="px-5 py-3 font-semibold">Delivery</th>
                      {manager && <th className="px-5 py-3 font-semibold">Payment</th>}
                      <th className="px-5 py-3 font-semibold">Status</th>
                      <th className="px-5 py-3 font-semibold">Placed</th>
                      <th className="px-5 py-3" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredOrders.map((order) => (
                      <tr key={order.id} className="transition hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                        <td className="px-5 py-4">
                          <button type="button" onClick={() => openOrder(order)} className="text-left">
                            <span className="block font-semibold text-emerald-800 hover:underline dark:text-emerald-300">{order.code}</span>
                            <span className="mt-1 block text-slate-700 dark:text-slate-300">{displayName(order)}</span>
                            <span className="mt-0.5 block text-xs text-slate-500">{phoneNumber(order) || "No phone"}</span>
                          </button>
                        </td>
                        <td className="max-w-56 px-5 py-4 text-slate-600 dark:text-slate-300">
                          <div className="flex gap-2"><ArrowDownLeft size={15} className="mt-0.5 shrink-0 text-emerald-700" /><span className="line-clamp-2">{order.pickup_address || "—"}</span></div>
                        </td>
                        <td className="max-w-56 px-5 py-4 text-slate-600 dark:text-slate-300">
                          <div className="flex gap-2"><ArrowUpRight size={15} className="mt-0.5 shrink-0 text-blue-700" /><span className="line-clamp-2">{order.dropoff_address || "—"}</span></div>
                        </td>
                        {manager && (
                          <td className="px-5 py-4">
                            <span className="block font-medium">{order.is_paid ? "Paid" : money(order.payment_summary?.remaining_amount ?? order.price)}</span>
                            <span className="mt-1 block text-xs text-slate-500">{order.payment_method || "Unpaid"}</span>
                          </td>
                        )}
                        <td className="px-5 py-4"><StatusPill status={order.status} /></td>
                        <td className="whitespace-nowrap px-5 py-4 text-slate-500">{dateLabel(order.created_at)}</td>
                        <td className="px-5 py-4">
                          <button
                            type="button"
                            onClick={() => openOrder(order)}
                            className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                          >
                            Details
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm dark:border-slate-800">
              <span className="text-slate-500">Page {page} of {pages} · {totalOrders} orders</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void loadOrders(Math.max(1, page - 1))}
                  disabled={loading || page <= 1}
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 px-3 disabled:opacity-40 dark:border-slate-700"
                >
                  <ChevronLeft size={16} /> Previous
                </button>
                <button
                  type="button"
                  onClick={() => void loadOrders(Math.min(pages, page + 1))}
                  disabled={loading || page >= pages}
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 px-3 disabled:opacity-40 dark:border-slate-700"
                >
                  Next <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </section>
        </div>

        {selected && (
          <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50" onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelected(null);
          }}>
            <section role="dialog" aria-modal="true" aria-labelledby="order-panel-title" className="h-full w-full max-w-2xl overflow-y-auto bg-white p-5 shadow-2xl dark:bg-slate-900 sm:p-7">
              <div className="mb-6 flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Order details</p>
                  <h2 id="order-panel-title" className="mt-1 text-2xl font-bold">{selected.code}</h2>
                  <div className="mt-2"><StatusPill status={selected.status} /></div>
                </div>
                <button type="button" aria-label="Close order details" onClick={() => setSelected(null)} className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={20} /></button>
              </div>

              <div className="mb-5 grid gap-3 sm:grid-cols-2">
                <InfoCard icon={<UserRound size={17} />} label="Customer" value={displayName(selected)} />
                <InfoCard icon={<MessageSquareText size={17} />} label="Phone" value={customerPhone || "Not provided"} />
                <InfoCard icon={<ArrowDownLeft size={17} />} label="From" value={selected.pickup_address || "Not provided"} />
                <InfoCard icon={<ArrowUpRight size={17} />} label="To" value={selected.dropoff_address || "Not provided"} />
                {manager && (
                  <>
                    <InfoCard icon={<MapPin size={17} />} label="Laundry location" value={selected.service_location?.name || "Unassigned"} />
                    <InfoCard icon={<Truck size={17} />} label="Assigned rider" value={selected.delivery_rider ? `${selected.delivery_rider.first_name || ""} ${selected.delivery_rider.last_name || selected.delivery_rider.username || ""}`.trim() : selected.pickup_rider ? `${selected.pickup_rider.first_name || ""} ${selected.pickup_rider.last_name || selected.pickup_rider.username || ""}`.trim() : selected.rider_name || "Unassigned"} />
                    <InfoCard icon={<CreditCard size={17} />} label="Paid so far" value={money(paidAmount)} />
                    <InfoCard icon={<Wallet size={17} />} label="Balance" value={balance === undefined ? "—" : money(balance)} />
                  </>
                )}
              </div>

              {manager ? (
                <>
                  <form onSubmit={saveOrder} className="space-y-4 rounded-2xl border border-slate-200 p-4 dark:border-slate-700">
                    <div className="flex items-center justify-between">
                      <h3 className="font-semibold">Update order</h3>
                      <span className="text-xs text-slate-500">Changes are saved to the order record</span>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label="Customer name"><input required value={detailDraft.customer_name} onChange={(event) => setDetailDraft({ ...detailDraft, customer_name: event.target.value })} /></Field>
                      <Field label="Customer phone"><input required type="tel" value={detailDraft.customer_phone} onChange={(event) => setDetailDraft({ ...detailDraft, customer_phone: event.target.value })} /></Field>
                      <Field label="Pickup address"><input required value={detailDraft.pickup_address} onChange={(event) => setDetailDraft({ ...detailDraft, pickup_address: event.target.value })} /></Field>
                      <Field label="Delivery address"><input required value={detailDraft.dropoff_address} onChange={(event) => setDetailDraft({ ...detailDraft, dropoff_address: event.target.value })} /></Field>
                      <Field label="Order status">
                        <select value={detailDraft.status || selected.status} onChange={(event) => setDetailDraft({ ...detailDraft, status: event.target.value })}>
                          {STATUSES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                        </select>
                      </Field>
                      <Field label="Item count"><input required type="number" min="1" value={detailDraft.items} onChange={(event) => setDetailDraft({ ...detailDraft, items: event.target.value })} /></Field>
                      <Field label="Order amount (KES)"><input type="number" min="0" step="0.01" value={detailDraft.price} onChange={(event) => setDetailDraft({ ...detailDraft, price: event.target.value })} /></Field>
                      <Field label="Payment method">
                        <select value={detailDraft.payment_method} onChange={(event) => setDetailDraft({ ...detailDraft, payment_method: event.target.value })}>
                          <option value="">Not recorded</option>
                          <option value="mpesa">M-Pesa</option>
                          <option value="card">Card</option>
                          <option value="cash">Cash</option>
                          <option value="bnpl">Buy now, pay later</option>
                        </select>
                      </Field>
                    </div>
                    <Field label="Laundry notes / order details">
                      <textarea rows={3} value={detailDraft.description} onChange={(event) => setDetailDraft({ ...detailDraft, description: event.target.value })} placeholder="Stains, garment handling, customer instructions…" />
                    </Field>
                    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
                    <div className="flex justify-end">
                      <button type="submit" disabled={saving} className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white disabled:opacity-60">
                        {saving ? <LoaderCircle size={16} className="animate-spin" /> : <Check size={16} />} Save changes
                      </button>
                    </div>
                  </form>

                  <div className="mt-5 rounded-2xl border border-slate-200 p-4 dark:border-slate-700">
                    <h3 className="font-semibold">Customer messages</h3>
                    <p className="mt-1 text-sm text-slate-500">Send a secure order/payment page or a post-delivery rating link by SMS.</p>
                    {!customerPhone && <p className="mt-3 text-sm text-amber-700">Add a customer phone number before sending a link.</p>}
                    <div className="mt-4 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={!customerPhone || Boolean(sendingLink) || selected.is_paid}
                        onClick={() => void sendLink("payment")}
                        className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm font-semibold hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
                      >
                        {sendingLink === "payment" ? <LoaderCircle size={16} className="animate-spin" /> : <Send size={16} />}
                        {selected.is_paid ? "Already paid" : "Send payment link"}
                      </button>
                      <button
                        type="button"
                        disabled={!customerPhone || Boolean(sendingLink) || selected.status !== "delivered"}
                        onClick={() => void sendLink("rating")}
                        className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm font-semibold hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
                      >
                        {sendingLink === "rating" ? <LoaderCircle size={16} className="animate-spin" /> : <MessageSquareText size={16} />}
                        Send rating link
                      </button>
                    </div>
                    {notice && <p role="status" className="mt-3 text-sm text-emerald-700">{notice}</p>}
                  </div>

                  <form onSubmit={recordCashPayment} className="mt-4 rounded-2xl border border-slate-200 p-4 dark:border-slate-700">
                    <h3 className="font-semibold">Record cash received</h3>
                    <p className="mt-1 text-sm text-slate-500">Record a full or partial cash payment against the outstanding balance.</p>
                    <div className="mt-3 flex flex-wrap items-end gap-3">
                      <Field label="Cash amount (KES)"><input required type="number" min="0.01" step="0.01" value={cashAmount} onChange={(event) => setCashAmount(event.target.value)} /></Field>
                      <button type="submit" disabled={recordingCash || !cashAmount || Number(cashAmount) <= 0} className="inline-flex h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white disabled:opacity-50 dark:bg-white dark:text-slate-900">
                        {recordingCash ? <LoaderCircle size={16} className="animate-spin" /> : <Wallet size={16} />} Record cash
                      </button>
                    </div>
                  </form>
                </>
              ) : (
                <section className="rounded-2xl border border-slate-200 p-4 dark:border-slate-700">
                  <h3 className="font-semibold">Pickup and handling</h3>
                  <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                    <p><span className="text-slate-500">Service:</span> {selected.service_name || "Laundry"}</p>
                    <p><span className="text-slate-500">Items:</span> {selected.quantity ?? selected.items}</p>
                    <p><span className="text-slate-500">Pickup:</span> {selected.pickup_address}</p>
                    <p><span className="text-slate-500">Delivery:</span> {selected.dropoff_address}</p>
                  </div>
                  {selected.description && <p className="mt-4 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800">{selected.description}</p>}
                  {customerPhone && <a href={`tel:${customerPhone}`} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white"><MessageSquareText size={16} /> Call customer</a>}
                </section>
              )}

              <p className="mt-5 text-xs text-slate-400">Created {dateLabel(selected.created_at)}</p>
            </section>
          </div>
        )}

        {createOpen && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/55 p-3 sm:p-6" onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) setCreateOpen(false);
          }}>
            <section role="dialog" aria-modal="true" aria-labelledby="new-order-title" className="max-h-[95vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl dark:bg-slate-900 sm:p-7">
              <div className="mb-5 flex items-start justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">New laundry order</p>
                  <h2 id="new-order-title" className="mt-1 text-2xl font-bold">Order details</h2>
                </div>
                <button type="button" aria-label="Close new order form" onClick={() => setCreateOpen(false)} className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={20} /></button>
              </div>

              <form onSubmit={createOrder} className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Customer name"><input required value={createDraft.customer_name} onChange={(event) => setCreateDraft({ ...createDraft, customer_name: event.target.value })} /></Field>
                  <Field label="Customer phone"><input required type="tel" value={createDraft.customer_phone} onChange={(event) => setCreateDraft({ ...createDraft, customer_phone: event.target.value })} /></Field>
                  <Field label="Pickup address"><input required value={createDraft.pickup_address} onChange={(event) => setCreateDraft({ ...createDraft, pickup_address: event.target.value })} /></Field>
                  <Field label="Delivery address"><input required value={createDraft.dropoff_address} onChange={(event) => setCreateDraft({ ...createDraft, dropoff_address: event.target.value })} /></Field>
                  {user?.is_superuser && (
                    <Field label="Laundry location">
                      <select required value={locationId} onChange={(event) => setLocationId(event.target.value)}>
                        <option value="">Choose location</option>
                        {locations.map((location) => <option key={location.id} value={location.id}>{location.name}{location.region ? ` · ${location.region}` : ""}</option>)}
                      </select>
                    </Field>
                  )}
                  <Field label="Laundry service">
                    <select value={serviceId} onChange={(event) => {
                      const nextServiceId = event.target.value;
                      setServiceId(nextServiceId);
                      const chosen = services.find((service) => String(service.id) === nextServiceId);
                      if (chosen && !createDraft.price) setCreateDraft((current) => ({ ...current, price: String(chosen.price ?? "") }));
                    }}>
                      <option value="">Select later / not specified</option>
                      {services.map((service) => <option key={service.id} value={service.id}>{service.name} · {money(service.price)}</option>)}
                    </select>
                  </Field>
                  <Field label="Number of items"><input required type="number" min="1" value={createDraft.items} onChange={(event) => setCreateDraft({ ...createDraft, items: event.target.value })} /></Field>
                  <Field label="Estimated amount (KES)"><input type="number" min="0" step="0.01" value={createDraft.price} onChange={(event) => setCreateDraft({ ...createDraft, price: event.target.value })} /></Field>
                  <Field label="Payment method">
                    <select value={createDraft.payment_method} onChange={(event) => setCreateDraft({ ...createDraft, payment_method: event.target.value })}>
                      <option value="">Not recorded</option>
                      <option value="mpesa">M-Pesa</option>
                      <option value="card">Card</option>
                      <option value="cash">Cash</option>
                      <option value="bnpl">Buy now, pay later</option>
                    </select>
                  </Field>
                </div>
                <Field label="Laundry notes / order details">
                  <textarea rows={3} value={createDraft.description} onChange={(event) => setCreateDraft({ ...createDraft, description: event.target.value })} placeholder="Stains, garment handling, customer instructions…" />
                </Field>
                {catalogError && <p role="alert" className="text-sm text-amber-700">Service options could not be loaded: {catalogError}</p>}
                {!user?.is_superuser && !getLocationId(user) && <p role="alert" className="text-sm text-red-700">Assign this staff account to a laundry location before creating orders.</p>}
                {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
                <div className="flex justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <button type="button" disabled={saving} onClick={() => setCreateOpen(false)} className="h-10 rounded-lg border border-slate-200 px-4 text-sm font-semibold dark:border-slate-700">Cancel</button>
                  <button type="submit" disabled={saving || (!user?.is_superuser && !getLocationId(user)) || (user?.is_superuser && !locationId)} className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white disabled:opacity-50">
                    {saving ? <LoaderCircle size={16} className="animate-spin" /> : <Plus size={16} />} Create order
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}
      </main>
    </RouteGuard>
  );
}

function SummaryCard({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">{icon}</div>
      <div><p className="text-xs text-slate-500">{label}</p><p className="mt-0.5 text-xl font-bold">{value}</p></div>
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  const tone = status === "delivered"
    ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
    : status === "cancelled"
      ? "bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-300"
      : status === "ready"
        ? "bg-blue-50 text-blue-800 dark:bg-blue-950 dark:text-blue-300"
        : "bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300";
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${tone}`}>{statusLabel(status)}</span>;
}

function InfoCard({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
      <p className="flex items-center gap-2 text-xs font-medium text-slate-500">{icon}{label}</p>
      <p className="mt-1.5 break-words text-sm font-semibold">{value}</p>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5 text-sm">
      <span className="font-medium text-slate-700 dark:text-slate-300">{label}</span>
      <div className="[&_input]:h-10 [&_input]:w-full [&_input]:rounded-lg [&_input]:border [&_input]:border-slate-200 [&_input]:bg-white [&_input]:px-3 [&_input]:outline-none focus-within:[&_input]:border-emerald-600 dark:[&_input]:border-slate-700 dark:[&_input]:bg-slate-950 [&_select]:h-10 [&_select]:w-full [&_select]:rounded-lg [&_select]:border [&_select]:border-slate-200 [&_select]:bg-white [&_select]:px-3 [&_select]:outline-none dark:[&_select]:border-slate-700 dark:[&_select]:bg-slate-950 [&_textarea]:w-full [&_textarea]:rounded-lg [&_textarea]:border [&_textarea]:border-slate-200 [&_textarea]:bg-white [&_textarea]:px-3 [&_textarea]:py-2 [&_textarea]:outline-none focus-within:[&_textarea]:border-emerald-600 dark:[&_textarea]:border-slate-700 dark:[&_textarea]:bg-slate-950">
        {children}
      </div>
    </label>
  );
}
