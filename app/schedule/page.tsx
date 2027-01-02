'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import RouteGuard from '@/components/RouteGuard';
import { client } from '@/lib/api/client';
import {
  BellRing,
  CalendarDays,
  CalendarPlus,
  Check,
  ListTodo,
  ChevronLeft,
  ChevronRight,
  Clock3,
  MapPin,
  MessageSquareText,
  Pencil,
  Phone,
  Plus,
  Route as RouteIcon,
  RotateCcw,
  Search,
  Share2,
  Trash2,
  Users,
  X,
} from 'lucide-react';

type ScheduledOrder = {
  id: number;
  order_code: string;
  title: string;
  customer: string;
  source: string;
  phone: string;
  building: string;
  street: string;
  location: string;
  location_latitude: number | null;
  location_longitude: number | null;
  location_confirmed_at: string | null;
  reference: string;
  date: string;
  time: string;
  completed: boolean;
  automatic_reminder_enabled: boolean;
  reminder_lead_minutes: number;
  reminder_message: string;
  reminder_template: number | null;
  reminder_sent_at: string | null;
  automatic_reminder_sent_at: string | null;
  automatic_reminder_last_error: string;
  rating_request_sent_at?: string | null;
  rating_request_last_error?: string;
  rating_template: number | null;
  assigned_staff: number[];
  assigned_teams: number[];
  services: number[];
  service_details: Array<{ id: number; name: string; price: string | number }>;
  estimated_total: string | number;
  rider_sms_sent?: boolean | null;
  customer_rating?: {
    rating: number;
    feedback: string;
    created_at: string;
    updated_at: string;
  } | null;
};

type ServiceOption = {
  id: number;
  name: string;
  price: number;
};

type StaffOption = {
  id: number;
  name: string;
  roles: string[];
  staff_type: string;
};

type ScheduleTeam = {
  id: number;
  name: string;
  members: number[];
  member_details: StaffOption[];
};

type ScheduleSource = {
  id: number;
  name: string;
};

type ScheduleMessageTemplate = {
  id: number;
  name: string;
  category: 'reminder' | 'rating';
  message: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

type OrderFilter = 'all' | 'upcoming' | 'completed';
type SearchStatusFilter = 'all' | 'uncompleted' | 'completed';

const ORDER_SOURCE_OPTIONS = [
  { value: 'tiktok', label: 'TikTok' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'poster', label: 'Poster' },
  { value: 'referral', label: 'Referral' },
] as const;

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const REMINDER_LEAD_OPTIONS = [
  { value: 1440, label: '1 day before' },
  { value: 720, label: '12 hours before' },
  { value: 360, label: '6 hours before' },
  { value: 180, label: '3 hours before' },
  { value: 120, label: '2 hours before' },
  { value: 60, label: '1 hour before' },
  { value: 0, label: 'At scheduled time' },
];

function isStaffOption(value: unknown): value is StaffOption {
  if (!value || typeof value !== 'object') return false;
  const staff = value as Record<string, unknown>;
  return typeof staff.id === 'number'
    && typeof staff.name === 'string'
    && Array.isArray(staff.roles)
    && staff.roles.every((role) => typeof role === 'string')
    && typeof staff.staff_type === 'string';
}

function isScheduleTeam(value: unknown): value is ScheduleTeam {
  if (!value || typeof value !== 'object') return false;
  const team = value as Record<string, unknown>;
  return typeof team.id === 'number'
    && typeof team.name === 'string'
    && Array.isArray(team.members)
    && team.members.every((id) => typeof id === 'number')
    && Array.isArray(team.member_details)
    && team.member_details.every(isStaffOption);
}

function isScheduleSource(value: unknown): value is ScheduleSource {
  if (!value || typeof value !== 'object') return false;
  const source = value as Record<string, unknown>;
  return typeof source.id === 'number' && typeof source.name === 'string';
}

function isScheduleMessageTemplate(value: unknown): value is ScheduleMessageTemplate {
  if (!value || typeof value !== 'object') return false;
  const template = value as Record<string, unknown>;
  return typeof template.id === 'number'
    && typeof template.name === 'string'
    && (template.category === 'reminder' || template.category === 'rating')
    && typeof template.message === 'string'
    && typeof template.is_active === 'boolean'
    && typeof template.created_at === 'string'
    && typeof template.updated_at === 'string';
}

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
    typeof order.id === 'number' &&
    (order.order_code === undefined || typeof order.order_code === 'string') &&
    typeof order.title === 'string' &&
    typeof order.customer === 'string' &&
    typeof order.source === 'string' &&
    typeof order.phone === 'string' &&
    typeof order.building === 'string' &&
    typeof order.street === 'string' &&
    typeof order.location === 'string' &&
    (typeof order.location_latitude === 'number' || order.location_latitude === null) &&
    (typeof order.location_longitude === 'number' || order.location_longitude === null) &&
    (typeof order.location_confirmed_at === 'string' || order.location_confirmed_at === null) &&
    typeof order.reference === 'string' &&
    typeof order.date === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(order.date) &&
    typeof order.time === 'string' &&
    typeof order.completed === 'boolean' &&
    typeof order.automatic_reminder_enabled === 'boolean' &&
    typeof order.reminder_lead_minutes === 'number' &&
    typeof order.reminder_message === 'string' &&
    (order.reminder_sent_at === undefined ||
      order.reminder_sent_at === null ||
      typeof order.reminder_sent_at === 'string') &&
    (order.automatic_reminder_sent_at === undefined ||
      order.automatic_reminder_sent_at === null ||
      typeof order.automatic_reminder_sent_at === 'string') &&
    (order.automatic_reminder_last_error === undefined ||
      typeof order.automatic_reminder_last_error === 'string') &&
    (order.rating_request_sent_at === undefined ||
      order.rating_request_sent_at === null ||
      typeof order.rating_request_sent_at === 'string') &&
    (order.rating_request_last_error === undefined ||
      typeof order.rating_request_last_error === 'string') &&
    Array.isArray(order.assigned_staff) &&
    order.assigned_staff.every((id) => typeof id === 'number') &&
    Array.isArray(order.assigned_teams) &&
    order.assigned_teams.every((id) => typeof id === 'number') &&
    (order.services === undefined ||
      (Array.isArray(order.services) && order.services.every((id) => typeof id === 'number'))) &&
    (order.service_details === undefined ||
      (Array.isArray(order.service_details) && order.service_details.every((service) =>
      typeof service === 'object'
      && service !== null
      && typeof service.id === 'number'
      && typeof service.name === 'string'
      && (typeof service.price === 'number' || typeof service.price === 'string'),
      ))) &&
    (order.estimated_total === undefined ||
      typeof order.estimated_total === 'number' ||
      typeof order.estimated_total === 'string') &&
    (order.rider_sms_sent === undefined || order.rider_sms_sent === null || typeof order.rider_sms_sent === 'boolean') &&
    (order.reminder_template === null || typeof order.reminder_template === 'number') &&
    (order.rating_template === null || typeof order.rating_template === 'number') &&
    (order.customer_rating === undefined ||
      order.customer_rating === null ||
      (
        typeof order.customer_rating === 'object' &&
        'rating' in order.customer_rating &&
        'feedback' in order.customer_rating &&
        'created_at' in order.customer_rating &&
        'updated_at' in order.customer_rating &&
        typeof order.customer_rating.rating === 'number' &&
        typeof order.customer_rating.feedback === 'string' &&
        typeof order.customer_rating.created_at === 'string' &&
        typeof order.customer_rating.updated_at === 'string'
      ))
  );
}

