'use client';

import dynamic from 'next/dynamic';
import { useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, CalendarDays, CheckCircle2, LoaderCircle, MapPin, Plus, X } from 'lucide-react';
import { useGetServicesQuery } from '@/redux/services/apiSlice';

const PickupMap = dynamic(() => import('@/components/PickupMap'), { ssr: false });
const API_BASE = process.env.NEXT_PUBLIC_API_BASE || '';
const DEFAULT_POSITION: [number, number] = [-1.286389, 36.817223];

const ORDER_SOURCE_OPTIONS = [
  { value: 'tiktok', label: 'TikTok' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'poster', label: 'Poster' },
  { value: 'referral', label: 'Referral' },
] as const;
type OrderSource = (typeof ORDER_SOURCE_OPTIONS)[number]['value'];

function getNairobiDateKey(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Nairobi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function getNairobiTime(): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Nairobi',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.hour}:${values.minute}`;
}

function getApiError(value: unknown): string {
  if (!value || typeof value !== 'object') return 'Unable to send your booking request.';
  const data = value as Record<string, unknown>;
  if (typeof data.detail === 'string') return data.detail;
  for (const [field, message] of Object.entries(data)) {
    const firstMessage = Array.isArray(message) ? message[0] : message;
    if (typeof firstMessage === 'string') {
      const fieldLabel = field === 'non_field_errors' ? '' : `${field.replaceAll('_', ' ')}: `;
      return `${fieldLabel}${firstMessage}`;
    }
  }
  return 'Unable to send your booking request.';
}

