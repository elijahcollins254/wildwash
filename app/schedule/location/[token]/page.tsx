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
    <main className="min-h-screen bg-slate-100 px-2 py-2 text-slate-900 sm:px-4 sm:py-4">
      <section className="mx-auto max-w-5xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <header className="flex items-center gap-2 border-b border-slate-200 px-3 py-2 sm:gap-3 sm:px-5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600">
            <MapPin className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h1 className="text-sm font-bold leading-tight sm:text-lg">Confirm your service location</h1>
            <p className="text-[11px] text-slate-600 sm:text-xs">Search an address, tap the map, or use your current location.</p>
          </div>
        </header>

        {loading ? (
          <div className="flex min-h-40 items-center justify-center gap-3 text-base text-slate-600">
            <LoaderCircle className="h-5 w-5 animate-spin" />
            Loading your appointment…
          </div>
        ) : error && !request ? (
          <div role="alert" className="m-3 rounded-xl border border-red-200 bg-red-50 p-3 text-base text-red-800">
            {error}
          </div>
        ) : request ? (
          <form onSubmit={submitLocation} className="flex flex-col gap-2 p-2 sm:p-3">
            <div className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-1">
              <div className="min-w-0">
                <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-500 sm:text-[10px]">Appointment</p>
                <p className="truncate text-xs font-semibold sm:text-sm">
                  {request.customer ? `${request.customer} — ` : ''}{request.title}
                </p>
              </div>
              <p className="shrink-0 text-right text-[10px] font-medium leading-tight text-slate-600 sm:text-xs">
                {new Intl.DateTimeFormat('en-KE', {
                  day: 'numeric',
                  month: 'short',
                }).format(new Date(`${request.date}T00:00:00`))}
                <br />
                {request.time.slice(0, 5)}
              </p>
            </div>

            <PickupMap
              className="w-full"
              mapClassName="h-[52vh] min-h-[340px] max-h-[560px] w-full rounded-xl sm:h-[58vh] sm:min-h-[420px] sm:max-h-[640px]"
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

            <label className="block">
              <span className="mb-1 block text-xs font-semibold sm:text-sm">Address or access details <span className="font-normal text-slate-500">(optional)</span></span>
              <input
                maxLength={255}
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                placeholder="Building, gate, floor, or other helpful details"
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100"
              />
            </label>

            <div aria-live="polite">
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
              className="min-h-12 w-full rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-red-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-red-200 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 sm:text-base"
            >
              {saving ? 'Sharing location…' : 'Confirm and share location'}
            </button>
          </form>
        ) : null}
      </section>
    </main>
  );
}
