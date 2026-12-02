'use client';

import dynamic from 'next/dynamic';
import { useParams } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, LoaderCircle, MapPin } from 'lucide-react';

const PickupMap = dynamic(() => import('@/components/PickupMap'), { ssr: false });
const API_BASE = process.env.NEXT_PUBLIC_API_BASE || '';
const DEFAULT_POSITION: [number, number] = [-1.286389, 36.817223];

type LocationRequest = {
  title: string;
  customer: string;
  date: string;
  time: string;
  location: string;
  latitude: number | null;
  longitude: number | null;
  confirmed_at: string | null;
};

function isLocationRequest(value: unknown): value is LocationRequest {
  if (!value || typeof value !== 'object') return false;
  const data = value as Record<string, unknown>;
  return (
    typeof data.title === 'string' &&
    typeof data.customer === 'string' &&
    typeof data.date === 'string' &&
    typeof data.time === 'string' &&
    typeof data.location === 'string' &&
    (typeof data.latitude === 'number' || data.latitude === null) &&
    (typeof data.longitude === 'number' || data.longitude === null) &&
    (typeof data.confirmed_at === 'string' || data.confirmed_at === null)
  );
}

async function requestLocation(token: string, method: 'GET' | 'POST', body?: object) {
  const response = await fetch(
    `${API_BASE}/orders/scheduled/location/${encodeURIComponent(token)}/`,
    {
      method,
      cache: 'no-store',
      credentials: 'omit',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    },
  );
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(result?.detail || 'Unable to access this location request.');
  }
  return result;
}

export default function ScheduleLocationPage() {
  const params = useParams<{ token: string }>();
  const token = params.token;
  const [request, setRequest] = useState<LocationRequest | null>(null);
  const [position, setPosition] = useState<[number, number]>(DEFAULT_POSITION);
  const [hasPin, setHasPin] = useState(false);
  const [address, setAddress] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let active = true;
    requestLocation(token, 'GET')
      .then((payload: unknown) => {
        if (!isLocationRequest(payload)) {
          throw new Error('The location request returned invalid details.');
        }
        if (!active) return;
        setRequest(payload);
        setAddress(payload.location);
        if (payload.latitude !== null && payload.longitude !== null) {
          setPosition([payload.latitude, payload.longitude]);
          setHasPin(true);
        }
        if (payload.confirmed_at) {
          setSuccess('A location has already been shared. You can update it and confirm again.');
        }
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : 'Unable to load this location request.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  async function submitLocation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hasPin || saving) return;

    setSaving(true);
    setError('');
    setSuccess('');
    try {
      await requestLocation(token, 'POST', {
        address: address.trim(),
        latitude: position[0],
        longitude: position[1],
      });
      setSuccess('Thanks! Your pickup/delivery location has been shared.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to share your location.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="fixed inset-0 h-[100dvh] overflow-hidden bg-slate-100 p-2 text-slate-900 sm:p-4">
      <section className="mx-auto flex h-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <header className="flex flex-none items-center gap-3 border-b border-slate-200 px-4 py-3 sm:px-5">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-red-50 text-red-600">
            <MapPin className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h1 className="text-lg font-bold leading-tight sm:text-xl">Confirm your pickup location</h1>
            <p className="text-sm text-slate-600">Choose a place or use your current location.</p>
          </div>
        </header>

        {loading ? (
          <div className="flex flex-1 items-center justify-center gap-3 text-base text-slate-600">
            <LoaderCircle className="h-5 w-5 animate-spin" />
            Loading your appointment…
          </div>
        ) : error && !request ? (
          <div role="alert" className="m-4 rounded-xl border border-red-200 bg-red-50 p-4 text-base text-red-800">
            {error}
          </div>
        ) : request ? (
          <form onSubmit={submitLocation} className="flex min-h-0 flex-1 flex-col gap-2 p-2 sm:gap-3 sm:p-3">
            <div className="flex flex-none items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Appointment</p>
                <p className="truncate text-sm font-semibold sm:text-base">
                  {request.customer ? `${request.customer} — ` : ''}{request.title}
                </p>
              </div>
              <p className="shrink-0 text-right text-xs font-medium text-slate-600 sm:text-sm">
                {new Intl.DateTimeFormat('en-KE', {
                  day: 'numeric',
                  month: 'short',
                }).format(new Date(`${request.date}T00:00:00`))}
                <br />
                {request.time.slice(0, 5)}
              </p>
            </div>

            <PickupMap
              className="min-h-0 flex-1"
              mapClassName="h-full min-h-[190px] w-full rounded-xl"
              position={position}
              hasPin={hasPin}
              onChange={(nextPosition) => {
                setPosition(nextPosition);
                setHasPin(true);
              }}
              onPlaceSelected={(placeAddress, nextPosition) => {
                setAddress(placeAddress);
                setPosition(nextPosition);
                setHasPin(true);
              }}
              onCurrentLocationSelected={(currentPosition) => {
                setAddress('');
                setPosition(currentPosition);
                setHasPin(true);
              }}
              showPlaceSearch
              overlayPlaceSearch
              showCurrentLocation
              currentLocationControl="checkbox"
              markerTitle="Your pickup or delivery location"
            />

            <label className="flex flex-none items-center gap-2">
              <span className="shrink-0 text-sm font-semibold">Address/details</span>
              <input
                maxLength={255}
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                placeholder="Building, gate, or floor (optional)"
                className="h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100"
              />
            </label>

            <div aria-live="polite" className="flex-none">
              {error && (
                <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                  {error}
                </p>
              )}
              {success && (
                <p role="status" className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  {success}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={!hasPin || saving}
              className="min-h-14 w-full flex-none rounded-xl bg-red-600 px-4 py-3 text-base font-bold text-white shadow-sm hover:bg-red-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-red-200 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
            >
              {saving ? 'Sharing location…' : 'Confirm and share location'}
            </button>
          </form>
        ) : null}
      </section>
    </main>
  );
}