export default function ScheduleBookingPage() {
  const [serviceSelections, setServiceSelections] = useState<(number | '')[]>(['']);
  const [customer, setCustomer] = useState('');
  const [phone, setPhone] = useState('');
  const [source, setSource] = useState<OrderSource | ''>('');
  const [building, setBuilding] = useState('');
  const [street, setStreet] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [position, setPosition] = useState<[number, number]>(DEFAULT_POSITION);
  const [hasPin, setHasPin] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [smsSent, setSmsSent] = useState(false);
  const [error, setError] = useState('');
  const { data: services = [], isLoading: loadingServices, isError: servicesError } = useGetServicesQuery();
  const selectedServiceIds = serviceSelections.filter((id): id is number => id !== '');
  const selectedServices = selectedServiceIds.flatMap((id) => {
    const service = services.find((item) => item.id === id);
    return service ? [service] : [];
  });
  const title = selectedServices.map((service) => service.name).join(', ').slice(0, 100);
  const today = getNairobiDateKey();

  async function submitBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step < 3) {
      if (step === 1 && selectedServiceIds.length === 0) {
        setError('Choose at least one service to continue.');
        return;
      }
      setStep((current) => (current + 1) as 2 | 3);
      setError('');
      return;
    }
    if (!hasPin || saving || selectedServiceIds.length === 0) return;

    setSaving(true);
    setError('');
    try {
      const response = await fetch(`${API_BASE}/orders/scheduled/book/`, {
        method: 'POST',
        cache: 'no-store',
        credentials: 'omit',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          services: selectedServiceIds,
          customer: customer.trim(),
          phone: phone.trim(),
          source,
          building: building.trim(),
          street: street.trim(),
          location_latitude: position[0],
          location_longitude: position[1],
          date,
          time,
        }),
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) throw new Error(getApiError(result));
      setSmsSent(
        !!result && typeof result === 'object' && 'sms_sent' in result && result.sms_sent === true,
      );
      setSubmitted(true);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to send your booking request.');
    } finally {
      setSaving(false);
    }
  }

  function resetForm() {
    setServiceSelections(['']);
    setCustomer('');
    setPhone('');
    setSource('');
    setBuilding('');
    setStreet('');
    setDate('');
    setTime('');
    setPosition(DEFAULT_POSITION);
    setHasPin(false);
    setStep(1);
    setError('');
    setSubmitted(false);
    setSmsSent(false);
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 dark:bg-slate-950 dark:text-white sm:px-6 sm:py-12">
      <div className="mx-auto max-w-3xl">
        <header className="mb-6 border-b border-slate-200 pb-5 dark:border-slate-800">
          <p className="text-sm font-bold uppercase tracking-wide text-red-600 dark:text-red-400">WildWash</p>
          <h1 className="mt-2 text-3xl font-bold">Book a service</h1>
          <p className="mt-2 max-w-xl text-sm text-slate-600 dark:text-slate-300">
            Complete the three steps to book your pickup or delivery.
          </p>
        </header>

        {submitted ? (
          <section className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm dark:border-emerald-900 dark:bg-slate-900 sm:p-8">
            <div className="flex items-start gap-4">
              <CheckCircle2 className="mt-0.5 h-7 w-7 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div>
                <h2 className="text-xl font-bold">Your service is booked</h2>
                <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
                  Thanks, {customer}. Your {title.toLowerCase()} booking is saved.
                </p>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                  {smsSent
                    ? `A confirmation SMS with your booking details was sent to ${phone}.`
                    : `We could not send the confirmation SMS to ${phone}. Please contact our team to confirm your details.`}
                </p>
                <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
                  {new Intl.DateTimeFormat('en-KE', {
                    weekday: 'long',
                    month: 'long',
                    day: 'numeric',
                    year: 'numeric',
                    timeZone: 'Africa/Nairobi',
                  }).format(new Date(`${date}T12:00:00+03:00`))} at {time} EAT
                </p>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{building}, {street}</p>
                <button
                  type="button"
                  onClick={resetForm}
                  className="mt-6 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700"
                >
                  Book another service
                </button>
              </div>
            </div>
          </section>
        ) : (
          <form onSubmit={submitBooking} className="space-y-6">
            <ol aria-label="Booking progress" className="grid grid-cols-3 gap-2">
              {[
                ['1', 'Service & contact'],
                ['2', 'Date & time'],
                ['3', 'Location'],
              ].map(([number, label], index) => {
                const stepNumber = index + 1;
                const isCurrent = step === stepNumber;
                const isComplete = step > stepNumber;
                return (
                  <li
                    key={number}
                    aria-current={isCurrent ? 'step' : undefined}
                    className={`border-b-2 pb-2 text-xs font-semibold sm:text-sm ${
                      isCurrent
                        ? 'border-red-600 text-red-700 dark:text-red-400'
                        : isComplete
                          ? 'border-emerald-500 text-emerald-700 dark:text-emerald-400'
                          : 'border-slate-200 text-slate-400 dark:border-slate-700'
                    }`}
                  >
                    <span className="mr-1.5">{number}</span>{label}
                  </li>
                );
              })}
            </ol>

            {step === 1 && (
              <section className="space-y-4" aria-labelledby="booking-step-title">
                <h2 id="booking-step-title" className="text-lg font-semibold">Service and contact</h2>
              <fieldset className="space-y-3">
                <legend className="mb-1.5 block text-sm font-medium">Choose your service(s)</legend>
                {serviceSelections.map((selectedId, index) => {
                  const selectedElsewhere = new Set(
                    serviceSelections.filter((id, otherIndex) => otherIndex !== index && id !== ''),
                  );
                  return (
                    <div key={index} className="flex items-end gap-2">
                      <label className="block min-w-0 flex-1">
                        <span className="mb-1.5 block text-sm text-slate-600 dark:text-slate-300">
                          Service {index + 1}
                        </span>
                        <select
                          required
                          value={selectedId}
                          disabled={loadingServices || servicesError}
                          onChange={(event) => {
                            const value = event.target.value;
                            setServiceSelections((current) => current.map((id, row) => (
                              row === index ? (value ? Number(value) : '') : id
                            )));
                            setError('');
                          }}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:disabled:bg-slate-800"
                        >
                          <option value="">
                            {loadingServices ? 'Loading services…' : 'Select a service'}
                          </option>
                          {services
                            .filter((service) => !selectedElsewhere.has(service.id) || service.id === selectedId)
                            .map((service) => (
                              <option key={service.id} value={service.id}>
                                {service.name} — KSh {service.price}
                              </option>
                            ))}
                        </select>
                      </label>
                      {serviceSelections.length > 1 && (
                        <button
                          type="button"
                          aria-label={`Remove service ${index + 1}`}
                          onClick={() => setServiceSelections((current) => current.filter((_, row) => row !== index))}
                          className="mb-0.5 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          <X aria-hidden="true" className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  );
                })}
                <button
                  type="button"
                  disabled={
                    loadingServices
                    || servicesError
                    || serviceSelections[serviceSelections.length - 1] === ''
                    || serviceSelections.length >= services.length
                  }
                  onClick={() => setServiceSelections((current) => [...current, ''])}
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40"
                >
                  <Plus aria-hidden="true" className="h-4 w-4" />
                  Add another service
                </button>
                {servicesError ? (
                  <p role="alert" className="text-sm text-red-700 dark:text-red-300">
                    We couldn’t load the service list. Please refresh and try again.
                  </p>
                ) : !loadingServices && services.length === 0 ? (
                  <p className="text-sm text-slate-500">No services are available right now.</p>
                ) : null}
                {selectedServices.length > 0 && (
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                    Estimated total: KSh {selectedServices.reduce((total, service) => total + Number(service.price), 0).toFixed(2)}
                  </p>
                )}
              </fieldset>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium">Your name</span>
                  <input
                    required
                    maxLength={80}
                    autoComplete="name"
                    value={customer}
                    onChange={(event) => setCustomer(event.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100 dark:border-slate-700 dark:bg-slate-900 dark:focus:ring-red-950"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium">Phone number</span>
                  <input
                    required
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    maxLength={20}
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    placeholder="+254 712 345 678"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100 dark:border-slate-700 dark:bg-slate-900 dark:focus:ring-red-950"
                  />
                </label>
              </div>
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium">How did you hear about us? <span className="font-normal text-slate-500">(optional)</span></span>
                <select
                  value={source}
                  onChange={(event) => setSource(event.target.value as OrderSource | '')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm outline-none focus:border-red-500 dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value="">Select a source</option>
                  {ORDER_SOURCE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </label>
              </section>
            )}

            {step === 2 && (
              <section className="space-y-4" aria-labelledby="booking-step-title">
              <h2 id="booking-step-title" className="text-lg font-semibold">Choose a date and time</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">Times are shown in East Africa Time (EAT).</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium">Preferred date</span>
                  <span className="relative block">
                    <CalendarDays aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      required
                      type="date"
                      min={today}
                      value={date}
                      onChange={(event) => setDate(event.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white py-3 pl-10 pr-3 text-sm outline-none focus:border-red-500 dark:border-slate-700 dark:bg-slate-900"
                    />
                  </span>
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium">Preferred time</span>
                  <input
                    required
                    type="time"
                    min={date === today ? getNairobiTime() : undefined}
                    value={time}
                    onChange={(event) => setTime(event.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm outline-none focus:border-red-500 dark:border-slate-700 dark:bg-slate-900"
                  />
                </label>
              </div>
              </section>
            )}

            {step === 3 && (
              <section className="space-y-4" aria-labelledby="booking-step-title">
              <div>
                <h2 className="text-lg font-semibold">Pickup or delivery location</h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Enter the building and street, then place the pin on the map.</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium">Building / estate</span>
                  <input
                    required
                    maxLength={100}
                    autoComplete="address-line2"
                    value={building}
                    onChange={(event) => setBuilding(event.target.value)}
                    placeholder="Building or estate name"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100 dark:border-slate-700 dark:bg-slate-900 dark:focus:ring-red-950"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium">Street</span>
                  <input
                    required
                    maxLength={255}
                    autoComplete="address-line1"
                    value={street}
                    onChange={(event) => setStreet(event.target.value)}
                    placeholder="Street or road"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100 dark:border-slate-700 dark:bg-slate-900 dark:focus:ring-red-950"
                  />
                </label>
              </div>
              <PickupMap
                className="w-full"
                mapClassName="h-[320px] w-full rounded-xl sm:h-[380px]"
                position={position}
                hasPin={hasPin}
                onChange={(nextPosition) => {
                  setPosition(nextPosition);
                  setHasPin(true);
                }}
                onPlaceSelected={(placeAddress, nextPosition) => {
                  setStreet(placeAddress);
                  setPosition(nextPosition);
                  setHasPin(true);
                }}
                onCurrentLocationSelected={(currentPosition) => {
                  setPosition(currentPosition);
                  setHasPin(true);
                }}
                showPlaceSearch
                showCurrentLocation
                currentLocationControl="button"
                markerTitle="Customer pickup or delivery location"
              />
              <p className={`flex items-center gap-2 text-sm ${hasPin ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}`}>
                <MapPin className="h-4 w-4 shrink-0" />
                {hasPin ? `Pin set at ${position[0].toFixed(5)}, ${position[1].toFixed(5)}` : 'A map pin is required to send your request.'}
              </p>
              </section>
            )}

            {error && (
              <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
                {error}
              </p>
            )}

            <div className="flex gap-3">
              {step > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setStep((current) => (current - 1) as 1 | 2);
                    setError('');
                  }}
                  disabled={saving}
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-slate-300 px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <ArrowLeft className="h-4 w-4" /> Back
                </button>
              )}
              <button
                type="submit"
                disabled={(step === 3 && !hasPin) || saving}
                className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-lg bg-red-600 px-5 py-3 text-sm font-bold text-white hover:bg-red-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-red-200 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 dark:disabled:bg-slate-700 dark:disabled:text-slate-300"
              >
                {saving && <LoaderCircle className="h-4 w-4 animate-spin" />}
                {saving
                  ? 'Booking service…'
                  : step < 3
                    ? <>Continue <ArrowRight className="h-4 w-4" /></>
                    : 'Book service'}
              </button>
            </div>
            {step === 3 && (
              <p className="text-center text-xs text-slate-500 dark:text-slate-400">
                Your booking is confirmed when you select Book service.
              </p>
            )}
          </form>
        )}
      </div>
    </main>
  );
}