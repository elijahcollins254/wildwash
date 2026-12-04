'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  BriefcaseBusiness,
  Building2,
  Check,
  CheckCircle2,
  FileCheck2,
  HardHat,
  Image as ImageIcon,
  Loader2,
  LockKeyhole,
  MapPin,
  ShieldCheck,
  UploadCloud,
  UserRound,
  WashingMachine,
} from 'lucide-react';
import Image from 'next/image';
import { useDispatch } from 'react-redux';
import RouteGuard from '@/components/RouteGuard';
import { client } from '@/lib/api/client';
import { getStoredAuthState } from '@/lib/auth';
import { setAuth } from '@/redux/features/authSlice';
import type { AppDispatch } from '@/redux/store';

type PartnerApplication = {
  id: number;
  status: 'pending' | 'approved' | 'rejected';
  reviewer_notes: string;
  first_name: string;
  last_name: string;
  phone: string;
  email: string;
  business_name: string;
  business_type: string;
  location: string;
  pickup_address: string;
  service_area: string;
  machine_count: number;
  pickup_latitude: string | null;
  pickup_longitude: string | null;
  kyc_status: 'pending' | 'verified' | 'rejected' | null;
};

type ApplicationForm = {
  first_name: string;
  last_name: string;
  phone: string;
  email: string;
  business_name: string;
  business_type: string;
  location: string;
  pickup_address: string;
  service_area: string;
  machine_count: string;
  pickup_latitude: string;
  pickup_longitude: string;
};

type PartnerService = {
  id: number;
  name: string;
  price: number | string;
  is_active?: boolean;
};

type CreatedPartnerOrder = {
  order: { code: string };
  tracking_url: string;
  sms: { success: boolean; message: string };
};

const STEPS = [
  { title: 'Your details', icon: UserRound },
  { title: 'Your business', icon: Building2 },
  { title: 'Service setup', icon: MapPin },
  { title: 'Identity', icon: UserRound },
  { title: 'Review', icon: Check },
];

const EMPTY_FORM: ApplicationForm = {
  first_name: '',
  last_name: '',
  phone: '',
  email: '',
  business_name: '',
  business_type: '',
  location: '',
  pickup_address: '',
  service_area: '',
  machine_count: '1',
  pickup_latitude: '',
  pickup_longitude: '',
};

const MAX_SOURCE_ID_BYTES = 20 * 1024 * 1024;
const MAX_COMPRESSED_ID_BYTES = 400 * 1024;
const ID_IMAGE_MAX_DIMENSION = 1600;
const LAUNDRY_BUSINESS_TYPES = new Set(['Laundry shop', 'Home-based laundry']);
const FIELD_CLASS = 'mt-1.5 min-h-12 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-base text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:bg-slate-900';
const TEXTAREA_CLASS = 'mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-3 text-base text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:bg-slate-900';

function decodeImage(file: File): Promise<HTMLImageElement> {
  const imageUrl = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    const image = new window.Image();
    image.onload = () => {
      URL.revokeObjectURL(imageUrl);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(imageUrl);
      reject(new Error('This image could not be opened. Try saving it as a JPEG or PNG and upload it again.'));
    };
    image.src = imageUrl;
  });
}

function canvasToJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Your browser could not optimize this image. Try another photo.'));
    }, 'image/jpeg', quality);
  });
}

async function optimizeIdImage(file: File): Promise<File> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Use a JPEG, PNG, or WebP image for each side of your ID.');
  }
  if (file.size > MAX_SOURCE_ID_BYTES) {
    throw new Error('Choose an ID photo that is 20 MB or smaller.');
  }

  const image = await decodeImage(file);
  if (image.width * image.height > 25_000_000) {
    throw new Error('Each ID image must be 25 megapixels or smaller.');
  }

  const baseScale = Math.min(1, ID_IMAGE_MAX_DIMENSION / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Image processing is not available in this browser.');

  for (const scale of [1, 0.85, 0.7, 0.55]) {
    canvas.width = Math.max(1, Math.round(image.width * baseScale * scale));
    canvas.height = Math.max(1, Math.round(image.height * baseScale * scale));
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    for (const quality of [0.84, 0.76, 0.68]) {
      const blob = await canvasToJpeg(canvas, quality);
      if (blob.size <= MAX_COMPRESSED_ID_BYTES) {
        const baseName = file.name.replace(/\.[^.]+$/, '') || 'id-document';
        return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg', lastModified: Date.now() });
      }
    }
  }

  throw new Error('This photo is still too large after optimization. Try a clearer, closer photo in good lighting.');
}

