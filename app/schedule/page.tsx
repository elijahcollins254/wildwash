'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';

type ScheduledOrder = {
  id: string;
  title: string;
  customer: string;
  reference: string;
  date: string;
  time: string;
  completed: boolean;
};

type OrderFilter = 'all' | 'upcoming' | 'completed';

const STORAGE_KEY = 'wildwash-scheduled-orders';
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function fromDateKey(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function isScheduledOrder(value: unknown): value is ScheduledOrder {
  if (!value || typeof value !== 'object') return false;
  const order = value as Record<string, unknown>;
  return (
    typeof order.id === 'string' &&
    typeof order.title === 'string' &&
    typeof order.customer === 'string' &&
    typeof order.reference === 'string' &&
    typeof order.date === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(order.date) &&
    typeof order.time === 'string' &&
    typeof order.completed === 'boolean'
  );
}

function formatDate(date: Date, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('en', options).format(date);
}

export default function SchedulePage() {
  const [orders, setOrders] = useState<ScheduledOrder[]>([]);
  const [selectedDate, setSelectedDate] = useState('');
  const [visibleMonth, setVisibleMonth] = useState<Date | null>(null);
  const [filter, setFilter] = useState<OrderFilter>('all');
  const [showForm, setShowForm] = useState(false);
  const [postponingId, setPostponingId] = useState<string | null>(null);
  const [postponeDate, setPostponeDate] = useState('');
  const [storageReady, setStorageReady] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    title: '',
    customer: '',
    reference: '',
    date: '',
    time: '09:00',
  });

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      const parsed: unknown = saved ? JSON.parse(saved) : [];
      if (!Array.isArray(parsed) || !parsed.every(isScheduledOrder)) {
        throw new Error('Saved schedule data is invalid.');
      }

      const today = toDateKey(new Date());
      setOrders(parsed);
      setSelectedDate(today);
      setVisibleMonth(fromDateKey(today));
      setForm((current) => ({ ...current, date: today }));
      setStorageReady(true);
    } catch (loadError) {
      console.error('Unable to load scheduled orders.', loadError);
      setError('Your saved schedule could not be loaded. Check this browser’s storage settings and reload.');
    }
  }, []);

  useEffect(() => {
    if (!storageReady) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(orders));
    } catch (saveError) {
      console.error('Unable to save scheduled orders.', saveError);
      setStorageReady(false);
      setError('Changes could not be saved to this device. Check available browser storage and reload.');
    }
  }, [orders, storageReady]);

  const calendarDays = useMemo(() => {
    if (!visibleMonth) return [];
    const firstOfMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1);
    const mondayOffset = (firstOfMonth.getDay() + 6) % 7;
    const firstDay = new Date(firstOfMonth);
    firstDay.setDate(firstDay.getDate() - mondayOffset);

    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(firstDay);
      date.setDate(firstDay.getDate() + index);
      return date;
    });
  }, [visibleMonth]);

  const selectedOrders = useMemo(
    () =>
      orders
        .filter((order) => order.date === selectedDate)
        .filter((order) => {
          if (filter === 'completed') return order.completed;
          if (filter === 'upcoming') return !order.completed;
          return true;
        })
        .sort((a, b) => a.time.localeCompare(b.time)),
    [filter, orders, selectedDate],
  );

  const upcomingCount = orders.filter((order) => !order.completed).length;
  const completedCount = orders.filter((order) => order.completed).length;

  function changeMonth(amount: number) {
    if (!visibleMonth) return;
    setVisibleMonth(new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + amount, 1));
  }

  function submitOrder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!storageReady) return;

    const scheduledOrder: ScheduledOrder = {
      ...form,
      id: crypto.randomUUID(),
      title: form.title.trim(),
      customer: form.customer.trim(),
      reference: form.reference.trim(),
      completed: false,
    };

    setOrders((current) => [...current, scheduledOrder]);
    setSelectedDate(scheduledOrder.date);
    setVisibleMonth(fromDateKey(scheduledOrder.date));
    setForm((current) => ({
      ...current,
      title: '',
      customer: '',
      reference: '',
      date: scheduledOrder.date,
    }));
    setShowForm(false);
  }

  function toggleCompleted(id: string) {
    setOrders((current) =>
      current.map((order) => (order.id === id ? { ...order, completed: !order.completed } : order)),
    );
  }

  function savePostponement(id: string) {
    if (!postponeDate) return;
    setOrders((current) =>
      current.map((order) => (order.id === id ? { ...order, date: postponeDate, completed: false } : order)),
    );
    setSelectedDate(postponeDate);
    setVisibleMonth(fromDateKey(postponeDate));
    setPostponingId(null);
    setPostponeDate('');
  }

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 dark:bg-slate-950 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <header className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-red-600 dark:text-red-400">
              <CalendarDays className="h-4 w-4" />
              SCHEDULE
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-4xl">
              Order calendar
            </h1>
            <p className="mt-2 text-slate-600 dark:text-slate-400">
              Plan upcoming orders, move dates when plans change, and keep track of completed work.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowForm((open) => !open)}
            disabled={!storageReady}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-3 font-semibold text-white shadow-sm transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {showForm ? <X className="h-5 w-5" /> : <Plus className="h-5 w-5" />}
            {showForm ? 'Close form' : 'Add scheduled order'}
          </button>
        </header>

        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-sm text-slate-500 dark:text-slate-400">Scheduled orders</p>
            <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{upcomingCount}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-sm text-slate-500 dark:text-slate-400">Completed</p>
            <p className="mt-1 text-2xl font-bold text-emerald-600">{completedCount}</p>
          </div>
          <div className="col-span-2 rounded-2xl border border-red-100 bg-red-50 p-4 dark:border-red-950 dark:bg-red-950/30 sm:col-span-1">
            <p className="text-sm text-red-700 dark:text-red-300">Your schedule stays on this device</p>
            <p className="mt-1 text-xs text-red-600/80 dark:text-red-300/70">It is not shared with your Wild Wash account.</p>
          </div>
        </div>

        {error && (
          <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
            {error}
          </div>
        )}

        {showForm && (
          <form
            onSubmit={submitOrder}
            className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6"
          >
            <div className="mb-5 flex items-center gap-3">
              <span className="rounded-xl bg-red-100 p-2 text-red-600 dark:bg-red-950 dark:text-red-300">
                <CalendarPlus className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-semibold text-slate-900 dark:text-white">Schedule an order</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">Add the order details and choose a date and time.</p>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <label className="sm:col-span-2 lg:col-span-2">
                <span className="mb-1.5 block text-sm font-medium">Order or service</span>
                <input
                  required
                  maxLength={100}
                  value={form.title}
                  onChange={(event) => setForm({ ...form, title: event.target.value })}
                  placeholder="e.g. Weekly laundry pickup"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100 dark:border-slate-700 dark:bg-slate-950 dark:focus:ring-red-950"
                />
              </label>
              <label>
                <span className="mb-1.5 block text-sm font-medium">Customer</span>
                <input
                  maxLength={80}
                  value={form.customer}
                  onChange={(event) => setForm({ ...form, customer: event.target.value })}
                  placeholder="Name (optional)"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100 dark:border-slate-700 dark:bg-slate-950 dark:focus:ring-red-950"
                />
              </label>
              <label>
                <span className="mb-1.5 block text-sm font-medium">Order reference</span>
                <input
                  maxLength={40}
                  value={form.reference}
                  onChange={(event) => setForm({ ...form, reference: event.target.value })}
                  placeholder="Optional"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100 dark:border-slate-700 dark:bg-slate-950 dark:focus:ring-red-950"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label>
                  <span className="mb-1.5 block text-sm font-medium">Date</span>
                  <input
                    required
                    type="date"
                    min={toDateKey(new Date())}
                    value={form.date}
                    onChange={(event) => setForm({ ...form, date: event.target.value })}
                    className="w-full rounded-xl border border-slate-300 bg-white px-2 py-2.5 text-sm outline-none focus:border-red-500 dark:border-slate-700 dark:bg-slate-950"
                  />
                </label>
                <label>
                  <span className="mb-1.5 block text-sm font-medium">Time</span>
                  <input
                    required
                    type="time"
                    value={form.time}
                    onChange={(event) => setForm({ ...form, time: event.target.value })}
                    className="w-full rounded-xl border border-slate-300 bg-white px-2 py-2.5 text-sm outline-none focus:border-red-500 dark:border-slate-700 dark:bg-slate-950"
                  />
                </label>
              </div>
            </div>
            <div className="mt-5 flex justify-end">
              <button type="submit" className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700">
                <Plus className="h-4 w-4" />
                Save order
              </button>
            </div>
          </form>
        )}

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(320px,0.9fr)]">
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-4 dark:border-slate-800 sm:px-6">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  {visibleMonth ? formatDate(visibleMonth, { month: 'long', year: 'numeric' }) : 'Calendar'}
                </h2>
                <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">Select a day to see its schedule</p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Previous month"
                  onClick={() => changeMonth(-1)}
                  className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const today = toDateKey(new Date());
                    setSelectedDate(today);
                    setVisibleMonth(fromDateKey(today));
                  }}
                  className="rounded-lg px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50"
                >
                  Today
                </button>
                <button
                  type="button"
                  aria-label="Next month"
                  onClick={() => changeMonth(1)}
                  className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="grid grid-cols-7 border-b border-slate-100 dark:border-slate-800">
              {WEEKDAYS.map((day) => (
                <div key={day} className="py-3 text-center text-xs font-semibold uppercase tracking-wide text-slate-400">
                  {day}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {calendarDays.map((date) => {
                const dateKey = toDateKey(date);
                const isCurrentMonth = visibleMonth?.getMonth() === date.getMonth();
                const isSelected = selectedDate === dateKey;
                const isToday = toDateKey(new Date()) === dateKey;
                const count = orders.filter((order) => order.date === dateKey && !order.completed).length;
                return (
                  <button
                    type="button"
                    key={dateKey}
                    onClick={() => {
                      setSelectedDate(dateKey);
                      if (!isCurrentMonth) {
                        setVisibleMonth(new Date(date.getFullYear(), date.getMonth(), 1));
                      }
                    }}
                    aria-label={`${formatDate(date, { weekday: 'long', month: 'long', day: 'numeric' })}${count ? `, ${count} scheduled` : ''}`}
                    aria-pressed={isSelected}
                    className={`relative flex min-h-16 flex-col items-center border-b border-r border-slate-100 p-2 text-sm transition hover:bg-red-50 dark:border-slate-800 dark:hover:bg-red-950/30 sm:min-h-24 sm:items-start sm:p-3 ${
                      isSelected ? 'bg-red-50 dark:bg-red-950/30' : 'bg-white dark:bg-slate-900'
                    } ${!isCurrentMonth ? 'text-slate-300 dark:text-slate-700' : 'text-slate-700 dark:text-slate-200'}`}
                  >
                    <span className={`flex h-7 w-7 items-center justify-center rounded-full text-sm ${isToday ? 'bg-red-600 font-bold text-white' : ''} ${isSelected && !isToday ? 'font-bold text-red-600 dark:text-red-400' : ''}`}>
                      {date.getDate()}
                    </span>
                    {count > 0 && (
                      <span className="mt-1 hidden max-w-full truncate rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-700 dark:bg-red-950 dark:text-red-300 sm:block">
                        {count} {count === 1 ? 'order' : 'orders'}
                      </span>
                    )}
                    {count > 0 && <span className="mt-1 h-1.5 w-1.5 rounded-full bg-red-500 sm:hidden" />}
                  </button>
                );
              })}
            </div>
          </section>

          <aside className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-100 px-5 py-5 dark:border-slate-800">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Day schedule</p>
                  <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                    {selectedDate ? formatDate(fromDateKey(selectedDate), { weekday: 'long', month: 'long', day: 'numeric' }) : 'Loading…'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setForm((current) => ({ ...current, date: selectedDate }));
                    setShowForm(true);
                  }}
                  disabled={!storageReady}
                  aria-label="Add order to selected day"
                  className="rounded-xl bg-red-50 p-2.5 text-red-600 hover:bg-red-100 disabled:opacity-50 dark:bg-red-950/50 dark:text-red-300 dark:hover:bg-red-950"
                >
                  <Plus className="h-5 w-5" />
                </button>
              </div>
              <div className="mt-4 flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                {([
                  ['all', 'All'],
                  ['upcoming', 'Scheduled'],
                  ['completed', 'Done'],
                ] as const).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setFilter(value)}
                    className={`flex-1 rounded-lg px-2 py-2 text-xs font-semibold transition ${filter === value ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3 p-4">
              {selectedOrders.length === 0 ? (
                <div className="px-3 py-10 text-center">
                  <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800">
                    <CalendarDays className="h-6 w-6" />
                  </div>
                  <p className="font-semibold text-slate-800 dark:text-slate-200">Nothing scheduled</p>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Add an order to this day to get started.</p>
                </div>
              ) : (
                selectedOrders.map((order) => (
                  <article
                    key={order.id}
                    className={`rounded-xl border p-4 ${order.completed ? 'border-emerald-200 bg-emerald-50/60 dark:border-emerald-900 dark:bg-emerald-950/20' : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'}`}
                  >
                    {postponingId === order.id ? (
                      <div className="space-y-3">
                        <label className="block text-sm font-medium">Choose a new date</label>
                        <input
                          type="date"
                          min={toDateKey(new Date())}
                          value={postponeDate}
                          onChange={(event) => setPostponeDate(event.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setPostponingId(null);
                              setPostponeDate('');
                            }}
                            className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => savePostponement(order.id)}
                            disabled={!postponeDate || !storageReady}
                            className="rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                          >
                            Save new date
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className={`truncate font-semibold ${order.completed ? 'text-slate-500 line-through dark:text-slate-400' : 'text-slate-900 dark:text-white'}`}>
                              {order.title}
                            </h3>
                            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                              <span className="inline-flex items-center gap-1">
                                <Clock3 className="h-3.5 w-3.5" />
                                {order.time}
                              </span>
                              {order.customer && <span>{order.customer}</span>}
                              {order.reference && <span>Ref: {order.reference}</span>}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleCompleted(order.id)}
                            aria-label={order.completed ? `Mark ${order.title} as not completed` : `Mark ${order.title} as completed`}
                            title={order.completed ? 'Mark as scheduled' : 'Mark as completed'}
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition ${order.completed ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-slate-300 text-transparent hover:border-emerald-500 hover:bg-emerald-50 dark:border-slate-600 dark:hover:bg-emerald-950'}`}
                          >
                            <Check className="h-4 w-4" />
                          </button>
                        </div>
                        {!order.completed && (
                          <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                            <button
                              type="button"
                              onClick={() => {
                                setPostponingId(order.id);
                                setPostponeDate(order.date);
                              }}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 transition hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              Postpone
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </article>
                ))
              )}
            </div>
            <div className="flex items-center gap-2 border-t border-slate-100 px-5 py-3 text-xs text-slate-400 dark:border-slate-800">
              <Check className="h-3.5 w-3.5 text-emerald-500" />
              Check an order to mark it completed
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