function normalizeScheduledOrder(value: unknown): ScheduledOrder {
  if (!isScheduledOrder(value)) {
    throw new Error('The schedule API returned an invalid entry.');
  }
  return {
    ...value,
    order_code: typeof value.order_code === 'string' ? value.order_code : '',
    time: value.time.slice(0, 5),
    reminder_sent_at: typeof value.reminder_sent_at === 'string' ? value.reminder_sent_at : null,
    automatic_reminder_sent_at:
      typeof value.automatic_reminder_sent_at === 'string' ? value.automatic_reminder_sent_at : null,
    automatic_reminder_last_error:
      typeof value.automatic_reminder_last_error === 'string' ? value.automatic_reminder_last_error : '',
    rating_request_sent_at:
      typeof value.rating_request_sent_at === 'string' ? value.rating_request_sent_at : null,
    rating_request_last_error:
      typeof value.rating_request_last_error === 'string' ? value.rating_request_last_error : '',
    assigned_staff: value.assigned_staff,
    assigned_teams: value.assigned_teams,
    services: Array.isArray(value.services) ? value.services : [],
    service_details: Array.isArray(value.service_details) ? value.service_details : [],
    estimated_total:
      typeof value.estimated_total === 'number' || typeof value.estimated_total === 'string'
        ? value.estimated_total
        : '0.00',
    reminder_template: value.reminder_template,
    rating_template: value.rating_template,
    customer_rating: value.customer_rating ?? null,
  };
}

function formatDate(date: Date, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('en', options).format(date);
}

function formatReminderSentAt(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ''
    : formatDate(date, { dateStyle: 'medium', timeStyle: 'short' });
}

function getSearchableValues(value: unknown): string[] {
  if (value === null || value === undefined) return [];
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return [String(value)];
  }
  if (Array.isArray(value)) return value.flatMap(getSearchableValues);
  if (typeof value === 'object') return Object.values(value).flatMap(getSearchableValues);
  return [];
}

function getScheduledOrderSearchText(
  order: ScheduledOrder,
  staffOptions: StaffOption[],
  teams: ScheduleTeam[],
): string {
  const statusText = order.completed ? 'completed done' : 'uncompleted incomplete scheduled pending';
  const assignmentNames = [
    ...order.assigned_staff.map((id) => staffOptions.find((staff) => staff.id === id)?.name ?? ''),
    ...order.assigned_teams.map((id) => teams.find((team) => team.id === id)?.name ?? ''),
  ];
  return [
    ...getSearchableValues(order),
    `Order ID ${order.order_code} ${order.id}`,
    ...assignmentNames,
    statusText,
    formatDate(fromDateKey(order.date), {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    }),
  ].join(' ').toLocaleLowerCase();
}

