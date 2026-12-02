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
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 sm:py-12">
      <div className="mx-auto max-w-xl">
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="bg-red-600 px-6 py-6 text-white">
            <div className="flex items-center gap-3">
              <span className="rounded-xl bg-white/15 p-2">
                <MapPin className="h-5 w-5" />
              </span>
              <div>
                <h1 className="text-xl font-bold">Share your pickup or delivery location</h1>
                <p className="mt-1 text-sm text-red-100">Wild Wash</p>
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-6">
            {loading ? (
              <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
                <LoaderCircle className="h-4 w-4 animate-spin" />
                Loading your appointment…
              </div>
            ) : error && !request ? (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                {error}
              </div>
            ) : request ? (
              <>
                <div className="mb-5 rounded-xl bg-slate-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Appointment</p>
                  <p className="mt-1 font-semibold">
                    {request.customer ? `${request.customer} — ` : ''}{request.title}
                  </p>
                  <p className="mt-1 text-sm text-slate-600">
                    {new Intl.DateTimeFormat('en-KE', {
                      weekday: 'long',
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    }).format(new Date(`${request.date}T00:00:00`))}
                    {' at '}
                    {request.time.slice(0, 5)}
                  </p>
                </div>

                <p className="mb-4 text-sm leading-6 text-slate-600">
                  Search for a nearby place, or use your current location. Move the map pin to the exact pickup or delivery point before sharing.
                </p>

                <form onSubmit={submitLocation} className="space-y-4">
                  <PickupMap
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
                    showCurrentLocation
                    markerTitle="Your pickup or delivery location"
                  />

                  <label className="block">
                    <span className="mb-1.5 block text-sm font-medium">Address or directions (optional)</span>
                    <textarea
                      rows={2}
                      maxLength={255}
                      value={address}
                      onChange={(event) => setAddress(event.target.value)}
                      placeholder="Building, gate, floor, or other helpful directions"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100"
                    />
                  </label>

                  {error && (
                    <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                      {error}
                    </div>
                  )}
                  {success && (
                    <p role="status" className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                      {success}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={!hasPin || saving}
                    className="w-full rounded-xl bg-red-600 px-4 py-3 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {saving ? 'Sharing location…' : 'Confirm and share location'}
                  </button>
                </form>
              </>
            ) : null}
          </div>
        </section>
        <p className="mt-4 text-center text-xs text-slate-500">
          Your location is only shared with Wild Wash to help complete this scheduled service.
        </p>
      </div>
    </main>
  );
}
