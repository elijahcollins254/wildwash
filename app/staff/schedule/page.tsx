'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import RouteGuard from '@/components/RouteGuard';
import { client } from '@/lib/api/client';
import { ArrowLeft, CalendarDays, Clock3, MapPin, Phone } from 'lucide-react';

type AssignedScheduleEntry = {
  id: number;
  title: string;
  customer: string;
  phone: string;
  location: string;
  location_latitude: number | null;
  location_longitude: number | null;
  location_confirmed_at: string | null;
  reference: string;
  date: string;
  time: string;
  completed: boolean;
};

function isAssignedScheduleEntry(value: unknown): value is AssignedScheduleEntry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Record<string, unknown>;
  return typeof entry.id === 'number'
    && typeof entry.title === 'string'
    && typeof entry.customer === 'string'
    && typeof entry.phone === 'string'
    && typeof entry.location === 'string'
    && (typeof entry.location_latitude === 'number' || entry.location_latitude === null)
    && (typeof entry.location_longitude === 'number' || entry.location_longitude === null)
    && (typeof entry.location_confirmed_at === 'string' || entry.location_confirmed_at === null)
    && typeof entry.reference === 'string'
    && typeof entry.date === 'string'
    && typeof entry.time === 'string'
    && typeof entry.completed === 'boolean';
}

function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function dateFromKey(value: string) {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function StaffSchedule() {
  const [entries, setEntries] = useState<AssignedScheduleEntry[]>([]);
  const [selectedDate, setSelectedDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    setSelectedDate(dateKey(tomorrow));

    client.get('/orders/scheduled/')
      .then((response: unknown) => {
        if (!Array.isArray(response) || !response.every(isAssignedScheduleEntry)) {
          throw new Error('The schedule API returned an invalid response.');
        }
        if (active) setEntries(response);
      })
      .catch((loadError: unknown) => {
        console.error('Unable to load assigned schedule entries.', loadError);
        if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load your schedule.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const dayEntries = useMemo(
    () => entries.filter((entry) => entry.date === selectedDate).sort((a, b) => a.time.localeCompare(b.time)),
    [entries, selectedDate],
  );
  const selectedDateLabel = selectedDate
    ? new Intl.DateTimeFormat('en', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(dateFromKey(selectedDate))
    : 'Loading…';

  function changeDay(amount: number) {
    if (!selectedDate) return;
    const date = dateFromKey(selectedDate);
    date.setDate(date.getDate() + amount);
    setSelectedDate(dateKey(date));
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 dark:bg-slate-950 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl">
        <Link href="/" className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-red-600 dark:text-slate-300">
          <ArrowLeft className="h-4 w-4" /> Home
        </Link>
        <header className="mb-6 rounded-2xl bg-slate-900 p-5 text-white sm:p-6">
          <p className="text-sm font-semibold text-red-300">Your assigned visits</p>
          <h1 className="mt-1 text-2xl font-bold">Team schedule</h1>
          <p className="mt-2 text-sm text-slate-300">Only orders assigned to you or one of your teams appear here.</p>
        </header>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-5 w-5 text-red-600 dark:text-red-400" />
              <h2 className="font-semibold text-slate-900 dark:text-white">{selectedDateLabel}</h2>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => changeDay(-1)} aria-label="Previous day" className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">Previous</button>
              <button
                type="button"
                onClick={() => {
                  const tomorrow = new Date();
                  tomorrow.setDate(tomorrow.getDate() + 1);
                  setSelectedDate(dateKey(tomorrow));
                }}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 dark:border-slate-700 dark:text-red-400 dark:hover:bg-red-950/30"
              >
                Tomorrow
              </button>
              <button type="button" onClick={() => changeDay(1)} aria-label="Next day" className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">Next</button>
            </div>
          </div>
          <label className="mt-4 block">
            <span className="mb-1.5 block text-xs font-medium text-slate-500">Choose a date</span>
            <input
              type="date"
              value={selectedDate}
              onChange={(event) => setSelectedDate(event.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </label>
        </section>

        {error && <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">{error}</div>}

        <section aria-label={`Schedule for ${selectedDateLabel}`} className="mt-4 space-y-3">
          {loading ? (
            <p className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">Loading your assigned schedule…</p>
          ) : dayEntries.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-900">
              <CalendarDays className="mx-auto mb-2 h-7 w-7 text-slate-400" />
              <h2 className="font-semibold text-slate-900 dark:text-white">No assigned visits for this day</h2>
              <p className="mt-1 text-sm text-slate-500">When an administrator assigns an order to you or your team, it will appear here.</p>
            </div>
          ) : dayEntries.map((entry) => {
            const mapQuery = entry.location_latitude !== null && entry.location_longitude !== null
              ? `${entry.location_latitude},${entry.location_longitude}`
              : entry.location;
            const mapUrl = mapQuery
              ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`
              : '';
            return (
              <article key={entry.id} className={`rounded-2xl border p-4 shadow-sm dark:bg-slate-900 ${entry.completed ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-900' : 'border-slate-200 bg-white dark:border-slate-800'}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-semibold text-slate-900 dark:text-white">{entry.title}</h3>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{entry.customer || 'Customer'}</p>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-slate-600 dark:text-slate-300">
                    <Clock3 className="h-4 w-4" /> {entry.time.slice(0, 5)}
                  </span>
                </div>
                {entry.reference && <p className="mt-2 text-xs text-slate-500">Reference: {entry.reference}</p>}
                {entry.location && (
                  <a
                    href={mapUrl || undefined}
                    target={mapUrl ? '_blank' : undefined}
                    rel={mapUrl ? 'noreferrer' : undefined}
                    className="mt-3 inline-flex items-start gap-2 text-sm text-slate-700 underline decoration-slate-300 underline-offset-2 hover:text-red-600 dark:text-slate-300"
                  >
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                    <span>{entry.location}</span>
                  </a>
                )}
                {!entry.location && mapUrl && (
                  <a href={mapUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-red-600 dark:text-red-400">
                    <MapPin className="h-4 w-4" /> Open customer pin in Maps
                  </a>
                )}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                  {entry.phone ? (
                    <a href={`tel:${entry.phone.replace(/[^\d+]/g, '')}`} className="inline-flex items-center gap-2 text-sm font-semibold text-red-600 dark:text-red-400">
                      <Phone className="h-4 w-4" /> Call {entry.customer || 'customer'}
                    </a>
                  ) : <span className="text-sm text-slate-500">No phone number provided</span>}
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${entry.completed ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'}`}>
                    {entry.completed ? 'Completed' : 'To do'}
                  </span>
                </div>
              </article>
            );
          })}
        </section>
      </div>
    </main>
  );
}

export default function StaffSchedulePage() {
  return (
    <RouteGuard requireStaff>
      <StaffSchedule />
    </RouteGuard>
  );
}