function formatFileSize(bytes: number): string {
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function IdImageUploadCard({
  side,
  file,
  processing,
  disabled,
  onSelect,
}: {
  side: 'Front' | 'Back';
  file: File | null;
  processing: boolean;
  disabled: boolean;
  onSelect: (file: File | undefined) => void;
}): React.ReactElement {
  const [previewUrl, setPreviewUrl] = useState('');

  useEffect(() => {
    if (!file) {
      setPreviewUrl('');
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return (
    <label className="group flex min-h-32 cursor-pointer items-center gap-4 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-4 transition hover:border-blue-400 hover:bg-blue-50/50 focus-within:ring-4 focus-within:ring-blue-500/10 dark:border-slate-700 dark:bg-slate-950/60 dark:hover:border-blue-700 dark:hover:bg-blue-950/20">
      {previewUrl ? (
        <Image
          src={previewUrl}
          alt={`${side} side of selected ID`}
          width={112}
          height={72}
          unoptimized
          className="h-[72px] w-28 shrink-0 rounded-lg border border-slate-200 object-cover dark:border-slate-700"
        />
      ) : (
        <span className="flex h-[72px] w-28 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400 dark:border-slate-700 dark:bg-slate-900">
          <ImageIcon size={25} strokeWidth={1.7} />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-slate-900 dark:text-white">{side} of ID</span>
        <span className="mt-1 block break-words text-xs leading-5 text-slate-500 dark:text-slate-400">
          {processing ? 'Optimizing image for secure upload…' : file ? `Ready to upload · ${formatFileSize(file.size)}` : 'JPEG, PNG or WebP · tap to choose a photo'}
        </span>
        {!processing && (
          <span className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300">
            {file ? <FileCheck2 size={14} /> : <UploadCloud size={14} />}
            {file ? 'Replace photo' : 'Choose photo'}
          </span>
        )}
      </span>
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={disabled}
        onChange={(event) => {
          const selectedFile = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          onSelect(selectedFile);
        }}
        className="sr-only"
        aria-label={`Upload ${side.toLowerCase()} of ID`}
      />
    </label>
  );
}

function getApplications(data: unknown): PartnerApplication[] {
  if (Array.isArray(data)) return data as PartnerApplication[];
  if (data && typeof data === 'object' && Array.isArray((data as { results?: unknown }).results)) {
    return (data as { results: PartnerApplication[] }).results;
  }
  return [];
}

function getServices(data: unknown): PartnerService[] {
  const list = Array.isArray(data)
    ? data
    : data && typeof data === 'object' && Array.isArray((data as { results?: unknown }).results)
      ? (data as { results: PartnerService[] }).results
      : [];
  return (list as PartnerService[]).filter((service) => service.is_active !== false);
}

function PartnerOrderCreator({ pickupAddress }: { pickupAddress: string }): React.ReactElement {
  const [services, setServices] = useState<PartnerService[]>([]);
  const [selectedServices, setSelectedServices] = useState<number[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [items, setItems] = useState('1');
  const [createdOrder, setCreatedOrder] = useState<CreatedPartnerOrder | null>(null);
  const [loadingServices, setLoadingServices] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    client.get('/services/').then((data) => {
      if (active) setServices(getServices(data));
    }).catch((loadError) => {
      if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load services.');
    }).finally(() => {
      if (active) setLoadingServices(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const quantity = Number(items);
  const totalPrice = services.reduce((total, service) => (
    selectedServices.includes(service.id) ? total + Number(service.price) * quantity : total
  ), 0);

  const createOrder = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setCreatedOrder(null);
    if (!selectedServices.length) {
      setError('Select at least one service.');
      return;
    }
    if (!Number.isInteger(quantity) || quantity < 1) {
      setError('Enter a quantity of at least one.');
      return;
    }

    setSubmitting(true);
    try {
      const partnerAddress = pickupAddress.trim() || 'Partner location';
      const response = await client.post('/orders/partner-create/', {
        order_type: 'partner',
        drop_off_type: 'walk_in',
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim(),
        services: selectedServices,
        service_quantities: selectedServices.map((serviceId) => ({
          service_id: serviceId,
          quantity,
        })),
        items: quantity,
        price: totalPrice,
        pickup_address: partnerAddress,
        dropoff_address: deliveryAddress.trim() || `Customer collection at ${partnerAddress}`,
      }) as CreatedPartnerOrder;
      setCreatedOrder(response);
      setCustomerName('');
      setCustomerPhone('');
      setDeliveryAddress('');
      setItems('1');
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Unable to create the order.');
    } finally {
      setSubmitting(false);
    }
  };

  const copyTrackingLink = async () => {
    if (!createdOrder) return;
    try {
      await navigator.clipboard.writeText(createdOrder.tracking_url);
      setCopied(true);
    } catch {
      setError('Could not copy the tracking link. You can select and copy it below.');
    }
  };

  return (
    <section className="mt-8 border-t border-slate-200 pt-7 text-left dark:border-slate-700">
      <h2 className="text-xl font-bold text-slate-900 dark:text-white">Create a customer order</h2>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
        The customer does not need an account. We’ll text their tracking link to the phone number provided.
      </p>

      {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">{error}</p>}

      {createdOrder ? (
        <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950/30">
          <p className="font-semibold text-emerald-800 dark:text-emerald-200">Order {createdOrder.order.code} created.</p>
          <p role={createdOrder.sms.success ? 'status' : 'alert'} className="mt-1 text-sm text-emerald-800 dark:text-emerald-200">
            {createdOrder.sms.success ? 'Tracking SMS sent to the customer.' : `The order was created, but the SMS was not sent: ${createdOrder.sms.message}`}
          </p>
          <a href={createdOrder.tracking_url} className="mt-3 block break-all text-sm text-blue-700 underline dark:text-blue-300">
            {createdOrder.tracking_url}
          </a>
          <button type="button" onClick={() => void copyTrackingLink()} className="mt-3 rounded-lg border border-emerald-700 px-3 py-2 text-sm font-semibold text-emerald-800 dark:border-emerald-300 dark:text-emerald-200">
            {copied ? 'Copied' : 'Copy tracking link'}
          </button>
          <button type="button" onClick={() => { setCreatedOrder(null); setCopied(false); }} className="ml-3 text-sm font-semibold text-slate-700 underline dark:text-slate-200">
            Create another order
          </button>
        </div>
      ) : (
        <form onSubmit={(event) => void createOrder(event)} className="mt-5 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-slate-700 dark:text-slate-200">Customer name
              <input value={customerName} onChange={(event) => setCustomerName(event.target.value)} required maxLength={200} className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 dark:border-slate-700 dark:bg-slate-950" />
            </label>
            <label className="text-sm font-medium text-slate-700 dark:text-slate-200">Customer phone
              <input type="tel" value={customerPhone} onChange={(event) => setCustomerPhone(event.target.value)} required className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 dark:border-slate-700 dark:bg-slate-950" placeholder="+254..." />
            </label>
          </div>

          <fieldset>
            <legend className="text-sm font-semibold text-slate-700 dark:text-slate-200">Services</legend>
            {loadingServices ? (
              <p className="mt-2 text-sm text-slate-500">Loading services…</p>
            ) : services.length ? (
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {services.map((service) => (
                  <label key={service.id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-700">
                    <span className="flex items-center gap-2">
                      <input type="checkbox" checked={selectedServices.includes(service.id)} onChange={(event) => {
                        setSelectedServices((current) => event.target.checked
                          ? [...current, service.id]
                          : current.filter((id) => id !== service.id));
                      }} />
                      {service.name}
                    </span>
                    <span className="text-slate-500">KES {Number(service.price).toLocaleString()}</span>
                  </label>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-sm text-amber-700">No active services are available.</p>
            )}
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-slate-700 dark:text-slate-200">Quantity
              <input type="number" min="1" step="1" value={items} onChange={(event) => setItems(event.target.value)} required className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 dark:border-slate-700 dark:bg-slate-950" />
            </label>
            <div className="flex items-end pb-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
              Estimated total: KES {totalPrice.toLocaleString()}
            </div>
          </div>

          <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">Delivery address <span className="font-normal text-slate-500">(optional; defaults to customer collection)</span>
            <input value={deliveryAddress} onChange={(event) => setDeliveryAddress(event.target.value)} className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 dark:border-slate-700 dark:bg-slate-950" />
          </label>

          <button type="submit" disabled={submitting || loadingServices || services.length === 0} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-blue-600 px-5 font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60">
            {submitting ? 'Creating order…' : 'Create order and text customer'}
          </button>
        </form>
      )}
    </section>
  );
}

export default function PartnerOnboarding(): React.ReactElement {
  const router = useRouter();
  const dispatch = useDispatch<AppDispatch>();
  const [form, setForm] = useState<ApplicationForm>(EMPTY_FORM);
  const [step, setStep] = useState(0);
  const [application, setApplication] = useState<PartnerApplication | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState('');
  const [locationError, setLocationError] = useState('');
  const [frontIdImage, setFrontIdImage] = useState<File | null>(null);
  const [backIdImage, setBackIdImage] = useState<File | null>(null);
  const [processingImage, setProcessingImage] = useState<'front' | 'back' | null>(null);

  useEffect(() => {
    let active = true;
    const loadOnboarding = async () => {
      try {
        const [profile, applicationData] = await Promise.all([
          client.get('/users/me/'),
          client.get('/users/partner-applications/'),
        ]);
        if (!active) return;
        const latestApplication = getApplications(applicationData)[0];
        setApplication(latestApplication ?? null);
        const storedAuth = getStoredAuthState();
        if (storedAuth?.token) {
          dispatch(setAuth({ user: profile, token: storedAuth.token }));
        }
        setForm((current) => ({
          ...current,
          first_name: latestApplication?.first_name ?? profile.first_name ?? '',
          last_name: latestApplication?.last_name ?? profile.last_name ?? '',
          phone: latestApplication?.phone ?? profile.phone ?? '',
          email: latestApplication?.email ?? profile.email ?? '',
          business_name: latestApplication?.business_name ?? profile.business_name ?? '',
          business_type: latestApplication?.business_type ?? profile.business_type ?? '',
          location: latestApplication?.location ?? profile.location ?? '',
          pickup_address: latestApplication?.pickup_address ?? profile.pickup_address ?? '',
          service_area: latestApplication?.service_area ?? profile.service_area ?? '',
          machine_count: LAUNDRY_BUSINESS_TYPES.has(latestApplication?.business_type ?? profile.business_type ?? '')
            ? String((latestApplication?.machine_count ?? profile.machine_count) || 1)
            : '0',
          pickup_latitude: latestApplication ? latestApplication.pickup_latitude ?? '' : profile.pickup_latitude == null ? '' : String(profile.pickup_latitude),
          pickup_longitude: latestApplication ? latestApplication.pickup_longitude ?? '' : profile.pickup_longitude == null ? '' : String(profile.pickup_longitude),
        }));
      } catch (loadError) {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : 'Unable to load your partner application.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadOnboarding();
    return () => {
      active = false;
    };
  }, [dispatch]);

  const progress = useMemo(() => ((step + 1) / STEPS.length) * 100, [step]);
  const update = (field: keyof ApplicationForm, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
    setError('');
  };

  const selectIdImage = async (
    file: File | undefined,
    side: 'front' | 'back',
    setImage: (file: File | null) => void,
  ) => {
    if (!file) {
      setImage(null);
      return;
    }
    setProcessingImage(side);
    setError('');
    try {
      setImage(await optimizeIdImage(file));
    } catch (imageError) {
      setImage(null);
      setError(imageError instanceof Error ? imageError.message : 'Unable to optimize this ID photo.');
    } finally {
      setProcessingImage(null);
    }
  };

  const validateStep = (): boolean => {
    const requiredByStep: (keyof ApplicationForm)[][] = [
      ['first_name', 'last_name', 'phone', 'email'],
      ['business_name', 'business_type'],
      ['location', 'pickup_address', 'service_area'],
      [],
      [],
    ];
    const missing = requiredByStep[step].find((field) => !form[field].trim());
    if (missing) {
      setError('Please complete all required fields before continuing.');
      return false;
    }
    if (step === 2 && LAUNDRY_BUSINESS_TYPES.has(form.business_type)
      && (!Number.isInteger(Number(form.machine_count)) || Number(form.machine_count) < 1)) {
      setError('Enter at least one washing machine.');
      return false;
    }
    if (step === 3 && (!frontIdImage || !backIdImage)) {
      setError('Upload both the front and back of your ID.');
      return false;
    }
    if (step === 0 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      setError('Enter a valid email address.');
      return false;
    }
    return true;
  };

  const useCurrentLocation = () => {
    setLocationError('');
    if (!navigator.geolocation) {
      setLocationError('Location sharing is not available in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        update('pickup_latitude', coords.latitude.toFixed(6));
        update('pickup_longitude', coords.longitude.toFixed(6));
      },
      () => setLocationError('Could not get your location. You can continue without a map pin.'),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const submitApplication = async () => {
    if (!frontIdImage || !backIdImage) {
      setError('Upload both the front and back of your ID.');
      setStep(3);
      return;
    }
    if (processingImage) {
      setError('Wait for your ID photo to finish optimizing before submitting.');
      setStep(3);
      return;
    }
    if (!accepted) {
      setError('Please confirm the information is accurate before submitting.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const applicationData = new FormData();
      Object.entries(form).forEach(([key, value]) => {
        if (value) applicationData.append(key, value);
      });
      applicationData.set('machine_count', String(Number(form.machine_count)));
      if (form.pickup_latitude) applicationData.set('pickup_latitude', form.pickup_latitude);
      if (form.pickup_longitude) applicationData.set('pickup_longitude', form.pickup_longitude);
      applicationData.append('id_front_image', frontIdImage);
      applicationData.append('id_back_image', backIdImage);
      const submitted = await client.post('/users/partner-applications/', applicationData);
      setApplication(submitted);
    } catch (submitError) {
      const message = submitError instanceof Error ? submitError.message : 'Unable to submit your application.';
      setError(/413/.test(message)
        ? 'The server rejected the upload even after photo optimization. Please try again later or contact support so the upload limit can be checked.'
        : message);
    } finally {
      setSubmitting(false);
    }
  };

  const captureLocation = form.pickup_latitude && form.pickup_longitude;

  return (
    <RouteGuard>
      <main className="min-h-[calc(100vh-160px)] bg-[radial-gradient(ellipse_at_top_left,_var(--tw-gradient-stops))] from-blue-100/70 via-slate-50 to-slate-100 px-3 py-5 dark:from-blue-950/30 dark:via-slate-950 dark:to-slate-950 sm:px-6 sm:py-10">
        <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] lg:items-start">
          <aside className="overflow-hidden rounded-3xl bg-slate-950 p-6 text-white shadow-xl shadow-slate-300/40 dark:shadow-black/30 sm:p-8 lg:sticky lg:top-8">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-blue-100">
              <ShieldCheck size={14} /> Wild Wash partner network
            </div>
            <h1 className="mt-6 max-w-md text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
              Grow your service business with a better way to work.
            </h1>
            <p className="mt-4 max-w-md text-sm leading-6 text-slate-300">
              Join a verified network for home and business services. Complete your profile and our team will review your application.
            </p>

            <div className="mt-7 grid gap-3 sm:grid-cols-3 lg:grid-cols-1">
              {[
                { icon: BriefcaseBusiness, title: 'Many service types', detail: 'One place to register your business' },
                { icon: BadgeCheck, title: 'Verified onboarding', detail: 'Clear identity and business checks' },
                { icon: HardHat, title: 'Ready for real work', detail: 'Share your coverage and capacity' },
              ].map(({ icon: Icon, title, detail }) => (
                <div key={title} className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.06] p-3.5">
                  <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-500/15 text-blue-200">
                    <Icon size={18} />
                  </span>
                  <span>
                    <span className="block text-sm font-semibold">{title}</span>
                    <span className="mt-0.5 block text-xs leading-5 text-slate-400">{detail}</span>
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-7 flex items-center gap-3 border-t border-white/10 pt-5 text-xs leading-5 text-slate-400">
              <LockKeyhole size={16} className="shrink-0 text-emerald-300" />
              Your identity documents are handled securely and reviewed only for verification.
            </div>
          </aside>

          <div className="min-w-0">
          <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-xl shadow-slate-200/60 dark:border-slate-800 dark:bg-slate-900 dark:shadow-black/20">
            {application && application.status !== 'rejected' ? (
              <section className="px-6 py-10 text-center sm:px-10">
                <div className={`mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full ${application.status === 'approved' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300' : 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300'}`}>
                  {application.status === 'approved' ? <CheckCircle2 size={32} /> : <Loader2 size={30} className="animate-spin" />}
                </div>
                <p className="text-sm font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-300">
                  Partner application
                </p>
                <h1 className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
                  {application.status === 'approved' ? 'You’re approved!' : 'Application received'}
                </h1>
                <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-slate-600 dark:text-slate-300">
                  {application.status === 'approved'
                    ? 'Your partner profile is ready. Open your washer dashboard to start managing orders.'
                    : 'Our team will review your details. You can return to this page any time to check your application status.'}
                </p>
                {application.kyc_status && (
                  <p className="mt-3 text-sm font-medium text-slate-600 dark:text-slate-300">
                    ID verification: {application.kyc_status === 'verified' ? 'Verified' : application.kyc_status === 'rejected' ? 'Needs attention' : 'Pending review'}
                  </p>
                )}
                {application.status === 'approved' && (
                  <>
                    <Link href="/staff/washer" className="mt-7 inline-flex min-h-12 items-center justify-center rounded-xl bg-blue-600 px-6 font-semibold text-white hover:bg-blue-700">
                      Open partner dashboard
                      <ArrowRight className="ml-2" size={18} />
                    </Link>
                    <PartnerOrderCreator pickupAddress={application.pickup_address} />
                  </>
                )}
              </section>
            ) : loading ? (
              <div className="flex min-h-72 items-center justify-center text-blue-600">
                <Loader2 className="animate-spin" />
                <span className="ml-3 text-sm font-medium text-slate-600 dark:text-slate-300">Loading your application…</span>
              </div>
            ) : (
              <>
                <header className="border-b border-slate-100 px-5 pb-5 pt-6 dark:border-slate-800 sm:px-8">
                  <div className="mb-5 flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-950 text-white shadow-lg shadow-blue-900/15">
                      <WashingMachine size={22} />
                    </span>
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-blue-700 dark:text-blue-300">Partner registration</p>
                      <h2 className="text-lg font-bold text-slate-900 dark:text-white">Create your business profile</h2>
                    </div>
                  </div>
                  <div className="mb-3 flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                    <span>Step {step + 1} of {STEPS.length}</span>
                    <span>{STEPS[step].title}</span>
                  </div>
                  <div
                    className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
                    role="progressbar"
                    aria-label="Partner application progress"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={progress}
                  >
                    <div className="h-full rounded-full bg-blue-600 transition-all duration-300" style={{ width: `${progress}%` }} />
                  </div>
                  <div className="mt-4 grid grid-cols-5 gap-1">
                    {STEPS.map((item, index) => {
                      const StepIcon = item.icon;
                      return (
                        <div key={item.title} className={`flex flex-col items-center gap-1 text-center text-[10px] sm:text-xs ${index <= step ? 'font-semibold text-blue-700 dark:text-blue-300' : 'text-slate-400'}`}>
                          <span className={`flex h-8 w-8 items-center justify-center rounded-full ${index <= step ? 'bg-blue-100 dark:bg-blue-900/40' : 'bg-slate-100 dark:bg-slate-800'}`}>
                            <StepIcon size={15} />
                          </span>
                          <span>{item.title}</span>
                        </div>
                      );
                    })}
                  </div>
                </header>

                <section className="px-5 py-6 sm:px-8 sm:py-8">
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                    {step === 0 && 'How can we reach you?'}
                    {step === 1 && 'Tell us about your business'}
                    {step === 2 && 'Where will you serve customers?'}
                    {step === 3 && 'Verify your identity'}
                    {step === 4 && 'Review your application'}
                  </h2>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    {step === 0 && 'Use your own contact details. We’ll use these for application updates.'}
                    {step === 1 && 'These details will appear on your partner profile after approval.'}
                    {step === 2 && 'Help customers and our team understand your location and capacity.'}
                    {step === 3 && 'Upload clear photos of both sides of your government-issued ID.'}
                    {step === 4 && 'Check your details before sending them to our review team.'}
                  </p>

                  {application?.status === 'rejected' && (
                    <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                      <p className="font-semibold">Your previous application was not approved.</p>
                      <p className="mt-1">{application.reviewer_notes || 'Please review your details and resubmit your application.'}</p>
                      <p className="mt-1">You can update the information below and send it for another review.</p>
                    </div>
                  )}

                  {error && <div role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">{error}</div>}

                  {step === 0 && (
                    <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <label className="text-sm font-medium text-slate-700 dark:text-slate-200">First name
                        <input autoComplete="given-name" value={form.first_name} onChange={(event) => update('first_name', event.target.value)} className={FIELD_CLASS} required />
                      </label>
                      <label className="text-sm font-medium text-slate-700 dark:text-slate-200">Last name
                        <input autoComplete="family-name" value={form.last_name} onChange={(event) => update('last_name', event.target.value)} className={FIELD_CLASS} required />
                      </label>
                      <label className="text-sm font-medium text-slate-700 dark:text-slate-200">Phone number
                        <input type="tel" autoComplete="tel" value={form.phone} onChange={(event) => update('phone', event.target.value)} className={FIELD_CLASS} required />
                      </label>
                      <label className="text-sm font-medium text-slate-700 dark:text-slate-200">Email address
                        <input type="email" autoComplete="email" value={form.email} onChange={(event) => update('email', event.target.value)} className={FIELD_CLASS} required />
                      </label>
                    </div>
                  )}

                  {step === 1 && (
                    <div className="mt-6 space-y-4">
                      <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">Business or laundry name
                        <input autoComplete="organization" value={form.business_name} onChange={(event) => update('business_name', event.target.value)} className={FIELD_CLASS} placeholder="e.g. Fresh & Fold Laundry" required />
                      </label>
                      <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">Primary service category
                        <select value={form.business_type} onChange={(event) => {
                          const businessType = event.target.value;
                          update('business_type', businessType);
                          update('machine_count', LAUNDRY_BUSINESS_TYPES.has(businessType) ? (Number(form.machine_count) > 0 ? form.machine_count : '1') : '0');
                        }} className={FIELD_CLASS} required>
                          <option value="">Select your primary service</option>
                          <optgroup label="Cleaning and laundry">
                            <option value="Laundry shop">Laundry shop</option>
                            <option value="Home-based laundry">Home-based laundry</option>
                            <option value="Residential cleaning">Residential cleaning</option>
                            <option value="Commercial cleaning">Commercial cleaning</option>
                            <option value="Carpet and upholstery cleaning">Carpet and upholstery cleaning</option>
                            <option value="Window and facade cleaning">Window and facade cleaning</option>
                          </optgroup>
                          <optgroup label="Repairs and maintenance">
                            <option value="Plumbing">Plumbing</option>
                            <option value="Electrical services">Electrical services</option>
                            <option value="Appliance repair">Appliance repair</option>
                            <option value="HVAC and refrigeration">HVAC and refrigeration</option>
                            <option value="Handyman services">Handyman services</option>
                            <option value="Carpentry and furniture assembly">Carpentry and furniture assembly</option>
                            <option value="Painting and decorating">Painting and decorating</option>
                            <option value="Roofing and waterproofing">Roofing and waterproofing</option>
                            <option value="Flooring and tiling">Flooring and tiling</option>
                            <option value="Home renovation and construction">Home renovation and construction</option>
                          </optgroup>
                          <optgroup label="Installation and specialist services">
                            <option value="Solar installation">Solar installation</option>
                            <option value="Security and CCTV installation">Security and CCTV installation</option>
                            <option value="Internet and network installation">Internet and network installation</option>
                            <option value="Smart home installation">Smart home installation</option>
                            <option value="Doors, locks and glazing">Doors, locks and glazing</option>
                            <option value="Pest control and fumigation">Pest control and fumigation</option>
                          </optgroup>
                          <optgroup label="Moving and property services">
                            <option value="Moving and relocation">Moving and relocation</option>
                            <option value="Packing and storage">Packing and storage</option>
                            <option value="Gardening and landscaping">Gardening and landscaping</option>
                            <option value="Pool maintenance">Pool maintenance</option>
                            <option value="Waste collection">Waste collection</option>
                            <option value="Water delivery">Water delivery</option>
                            <option value="Hotel or hospitality">Hotel or hospitality</option>
                            <option value="Other home service">Other home service</option>
                          </optgroup>
                        </select>
                      </label>
                      <div className="flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50/70 p-4 text-sm leading-5 text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-200">
                        <BriefcaseBusiness size={18} className="mt-0.5 shrink-0" />
                        <span>Choose the service that best describes your business. If you provide several services, select your primary category.</span>
                      </div>
                    </div>
                  )}

                  {step === 2 && (
                    <div className="mt-6 space-y-4">
                      <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">Town or area
                        <input autoComplete="address-level2" value={form.location} onChange={(event) => update('location', event.target.value)} className={FIELD_CLASS} placeholder="e.g. Westlands, Nairobi" required />
                      </label>
                      <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">Business / service address
                        <textarea autoComplete="street-address" rows={2} value={form.pickup_address} onChange={(event) => update('pickup_address', event.target.value)} className={TEXTAREA_CLASS} placeholder="Building, street and any directions" required />
                      </label>
                      <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">Areas you can serve
                        <textarea rows={2} value={form.service_area} onChange={(event) => update('service_area', event.target.value)} className={TEXTAREA_CLASS} placeholder="List neighbourhoods or nearby areas" required />
                      </label>
                      {LAUNDRY_BUSINESS_TYPES.has(form.business_type) ? (
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">Number of washing machines
                          <input type="number" min="1" step="1" value={form.machine_count} onChange={(event) => update('machine_count', event.target.value)} className={FIELD_CLASS} required />
                        </label>
                      ) : (
                        <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm leading-5 text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                          <BriefcaseBusiness size={18} className="mt-0.5 shrink-0 text-blue-600 dark:text-blue-300" />
                          <span>Your service coverage and business location help our team understand where your services are available.</span>
                        </div>
                      )}
                      <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                        <p className="text-sm font-medium text-slate-700 dark:text-slate-200">Map pin <span className="font-normal text-slate-500">(optional)</span></p>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{captureLocation ? `${form.pickup_latitude}, ${form.pickup_longitude}` : 'A pin helps us locate your business or service base.'}</p>
                        <button type="button" onClick={useCurrentLocation} className="mt-3 inline-flex min-h-10 items-center rounded-lg border border-blue-200 px-3 text-sm font-semibold text-blue-700 hover:bg-blue-50 dark:border-blue-900 dark:text-blue-300 dark:hover:bg-blue-950/40">
                          <MapPin size={16} className="mr-2" /> Use my current location
                        </button>
                        {locationError && <p role="status" className="mt-2 text-xs text-amber-700 dark:text-amber-300">{locationError}</p>}
                      </div>
                    </div>
                  )}

                  {step === 3 && (
                    <div className="mt-6 space-y-4">
                      <p className="flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50/70 p-4 text-sm leading-5 text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-200">
                        <LockKeyhole size={17} className="mt-0.5 shrink-0" />
                        <span>ID photos are securely stored for partner verification and can only be viewed by authorized reviewers. Choose JPEG, PNG, or WebP images up to 20 MB; they are optimized on your device before upload.</span>
                      </p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <IdImageUploadCard
                          side="Front"
                          file={frontIdImage}
                          processing={processingImage === 'front'}
                          disabled={processingImage !== null}
                          onSelect={(file) => void selectIdImage(file, 'front', setFrontIdImage)}
                        />
                        <IdImageUploadCard
                          side="Back"
                          file={backIdImage}
                          processing={processingImage === 'back'}
                          disabled={processingImage !== null}
                          onSelect={(file) => void selectIdImage(file, 'back', setBackIdImage)}
                        />
                      </div>
                    </div>
                  )}

                  {step === 4 && (
                    <div className="mt-6 space-y-3">
                      {[
                        ['Contact', `${form.first_name} ${form.last_name} · ${form.phone} · ${form.email}`],
                        ['Business', `${form.business_name} · ${form.business_type}`],
                        ['Location', `${form.location} · ${form.pickup_address}`],
                        ['Service area', `${form.service_area}${LAUNDRY_BUSINESS_TYPES.has(form.business_type) ? ` · ${form.machine_count} machine(s)` : ''}`],
                        ['Identity documents', frontIdImage && backIdImage ? `Front and back attached · ${formatFileSize(frontIdImage.size)} + ${formatFileSize(backIdImage.size)}` : 'Both sides required'],
                      ].map(([label, value]) => (
                        <div key={label} className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</p>
                          <p className="mt-1 break-words text-sm text-slate-800 dark:text-slate-100">{value}</p>
                        </div>
                      ))}
                      <label className="flex items-start gap-3 rounded-xl bg-slate-50 p-4 text-sm leading-5 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        <input type="checkbox" checked={accepted} onChange={(event) => { setAccepted(event.target.checked); setError(''); }} className="mt-1 h-4 w-4 accent-blue-600" />
                        <span>I confirm these details are accurate and agree that Wild Wash may contact me about this application.</span>
                      </label>
                    </div>
                  )}

                  <div className="mt-8 flex gap-3">
                    {step > 0 && (
                      <button type="button" onClick={() => { setStep((current) => current - 1); setError(''); }} className="inline-flex min-h-12 flex-1 items-center justify-center rounded-xl border border-slate-300 px-4 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
                        <ArrowLeft size={18} className="mr-2" /> Back
                      </button>
                    )}
                    {step < STEPS.length - 1 ? (
                      <button type="button" onClick={() => { if (validateStep()) setStep((current) => current + 1); }} className="inline-flex min-h-12 flex-1 items-center justify-center rounded-xl bg-blue-600 px-4 font-semibold text-white hover:bg-blue-700">
                        Continue <ArrowRight size={18} className="ml-2" />
                      </button>
                    ) : (
                      <button type="button" onClick={() => void submitApplication()} disabled={submitting} className="inline-flex min-h-12 flex-1 items-center justify-center rounded-xl bg-blue-600 px-4 font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60">
                        {submitting ? <><Loader2 size={18} className="mr-2 animate-spin" /> Sending…</> : 'Submit application'}
                      </button>
                    )}
                  </div>
                </section>
              </>
            )}
          </div>
          <p className="mt-5 text-center text-xs text-slate-500 dark:text-slate-400">
            Already a partner? <button type="button" onClick={() => router.push('/staff/washer')} className="font-semibold text-blue-700 hover:underline dark:text-blue-300">Open your dashboard</button>
          </p>
        </div>
        </div>
      </main>
    </RouteGuard>
  );
}