function ScheduleCalendar() {
  const [orders, setOrders] = useState<ScheduledOrder[]>([]);
  const [staffOptions, setStaffOptions] = useState<StaffOption[]>([]);
  const [teams, setTeams] = useState<ScheduleTeam[]>([]);
  const [scheduleSources, setScheduleSources] = useState<ScheduleSource[]>([]);
  const [newSourceName, setNewSourceName] = useState('');
  const [showSourceCreator, setShowSourceCreator] = useState(false);
  const [creatingSource, setCreatingSource] = useState(false);
  const [serviceOptions, setServiceOptions] = useState<ServiceOption[]>([]);
  const [servicesLoading, setServicesLoading] = useState(true);
  const [serviceToAddId, setServiceToAddId] = useState('');
  const [messageTemplates, setMessageTemplates] = useState<ScheduleMessageTemplate[]>([]);
  const [selectedDate, setSelectedDate] = useState('');
  const [visibleMonth, setVisibleMonth] = useState<Date | null>(null);
  const [filter, setFilter] = useState<OrderFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchStatusFilter, setSearchStatusFilter] = useState<SearchStatusFilter>('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingOrderId, setEditingOrderId] = useState<number | null>(null);
  const [postponingId, setPostponingId] = useState<number | null>(null);
  const [postponeDate, setPostponeDate] = useState('');
  const [reminderSendingId, setReminderSendingId] = useState<number | null>(null);
  const [ratingSendingId, setRatingSendingId] = useState<number | null>(null);
  const [scheduleLoading, setScheduleLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingOrder, setDeletingOrder] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [form, setForm] = useState({
    title: '',
    customer: '',
    source: '',
    phone: '',
    building: '',
    street: '',
    location: '',
    reference: '',
    date: '',
    time: '09:00',
    automatic_reminder_enabled: false,
    reminder_lead_minutes: 1440,
    reminder_message: '',
    reminder_template: null as number | null,
    rating_template: null as number | null,
    assigned_staff: [] as number[],
    assigned_teams: [] as number[],
    services: [] as number[],
  });

  useEffect(() => {
    let active = true;
    async function loadServices() {
      try {
        let url = '/services/';
        const services: ServiceOption[] = [];
        while (url) {
          const payload = await client.get(url) as unknown;
          const page = Array.isArray(payload)
            ? { results: payload, next: null }
            : payload && typeof payload === 'object' && 'results' in payload
              ? payload as { results: unknown; next?: unknown }
              : null;
          if (!page || !Array.isArray(page.results)) {
            throw new Error('The services API returned an invalid response.');
          }
          for (const value of page.results) {
            if (!value || typeof value !== 'object') {
              throw new Error('The services API returned an invalid service.');
            }
            const service = value as Record<string, unknown>;
            const price = typeof service.price === 'number' || typeof service.price === 'string'
              ? Number(service.price)
              : Number.NaN;
            if (
              typeof service.id !== 'number'
              || typeof service.name !== 'string'
              || !Number.isFinite(price)
              || price < 0
            ) {
              throw new Error('The services API returned an invalid service.');
            }
            services.push({ id: service.id, name: service.name, price });
          }
          if (typeof page.next === 'string' && page.next) {
            const nextUrl = new URL(page.next, window.location.origin);
            url = `${nextUrl.pathname}${nextUrl.search}`;
          } else {
            url = '';
          }
        }
        if (active) setServiceOptions(services);
      } catch (loadError) {
        console.error('Unable to load services for scheduled orders.', loadError);
        if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load services.');
      } finally {
        if (active) setServicesLoading(false);
      }
    }

    void loadServices();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      client.get('/orders/scheduled/'),
      client.get('/orders/scheduled/assignees/'),
      client.get('/orders/scheduled/teams/'),
      client.get('/orders/scheduled/sources/'),
      client.get('/orders/scheduled/message-templates/'),
    ])
      .then(([payload, staffPayload, teamPayload, sourcesPayload, templatesPayload]: [unknown, unknown, unknown, unknown, unknown]) => {
        if (!Array.isArray(payload) || !payload.every(isScheduledOrder)) {
          throw new Error('The schedule API returned an invalid response.');
        }
        if (
          !Array.isArray(staffPayload)
          || !staffPayload.every(isStaffOption)
          || !Array.isArray(teamPayload)
          || !teamPayload.every(isScheduleTeam)
          || !Array.isArray(sourcesPayload)
          || !sourcesPayload.every(isScheduleSource)
          || !Array.isArray(templatesPayload)
          || !templatesPayload.every(isScheduleMessageTemplate)
        ) {
          throw new Error('The schedule configuration API returned an invalid response.');
        }
        if (!active) return;
        const today = toDateKey(new Date());
        setOrders(payload.map(normalizeScheduledOrder));
        setStaffOptions(staffPayload);
        setTeams(teamPayload);
        setScheduleSources(sourcesPayload);
        setMessageTemplates(templatesPayload);
        setSelectedDate(today);
        setVisibleMonth(fromDateKey(today));
        setForm((current) => ({ ...current, date: today }));
      })
      .catch((loadError: unknown) => {
        console.error('Unable to load scheduled orders.', loadError);
        if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load the schedule.');
      })
      .finally(() => {
        if (active) setScheduleLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!showForm) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => {
      document.getElementById('scheduled-order-title')?.focus();
    }, 0);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = previousOverflow;
    };
  }, [showForm]);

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
  const searchResults = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase();
    return orders
      .filter((order) => {
        if (searchStatusFilter === 'completed') return order.completed;
        if (searchStatusFilter === 'uncompleted') return !order.completed;
        return true;
      })
      .filter((order) => !query || getScheduledOrderSearchText(order, staffOptions, teams).includes(query))
      .sort((a, b) => b.date.localeCompare(a.date) || a.time.localeCompare(b.time));
  }, [orders, searchQuery, searchStatusFilter, staffOptions, teams]);

  const upcomingCount = orders.filter((order) => !order.completed).length;
  const completedCount = orders.filter((order) => order.completed).length;

  function changeMonth(amount: number) {
    if (!visibleMonth) return;
    setVisibleMonth(new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + amount, 1));
  }

  function openSearchResult(order: ScheduledOrder) {
    setSelectedDate(order.date);
    setVisibleMonth(fromDateKey(order.date));
    setSearchOpen(false);
    window.setTimeout(() => {
      document.getElementById('selected-day-schedule')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 0);
  }

  function openNewOrderForm(date = selectedDate || toDateKey(new Date())) {
    setEditingOrderId(null);
    setForm({
      title: '',
      customer: '',
      source: '',
      phone: '',
      building: '',
      street: '',
      location: '',
      reference: '',
      date,
      time: '09:00',
      automatic_reminder_enabled: false,
      reminder_lead_minutes: 1440,
      reminder_message: '',
      reminder_template: null,
      rating_template: null,
      assigned_staff: [],
      assigned_teams: [],
      services: [],
    });
    setServiceToAddId('');
    setError('');
    setShowForm(true);
  }

  function openEditOrderForm(order: ScheduledOrder) {
    setEditingOrderId(order.id);
    setForm({
      title: order.title,
      customer: order.customer,
      source: order.source,
      phone: order.phone,
      building: order.building,
      street: order.street,
      location: order.location,
      reference: order.reference,
      date: order.date,
      time: order.time,
      automatic_reminder_enabled: order.automatic_reminder_enabled,
      reminder_lead_minutes: order.reminder_lead_minutes,
      reminder_message: order.reminder_message,
      reminder_template: order.reminder_template,
      rating_template: order.rating_template,
      assigned_staff: order.assigned_staff,
      assigned_teams: order.assigned_teams,
      services: order.services,
    });
    setServiceToAddId('');
    setError('');
    setShowForm(true);
  }

  async function createScheduleSource() {
    const name = newSourceName.trim();
    if (!name || creatingSource || saving) return;

    setCreatingSource(true);
    setError('');
    try {
      const payload = await client.post('/orders/scheduled/sources/', { name }) as unknown;
      if (!isScheduleSource(payload)) {
        throw new Error('The schedule source API returned an invalid source.');
      }
      setScheduleSources((current) =>
        [...current, payload].sort((a, b) => a.name.localeCompare(b.name)),
      );
      setForm((current) => ({ ...current, source: payload.name }));
      setNewSourceName('');
      setShowSourceCreator(false);
    } catch (createError) {
      console.error('Unable to create a schedule source.', createError);
      setError(createError instanceof Error ? createError.message : 'Unable to create the source.');
    } finally {
      setCreatingSource(false);
    }
  }

  async function submitOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (scheduleLoading || saving || creatingSource) return;

    setSaving(true);
    setError('');
    try {
      const payload = {
        ...form,
        title: form.title.trim(),
        customer: form.customer.trim(),
        phone: form.phone.trim(),
        building: form.building.trim(),
        street: form.street.trim(),
        location: [form.building.trim(), form.street.trim()].filter(Boolean).join(', ') || form.location.trim(),
        reference: form.reference.trim(),
        reminder_message: form.reminder_message.trim(),
        reminder_template: form.reminder_template,
        rating_template: form.rating_template,
        assigned_staff: form.assigned_staff,
        assigned_teams: form.assigned_teams,
        services: form.services,
      };
      const saved = normalizeScheduledOrder(
        editingOrderId === null
          ? await client.post('/orders/scheduled/', payload)
          : await client.patch(`/orders/scheduled/${editingOrderId}/`, payload),
      );
      setOrders((current) =>
        editingOrderId === null
          ? [...current, saved]
          : current.map((entry) => (entry.id === saved.id ? saved : entry)),
      );
      setSuccess(
        saved.rider_sms_sent === false
          ? 'Order saved, but SMS notification to one or more newly assigned riders failed.'
          : editingOrderId === null
            ? 'Scheduled order saved.'
            : 'Scheduled order updated.',
      );
      setSelectedDate(saved.date);
      setVisibleMonth(fromDateKey(saved.date));
      setForm((current) => ({
        ...current,
        title: '',
        customer: '',
        source: '',
        phone: '',
        building: '',
        street: '',
        location: '',
        reference: '',
        reminder_message: '',
        reminder_template: null,
        rating_template: null,
        automatic_reminder_enabled: false,
        reminder_lead_minutes: 1440,
        assigned_staff: [],
        assigned_teams: [],
        services: [],
        date: saved.date,
      }));
      setServiceToAddId('');
      setEditingOrderId(null);
      setShowForm(false);
    } catch (saveError) {
      console.error('Unable to save scheduled order.', saveError);
      setError(saveError instanceof Error ? saveError.message : 'Unable to save the scheduled order.');
    } finally {
      setSaving(false);
    }
  }

  async function deleteOrder() {
    if (editingOrderId === null || saving) return;
    if (!window.confirm(`Delete "${form.title}"? This action cannot be undone.`)) return;

    const orderId = editingOrderId;
    setSaving(true);
    setDeletingOrder(true);
    setError('');
    setSuccess('');
    try {
      await client.delete(`/orders/scheduled/${orderId}/`);
      setOrders((current) => current.filter((order) => order.id !== orderId));
      setEditingOrderId(null);
      setShowForm(false);
      setSuccess('Scheduled order deleted.');
    } catch (deleteError) {
      console.error('Unable to delete scheduled order.', deleteError);
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete the scheduled order.');
    } finally {
      setSaving(false);
      setDeletingOrder(false);
    }
  }

  async function toggleCompleted(order: ScheduledOrder) {
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const updated = normalizeScheduledOrder(await client.patch(`/orders/scheduled/${order.id}/`, {
        completed: !order.completed,
      }));
      setOrders((current) => current.map((entry) => (entry.id === order.id ? updated : entry)));
      if (updated.completed && updated.rating_request_last_error) {
        setError(`Marked completed, but the rating SMS was not sent: ${updated.rating_request_last_error}`);
      } else if (updated.completed && updated.rating_request_sent_at) {
        setSuccess('Marked completed. A rating request SMS was sent to the customer.');
      }
    } catch (saveError) {
      console.error('Unable to update scheduled order completion.', saveError);
      setError(saveError instanceof Error ? saveError.message : 'Unable to update the scheduled order.');
    } finally {
      setSaving(false);
    }
  }

  async function sendReminder(order: ScheduledOrder) {
    if (!order.phone || order.completed || saving || reminderSendingId !== null) return;

    setReminderSendingId(order.id);
    setError('');
    setSuccess('');
    try {
      const updated = normalizeScheduledOrder(
        await client.post(`/orders/scheduled/${order.id}/send-reminder/`),
      );
      setOrders((current) => current.map((entry) => (entry.id === order.id ? updated : entry)));
      setSuccess('SMS reminder sent successfully.');
    } catch (sendError) {
      console.error('Unable to send schedule reminder.', sendError);
      setError(sendError instanceof Error ? sendError.message : 'Unable to send the SMS reminder.');
    } finally {
      setReminderSendingId(null);
    }
  }

  async function sendRatingRequest(order: ScheduledOrder) {
    if (!order.completed || !order.phone || saving || ratingSendingId !== null) return;

    setRatingSendingId(order.id);
    setError('');
    setSuccess('');
    try {
      const updated = normalizeScheduledOrder(
        await client.post(`/orders/scheduled/${order.id}/send-rating-request/`),
      );
      setOrders((current) => current.map((entry) => (entry.id === order.id ? updated : entry)));
      setSuccess('Rating request SMS sent successfully.');
    } catch (sendError) {
      console.error('Unable to send schedule rating request.', sendError);
      setError(sendError instanceof Error ? sendError.message : 'Unable to send the rating request SMS.');
    } finally {
      setRatingSendingId(null);
    }
  }

  async function savePostponement(order: ScheduledOrder) {
    if (!postponeDate || saving) return;
    setSaving(true);
    setError('');
    try {
      const updated = normalizeScheduledOrder(await client.patch(`/orders/scheduled/${order.id}/`, {
        date: postponeDate,
      }));
      setOrders((current) => current.map((entry) => (entry.id === order.id ? updated : entry)));
      setSelectedDate(updated.date);
      setVisibleMonth(fromDateKey(updated.date));
      setPostponingId(null);
      setPostponeDate('');
    } catch (saveError) {
      console.error('Unable to postpone scheduled order.', saveError);
      setError(saveError instanceof Error ? saveError.message : 'Unable to postpone the scheduled order.');
    } finally {
      setSaving(false);
    }
  }

  async function shareBookingLink() {
    const url = `${window.location.origin}/schedule/book`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'Book a WildWash service',
          text: 'Choose a service, appointment time, and pickup location.',
          url,
        });
        setSuccess('Booking link shared.');
      } else {
        await navigator.clipboard.writeText(url);
        setSuccess('Booking link copied to clipboard.');
      }
      setError('');
    } catch (shareError) {
      if (shareError instanceof DOMException && shareError.name === 'AbortError') return;
      setError('Unable to share the booking link.');
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 dark:bg-slate-950 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Schedule</h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Assign visits to staff or teams.</p>
          </div>
          <button
            type="button"
            onClick={shareBookingLink}
            className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-100 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
          >
            <Share2 className="h-4 w-4" />
            Share booking link
          </button>
          <Link
            href="/schedule/teams"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:border-red-300 hover:text-red-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Users className="h-4 w-4" />
            Manage teams
          </Link>
          <Link
            href="/schedule/templates"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:border-red-300 hover:text-red-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <MessageSquareText className="h-4 w-4" />
            SMS templates
          </Link>
          <Link
            href="/TODO"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:border-red-300 hover:text-red-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <ListTodo className="h-4 w-4" />
            Business tasks
          </Link>
        </div>
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-sm text-slate-500 dark:text-slate-400">Scheduled orders</p>
            <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{upcomingCount}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-sm text-slate-500 dark:text-slate-400">Completed</p>
            <p className="mt-1 text-2xl font-bold text-emerald-600">{completedCount}</p>
          </div>
        </div>

        <div
          className="relative z-30 mb-6"
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
              setSearchOpen(false);
            }
          }}
        >
          <label htmlFor="schedule-order-search" className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
            Search scheduled orders
          </label>
          <div className="relative">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="schedule-order-search"
              type="search"
              value={searchQuery}
              onChange={(event) => {
                setSearchQuery(event.target.value);
                setSearchOpen(true);
              }}
              onFocus={() => setSearchOpen(true)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') setSearchOpen(false);
                if (event.key === 'Enter' && searchResults[0]) {
                  event.preventDefault();
                  openSearchResult(searchResults[0]);
                }
              }}
              placeholder="Search order ID, service, customer, phone, location, reference, date…"
              autoComplete="off"
              aria-expanded={searchOpen}
              aria-controls="schedule-order-search-results"
              className="h-12 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 text-sm text-slate-900 shadow-sm outline-none placeholder:text-slate-400 focus:border-red-500 focus:ring-2 focus:ring-red-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          {searchOpen && (
            <section
              id="schedule-order-search-results"
              aria-label="Scheduled order search results"
              className="absolute left-0 right-0 top-full mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-2 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {searchResults.length} {searchResults.length === 1 ? 'order' : 'orders'}
                </p>
                <div className="flex gap-1" role="group" aria-label="Filter search results by completion status">
                  {([
                    ['all', 'All'],
                    ['uncompleted', 'Uncompleted'],
                    ['completed', 'Completed'],
                  ] as const).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={searchStatusFilter === value}
                      onClick={() => setSearchStatusFilter(value)}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                        searchStatusFilter === value
                          ? 'bg-red-600 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              {scheduleLoading ? (
                <p className="p-4 text-sm text-slate-500">Loading scheduled orders…</p>
              ) : searchResults.length === 0 ? (
                <p className="p-4 text-sm text-slate-500 dark:text-slate-400">
                  No orders match this search and status filter.
                </p>
              ) : (
                <ul className="max-h-[min(60vh,28rem)] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                  {searchResults.map((order) => (
                    <li key={order.id}>
                      <button
                        type="button"
                        onClick={() => openSearchResult(order)}
                        className="block w-full px-3 py-3 text-left transition hover:bg-slate-50 focus-visible:bg-red-50 focus-visible:outline-none dark:hover:bg-slate-800 dark:focus-visible:bg-red-950/30 sm:px-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-semibold text-slate-900 dark:text-white">
                              {order.title}
                            </span>
                            <span className="mt-0.5 block text-xs font-medium text-red-600 dark:text-red-400">
                              Order ID: {order.order_code || order.id}
                            </span>
                            <span className="mt-0.5 block truncate text-xs text-slate-600 dark:text-slate-300">
                              {order.customer || 'Customer not named'}
                              {order.reference ? ` · Ref: ${order.reference}` : ''}
                              {` · ${formatDate(fromDateKey(order.date), {
                                weekday: 'short',
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                              })} at ${order.time}`}
                            </span>
                          </span>
                          <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold ${
                            order.completed
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              : 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'
                          }`}>
                            {order.completed ? 'Completed' : 'Uncompleted'}
                          </span>
                        </div>
                        <span className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                          {order.phone && (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="h-3 w-3" /> {order.phone}
                            </span>
                          )}
                          {(order.location || (order.location_latitude !== null && order.location_longitude !== null)) && (
                            <span className="inline-flex min-w-0 items-center gap-1">
                              <MapPin className="h-3 w-3 shrink-0" />
                              <span className="truncate">
                                {order.location || `${order.location_latitude}, ${order.location_longitude}`}
                              </span>
                            </span>
                          )}
                          {order.reminder_message && <span>Note: {order.reminder_message}</span>}
                          {order.customer_rating && <span>Rating: {order.customer_rating.rating}/5</span>}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="border-t border-slate-100 px-3 py-2 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                Search includes order ID, service details, customer, phone, location, reference, date, reminders, and feedback. Select a result to open that day.
              </p>
            </section>
          )}
        </div>

        {error && !showForm && (
          <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
            {error}
          </div>
        )}
        {success && !showForm && (
          <div role="status" className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
            {success}
          </div>
        )}

        {showForm && (
          <div
            className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="scheduled-order-dialog-title"
              aria-describedby="scheduled-order-dialog-description"
              className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900 sm:rounded-2xl sm:p-6"
            >
          <form
            onSubmit={submitOrder}
          >
            <div className="mb-5 flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="rounded-xl bg-red-100 p-2 text-red-600 dark:bg-red-950 dark:text-red-300">
                  <CalendarPlus className="h-5 w-5" />
                </span>
                <div>
                  <h2 id="scheduled-order-dialog-title" className="font-semibold text-slate-900 dark:text-white">
                    {editingOrderId === null ? 'Schedule an order' : 'Edit scheduled order'}
                  </h2>
                  <p id="scheduled-order-dialog-description" className="text-sm text-slate-500 dark:text-slate-400">
                    {editingOrderId === null ? 'Add the order details and choose a date and time.' : 'Update the order details below.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close schedule form"
                onClick={() => {
                  setShowForm(false);
                  setEditingOrderId(null);
                }}
                disabled={saving}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {error && (
              <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
                {error}
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="sm:col-span-2 lg:col-span-2">
                <span className="mb-1.5 block text-sm font-medium">Order or service</span>
                <input
                  id="scheduled-order-title"
                  required
                  maxLength={100}
                  value={form.title}
                  onChange={(event) => setForm({ ...form, title: event.target.value })}
                  placeholder="e.g. Weekly laundry pickup"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100 dark:border-slate-700 dark:bg-slate-950 dark:focus:ring-red-950"
                />
              </label>
              <section className="sm:col-span-2 rounded-xl border border-slate-200 p-4 dark:border-slate-700" aria-label="Order services">
                <h3 className="text-sm font-semibold">Services</h3>
                <p className="mb-3 mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Add one or more services. The estimate uses current catalogue prices, and the order ID type follows the first service added.
                </p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <select
                    aria-label="Choose a service"
                    value={serviceToAddId}
                    onChange={(event) => setServiceToAddId(event.target.value)}
                    disabled={servicesLoading || serviceOptions.every((service) => form.services.includes(service.id))}
                    className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-red-500 dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="">
                      {servicesLoading ? 'Loading services…' : serviceOptions.length ? 'Select a service' : 'No services available'}
                    </option>
                    {serviceOptions
                      .filter((service) => !form.services.includes(service.id))
                      .map((service) => (
                        <option key={service.id} value={service.id}>
                          {service.name} — KES {service.price.toLocaleString('en-KE', { minimumFractionDigits: 2 })}
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    disabled={!serviceToAddId}
                    onClick={() => {
                      const service = serviceOptions.find((option) => option.id === Number(serviceToAddId));
                      if (!service || form.services.includes(service.id)) return;
                      setForm((current) => ({
                        ...current,
                        title: current.title || service.name,
                        services: [...current.services, service.id],
                      }));
                      setServiceToAddId('');
                    }}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40"
                  >
                    <Plus className="h-4 w-4" />
                    Add service
                  </button>
                </div>
                {form.services.length > 0 && (
                  <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                    {form.services.map((serviceId) => {
                      const service = serviceOptions.find((option) => option.id === serviceId);
                      return (
                        <li key={serviceId} className="flex items-center justify-between gap-3 py-2 text-sm">
                          <span>{service?.name ?? `Service #${serviceId}`}</span>
                          <span className="ml-auto text-slate-600 dark:text-slate-300">
                            {service ? `KES ${service.price.toLocaleString('en-KE', { minimumFractionDigits: 2 })}` : 'Price unavailable'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setForm((current) => ({
                              ...current,
                              services: current.services.filter((id) => id !== serviceId),
                            }))}
                            aria-label={`Remove ${service?.name ?? 'service'}`}
                            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-red-600 dark:hover:bg-slate-800"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <p className="mt-3 border-t border-slate-100 pt-3 text-right text-sm font-semibold dark:border-slate-800">
                  Estimated total: KES {form.services
                    .reduce((total, id) => total + (serviceOptions.find((service) => service.id === id)?.price ?? 0), 0)
                    .toLocaleString('en-KE', { minimumFractionDigits: 2 })}
                </p>
                {servicesLoading === false && serviceOptions.length === 0 && (
                  <p role="alert" className="mt-2 text-xs text-red-600 dark:text-red-400">
                    The service catalogue is unavailable. You can still save this order without services.
                  </p>
                )}
              </section>
              <div className="sm:col-span-2 grid gap-4 sm:grid-cols-2">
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
                <div>
                  <label htmlFor="scheduled-order-source" className="mb-1.5 block text-sm font-medium">Source</label>
                  <div className="flex items-start gap-2">
                    <select
                      id="scheduled-order-source"
                      value={form.source}
                      onChange={(event) => setForm({ ...form, source: event.target.value })}
                      className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-red-500 dark:border-slate-700 dark:bg-slate-950"
                    >
                      <option value="">Select source</option>
                      {ORDER_SOURCE_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                      {scheduleSources.map((source) => (
                        <option key={source.id} value={source.name}>{source.name}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      aria-expanded={showSourceCreator}
                      onClick={() => {
                        setShowSourceCreator((current) => !current);
                        setNewSourceName('');
                        setError('');
                      }}
                      className="shrink-0 rounded-xl border border-red-200 px-3 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40"
                    >
                      <Plus className="mr-1 inline h-4 w-4" />
                      Add
                    </button>
                  </div>
                  {showSourceCreator && (
                    <div className="mt-2 flex gap-2">
                      <input
                        aria-label="Custom source name"
                        autoComplete="off"
                        maxLength={100}
                        value={newSourceName}
                        onChange={(event) => setNewSourceName(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') {
                            event.preventDefault();
                            void createScheduleSource();
                          }
                        }}
                        placeholder="New source name"
                        className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-red-500 dark:border-slate-700 dark:bg-slate-950"
                      />
                      <button
                        type="button"
                        onClick={() => void createScheduleSource()}
                        disabled={!newSourceName.trim() || creatingSource || saving}
                        className="shrink-0 rounded-xl bg-red-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {creatingSource ? 'Saving…' : 'Save'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
              <label>
                <span className="mb-1.5 block text-sm font-medium">Phone</span>
                <input
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  required={form.automatic_reminder_enabled}
                  maxLength={20}
                  value={form.phone}
                  onChange={(event) => setForm({ ...form, phone: event.target.value })}
                  placeholder="e.g. +254 712 345 678"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100 dark:border-slate-700 dark:bg-slate-950 dark:focus:ring-red-950"
                />
              </label>
              <label className="sm:col-span-2">
                <span className="mb-1.5 block text-sm font-medium">Location or address</span>
                <input
                  maxLength={255}
                  value={form.location}
                  onChange={(event) => setForm({ ...form, location: event.target.value })}
                  placeholder="Pickup or delivery location (optional)"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100 dark:border-slate-700 dark:bg-slate-950 dark:focus:ring-red-950"
                />
              </label>
              <label>
                <span className="mb-1.5 block text-sm font-medium">Building / estate</span>
                <input
                  maxLength={100}
                  value={form.building}
                  onChange={(event) => setForm({ ...form, building: event.target.value })}
                  placeholder="Optional"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100 dark:border-slate-700 dark:bg-slate-950 dark:focus:ring-red-950"
                />
              </label>
              <label>
                <span className="mb-1.5 block text-sm font-medium">Street</span>
                <input
                  maxLength={255}
                  value={form.street}
                  onChange={(event) => setForm({ ...form, street: event.target.value })}
                  placeholder="Optional"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100 dark:border-slate-700 dark:bg-slate-950 dark:focus:ring-red-950"
                />
              </label>
              <section className="sm:col-span-2 grid gap-4 rounded-xl border border-slate-200 p-4 dark:border-slate-700 sm:grid-cols-2" aria-label="Assign staff and teams">
                <div>
                  <h3 className="text-sm font-semibold">Assign teams</h3>
                  <p className="mb-2 mt-1 text-xs text-slate-500 dark:text-slate-400">Every member of a selected team can see this order.</p>
                  {teams.length ? (
                    <div className="max-h-36 space-y-2 overflow-y-auto">
                      {teams.map((team) => (
                        <label key={team.id} className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={form.assigned_teams.includes(team.id)}
                            onChange={(event) => setForm((current) => ({
                              ...current,
                              assigned_teams: event.target.checked
                                ? [...current.assigned_teams, team.id]
                                : current.assigned_teams.filter((id) => id !== team.id),
                            }))}
                            className="h-4 w-4 rounded border-slate-300 text-red-600 focus:ring-red-500"
                          />
                          <span>{team.name}</span>
                        </label>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-slate-500">No teams yet.</p>
                  )}
                  <Link href="/schedule/teams" className="mt-2 inline-block text-xs font-semibold text-red-600 hover:underline dark:text-red-400">
                    Create or edit teams
                  </Link>
                </div>
                <div>
                  <h3 className="text-sm font-semibold">Assign individual staff</h3>
                  <p className="mb-2 mt-1 text-xs text-slate-500 dark:text-slate-400">Staff assigned here can see this order even if they are not on a selected team.</p>
                  {staffOptions.length ? (
                    <div className="max-h-36 space-y-2 overflow-y-auto">
                      {staffOptions.map((staff) => (
                        <label key={staff.id} className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={form.assigned_staff.includes(staff.id)}
                            onChange={(event) => setForm((current) => ({
                              ...current,
                              assigned_staff: event.target.checked
                                ? [...current.assigned_staff, staff.id]
                                : current.assigned_staff.filter((id) => id !== staff.id),
                            }))}
                            className="h-4 w-4 rounded border-slate-300 text-red-600 focus:ring-red-500"
                          />
                          <span>{staff.name}</span>
                          <span className="text-xs capitalize text-slate-500">{staff.roles.join(', ')}</span>
                        </label>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-slate-500">No active staff accounts found.</p>
                  )}
                </div>
              </section>
              <label className="sm:col-span-2 block">
                <span className="mb-1.5 block text-sm font-medium">Reminder message template (optional)</span>
                <select
                  value={form.reminder_template ?? ''}
                  onChange={(event) => setForm((current) => ({
                    ...current,
                    reminder_template: event.target.value ? Number(event.target.value) : null,
                  }))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-red-500 dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="">No template</option>
                  {messageTemplates.filter((template) => template.category === 'reminder' && template.is_active).map((template) => (
                    <option key={template.id} value={template.id}>{template.name}</option>
                  ))}
                  {form.reminder_template !== null && !messageTemplates.some(
                    (template) => template.id === form.reminder_template && template.is_active,
                  ) && (
                    <option value={form.reminder_template}>Previously selected (inactive)</option>
                  )}
                </select>
                {form.reminder_template !== null && (
                  <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                    {messageTemplates.find((template) => template.id === form.reminder_template)?.message}
                  </span>
                )}
              </label>
              <div className="sm:col-span-2 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                <label className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={form.automatic_reminder_enabled}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        automatic_reminder_enabled: event.target.checked,
                      }))
                    }
                    className="mt-1 h-4 w-4 rounded border-slate-300 text-red-600 focus:ring-red-500"
                  />
                  <span>
                    <span className="block text-sm font-semibold">Send an automatic SMS reminder</span>
                    <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                      Send once before the scheduled event or at its start time (East Africa time).
                    </span>
                  </span>
                </label>
                {form.automatic_reminder_enabled && (
                  <div className="mt-4 grid gap-4">
                    <label className="block">
                      <span className="mb-1.5 block text-sm font-medium">Send reminder</span>
                      <select
                        value={form.reminder_lead_minutes}
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            reminder_lead_minutes: Number(event.target.value),
                          }))
                        }
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-red-500 dark:border-slate-700 dark:bg-slate-950"
                      >
                        {REMINDER_LEAD_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block">
                      <span className="mb-1.5 block text-sm font-medium">Extra reminder message (optional)</span>
                      <textarea
                        maxLength={1600}
                        rows={3}
                        value={form.reminder_message}
                        onChange={(event) =>
                          setForm((current) => ({ ...current, reminder_message: event.target.value }))
                        }
                        placeholder="Optional note, e.g. Our driver will call when nearby. The service, date, time and address link are included automatically."
                        className="w-full resize-y rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100 dark:border-slate-700 dark:bg-slate-950 dark:focus:ring-red-950"
                      />
                      <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                        Sent together with the service, date, time, and a request to enter an address for efficient, on-time service. {form.reminder_message.length}/1600 characters
                      </span>
                    </label>
                  </div>
                )}
              </div>
              <label className="sm:col-span-2 block rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                <span className="mb-1.5 block text-sm font-semibold">Rating request message template (optional)</span>
                <span className="mb-2 block text-xs text-slate-500 dark:text-slate-400">
                  Added to the SMS when this order is marked complete and a rating is requested.
                </span>
                <select
                  value={form.rating_template ?? ''}
                  onChange={(event) => setForm((current) => ({
                    ...current,
                    rating_template: event.target.value ? Number(event.target.value) : null,
                  }))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-red-500 dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="">No template</option>
                  {messageTemplates.filter((template) => template.category === 'rating' && template.is_active).map((template) => (
                    <option key={template.id} value={template.id}>{template.name}</option>
                  ))}
                  {form.rating_template !== null && !messageTemplates.some(
                    (template) => template.id === form.rating_template && template.is_active,
                  ) && (
                    <option value={form.rating_template}>Previously selected (inactive)</option>
                  )}
                </select>
                {form.rating_template !== null && (
                  <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                    {messageTemplates.find((template) => template.id === form.rating_template)?.message}
                  </span>
                )}
                {form.rating_template !== null && !messageTemplates.some(
                  (template) => template.id === form.rating_template && template.is_active,
                ) && (
                  <span className="mt-1 block text-xs text-amber-700 dark:text-amber-400">
                    This previously selected template is inactive but will still be used for this order.
                  </span>
                )}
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
                    min={editingOrderId === null ? toDateKey(new Date()) : undefined}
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
            <div className="mt-6 flex flex-col-reverse gap-3 border-t border-slate-100 pt-4 dark:border-slate-800 sm:flex-row sm:justify-end">
              {editingOrderId !== null && (
                <button
                  type="button"
                  onClick={deleteOrder}
                  disabled={saving}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:cursor-wait disabled:opacity-60 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40 sm:mr-auto"
                >
                  <Trash2 className="h-4 w-4" />
                  {deletingOrder ? 'Deleting…' : 'Delete order'}
                </button>
              )}
              <button type="submit" disabled={saving || creatingSource} className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-wait disabled:opacity-60">
                {editingOrderId === null ? <Plus className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}
                {saving ? 'Saving…' : editingOrderId === null ? 'Save order' : 'Save changes'}
              </button>
            </div>
          </form>
            </div>
          </div>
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
                const dayOrders = orders.filter((order) => order.date === dateKey);
                const count = dayOrders.filter((order) => !order.completed).length;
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
                    aria-label={`${formatDate(date, { weekday: 'long', month: 'long', day: 'numeric' })}${count ? `, ${count} scheduled` : ''}${dayOrders.length ? `: ${dayOrders.map((order) => order.title).join(', ')}` : ''}`}
                    aria-pressed={isSelected}
                    className={`relative flex min-h-20 flex-col items-center border-b border-r border-slate-100 p-1 text-sm transition hover:bg-red-50 dark:border-slate-800 dark:hover:bg-red-950/30 sm:min-h-24 sm:items-start sm:p-3 ${
                      isSelected ? 'bg-red-50 dark:bg-red-950/30' : 'bg-white dark:bg-slate-900'
                    } ${!isCurrentMonth ? 'text-slate-300 dark:text-slate-700' : 'text-slate-700 dark:text-slate-200'}`}
                  >
                    <span className={`flex h-7 w-7 items-center justify-center rounded-full text-sm ${isToday ? 'bg-red-600 font-bold text-white' : ''} ${isSelected && !isToday ? 'font-bold text-red-600 dark:text-red-400' : ''}`}>
                      {date.getDate()}
                    </span>
                    {dayOrders.slice(0, 2).map((order, index) => (
                      <span
                        key={order.id}
                        title={order.title}
                        className={`mt-1 w-full min-w-0 truncate rounded px-1 text-left text-[9px] leading-4 sm:text-[10px] ${
                          order.completed
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                        } ${index === 1 ? 'hidden sm:block' : ''}`}
                      >
                        {order.title}
                      </span>
                    ))}
                    {dayOrders.length > 2 && (
                      <span className="hidden text-[9px] text-slate-500 sm:block">+{dayOrders.length - 2} more</span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          <aside id="selected-day-schedule" className="scroll-mt-4 rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-100 px-5 py-5 dark:border-slate-800">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Day schedule</p>
                  <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                    {selectedDate ? formatDate(fromDateKey(selectedDate), { weekday: 'long', month: 'long', day: 'numeric' }) : 'Loading…'}
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <Link
                    href={`/schedule/map?date=${selectedDate}`}
                    aria-label={`Plan route for ${selectedDate}`}
                    title="Plan this day's route"
                    className="rounded-xl border border-slate-200 bg-white p-2.5 text-slate-600 hover:border-red-300 hover:bg-red-50 hover:text-red-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-red-950"
                  >
                    <RouteIcon className="h-5 w-5" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => openNewOrderForm(selectedDate)}
                    disabled={scheduleLoading || saving}
                    aria-label="Add order to selected day"
                    className="rounded-xl bg-red-50 p-2.5 text-red-600 hover:bg-red-100 disabled:opacity-50 dark:bg-red-950/50 dark:text-red-300 dark:hover:bg-red-950"
                  >
                    <Plus className="h-5 w-5" />
                  </button>
                </div>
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

            <div
              role="region"
              aria-label="Orders for selected day"
              tabIndex={0}
              className="max-h-[45vh] space-y-3 overflow-y-auto overscroll-contain p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red-500 lg:max-h-[calc(100dvh-20rem)]"
            >
              {scheduleLoading ? (
                <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">Loading scheduled orders…</p>
              ) : selectedOrders.length === 0 ? (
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
                            onClick={() => savePostponement(order)}
                            disabled={!postponeDate || saving}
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
                            <p className="mt-0.5 text-xs font-medium text-red-600 dark:text-red-400">
                              Order ID: {order.order_code || order.id}
                            </p>
                            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                              <span className="inline-flex items-center gap-1">
                                <Clock3 className="h-3.5 w-3.5" />
                                {order.time}
                              </span>
                              {(order.customer || order.source) && (
                                <span>
                                  {order.customer || 'Customer not named'}
                                  {order.source && ` · ${ORDER_SOURCE_OPTIONS.find((option) => option.value === order.source)?.label ?? order.source}`}
                                </span>
                              )}
                              {order.phone && (
                                <a
                                  href={`tel:${order.phone.replace(/[^\d+]/g, '')}`}
                                  aria-label={`Call ${order.customer || 'customer'} at ${order.phone}`}
                                  className="inline-flex items-center gap-1 font-semibold text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300"
                                >
                                  <Phone className="h-3.5 w-3.5" />
                                  {order.phone}
                                </a>
                              )}
                              {order.reference && <span>Ref: {order.reference}</span>}
                            </div>
                            {(order.assigned_teams.length > 0 || order.assigned_staff.length > 0) && (
                              <div className="mt-2 flex flex-wrap gap-1.5">
                                {order.assigned_teams.map((teamId) => {
                                  const team = teams.find((item) => item.id === teamId);
                                  return team ? (
                                    <span key={`team-${teamId}`} className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-1 text-[11px] font-medium text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300">
                                      <Users className="h-3 w-3" /> {team.name}
                                    </span>
                                  ) : null;
                                })}
                                {order.assigned_staff.map((staffId) => {
                                  const staff = staffOptions.find((item) => item.id === staffId);
                                  return staff ? (
                                    <span key={`staff-${staffId}`} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                      {staff.name}
                                    </span>
                                  ) : null;
                                })}
                              </div>
                            )}
                            {(order.location ||
                              order.location_latitude !== null ||
                              order.location_longitude !== null) && (
                              <div className="mt-2 flex items-start gap-1 text-xs text-slate-500 dark:text-slate-400">
                                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                <div>
                                  {order.location_latitude !== null && order.location_longitude !== null ? (
                                    <a
                                      href={`https://www.google.com/maps/search/?api=1&query=${order.location_latitude},${order.location_longitude}`}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="break-words underline decoration-slate-300 underline-offset-2 hover:text-red-600"
                                    >
                                      {order.location || 'Open confirmed pin in Google Maps'}
                                    </a>
                                  ) : (
                                    <span className="break-words">{order.location}</span>
                                  )}
                                  {order.location_confirmed_at && (
                                    <p className="mt-0.5 text-[11px] text-emerald-700 dark:text-emerald-400">
                                      Customer-confirmed location
                                    </p>
                                  )}
                                </div>
                              </div>
                            )}
                            {order.automatic_reminder_enabled && (
                              <div className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800/70">
                                {order.automatic_reminder_sent_at ? (
                                  <p className="text-emerald-700 dark:text-emerald-300">
                                    Automatic reminder sent {formatReminderSentAt(order.automatic_reminder_sent_at)}.
                                  </p>
                                ) : order.completed ? (
                                  <p className="text-slate-600 dark:text-slate-300">
                                    Reminder will not send while this event is marked completed.
                                  </p>
                                ) : order.automatic_reminder_last_error ? (
                                  <p className="text-red-700 dark:text-red-300">
                                    Reminder failed and will retry: {order.automatic_reminder_last_error}
                                  </p>
                                ) : (
                                  <p className="text-slate-600 dark:text-slate-300">
                                    Automatic reminder set for {REMINDER_LEAD_OPTIONS.find(
                                      (option) => option.value === order.reminder_lead_minutes,
                                    )?.label ?? 'the selected time'}.
                                  </p>
                                )}
                              </div>
                            )}
                            {order.completed && (
                              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800/70">
                                <p className={order.rating_request_sent_at
                                  ? 'text-emerald-700 dark:text-emerald-300'
                                  : order.rating_request_last_error
                                    ? 'text-red-700 dark:text-red-300'
                                    : 'text-slate-600 dark:text-slate-300'}
                                >
                                  {order.rating_request_sent_at
                                    ? `Rating request sent ${formatReminderSentAt(order.rating_request_sent_at)}.`
                                    : order.rating_request_last_error
                                      ? `Rating SMS not sent: ${order.rating_request_last_error}`
                                      : 'Rating request has not been sent.'}
                                </p>
                                {!order.rating_request_sent_at && (
                                  <button
                                    type="button"
                                    onClick={() => sendRatingRequest(order)}
                                    disabled={!order.phone || saving || reminderSendingId !== null || ratingSendingId !== null}
                                    title={order.phone ? 'Retry the rating request SMS' : 'Add a customer phone number to send a rating request'}
                                    className="inline-flex items-center gap-1.5 font-semibold text-red-600 hover:text-red-700 disabled:cursor-not-allowed disabled:text-slate-400 dark:text-red-400"
                                  >
                                    <MessageSquareText className="h-3.5 w-3.5" />
                                    {ratingSendingId === order.id ? 'Sending…' : 'Send rating SMS'}
                                  </button>
                                )}
                              </div>
                            )}
                            {order.customer_rating && (
                              <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 dark:border-amber-900 dark:bg-amber-950/20">
                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                                    Customer rating
                                  </p>
                                  <p
                                    className="shrink-0 text-sm font-bold text-amber-600 dark:text-amber-400"
                                    aria-label={`${order.customer_rating.rating} out of 5 stars`}
                                  >
                                    {'★'.repeat(order.customer_rating.rating)}
                                    <span className="ml-1 text-xs font-medium text-slate-600 dark:text-slate-300">
                                      {order.customer_rating.rating}/5
                                    </span>
                                  </p>
                                </div>
                                {order.customer_rating.feedback ? (
                                  <p className="mt-1 whitespace-pre-wrap break-words text-xs text-slate-700 dark:text-slate-200">
                                    {order.customer_rating.feedback}
                                  </p>
                                ) : (
                                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                    No written comment.
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEditOrderForm(order)}
                              disabled={saving || reminderSendingId !== null || ratingSendingId !== null}
                              aria-label={`Edit ${order.title}`}
                              title="Edit event"
                              className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-300 text-slate-500 transition hover:border-red-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-red-950"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleCompleted(order)}
                              disabled={saving || reminderSendingId !== null || ratingSendingId !== null}
                              aria-label={order.completed ? `Mark ${order.title} as not completed` : `Mark ${order.title} as completed`}
                              title={order.completed ? 'Mark as scheduled' : 'Mark as completed'}
                              className={`flex h-8 w-8 items-center justify-center rounded-full border transition ${order.completed ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-slate-300 text-transparent hover:border-emerald-500 hover:bg-emerald-50 dark:border-slate-600 dark:hover:bg-emerald-950'}`}
                            >
                              <Check className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                        {!order.completed && (
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                            <div>
                              <button
                                type="button"
                                onClick={() => sendReminder(order)}
                                disabled={!order.phone || saving || reminderSendingId !== null}
                                title={order.phone ? 'Send an SMS reminder to the customer' : 'Add a customer phone number to send a reminder'}
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 transition hover:text-red-700 disabled:cursor-not-allowed disabled:text-slate-400 dark:text-red-400 dark:hover:text-red-300 dark:disabled:text-slate-500"
                              >
                                <BellRing className="h-3.5 w-3.5" />
                                {reminderSendingId === order.id
                                  ? 'Sending…'
                                  : !order.phone
                                    ? 'Add phone for reminder'
                                    : order.reminder_sent_at
                                      ? 'Send again now'
                                      : 'Send now'}
                              </button>
                              {order.reminder_sent_at && (
                                <p className="mt-1 text-[11px] text-slate-400">
                                  Last sent {formatReminderSentAt(order.reminder_sent_at)}
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setPostponingId(order.id);
                                setPostponeDate(order.date);
                              }}
                              disabled={saving || reminderSendingId !== null}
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

export default function SchedulePage() {
  return (
    <RouteGuard requireAdmin>
      <ScheduleCalendar />
    </RouteGuard>
  );
}
