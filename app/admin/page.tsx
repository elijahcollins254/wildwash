"use client";

import React, { useEffect, useState, useCallback, useMemo, useRef } from "react";
import Link from "next/link";
import RouteGuard from "@/components/RouteGuard";
import OrderStaffDetailsViewer from "@/components/OrderStaffDetailsViewer";
import { client } from "@/lib/api/client";
import { useDispatch, useSelector } from "react-redux";
import { RootState, AppDispatch } from "@/redux/store";
import { useInfiniteScroll } from "@/lib/hooks/useInfiniteScroll";
import {
  fetchOrders,
  fetchLocations,
  fetchUsers,
  fetchLoans,
  fetchTradeIns,
  fetchBNPL,
  fetchTransactions,
  setAdminApiClient,
} from "@/redux/features/adminSlice";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
} from "recharts";
import {
  Users,
  Truck,
  CheckCircle,
  DollarSign,
  Loader2,
  AlertCircle,
  RefreshCw,
  MapPin,
  Eye,
  FileText,
  Receipt,
  Boxes,
} from "lucide-react";
import { FiRefreshCw, FiSearch, FiDownload, FiInbox, FiCheck } from "react-icons/fi";
import { useOrderEvents } from "@/lib/hooks/useOrderEvents";

/* --- Types --- */
type RawOrder = Record<string, any>;
type RawLocation = Record<string, any>;
type RawUser = Record<string, any>;
type RawLoan = Record<string, any>;

type LaundryLocation = {
  id: number;
  name: string;
  region?: string;
  is_active?: boolean;
};

type Order = {
  id?: number;
  code?: string;
  created_at?: string;
  price?: string | number;
  status?: string;
  rider?: string | null;
  washer?: Record<string, any> | null;
  is_scheduled?: boolean;
  raw?: RawOrder;
};

type AdminStats = {
  total_orders: number;
  in_progress: number;
  completed: number;
  revenue: number;
  active_riders: number;
  total_users: number;
};

type RiderLocation = {
  id?: number;
  rider?: string | number | null;
  rider_display?: string | null;
  latitude?: number | string | null;
  longitude?: number | string | null;
  accuracy?: number | null;
  speed?: number | null;
  recorded_at?: string | null;
  raw?: RawLocation;
};

type User = {
  id?: number;
  username?: string;
  email?: string;
  phone?: string;
  phone_number?: string;
  first_name?: string;
  last_name?: string;
  role?: string;
  roles?: string[];
  staff_type?: string;
  service_location?: number | null;
  location?: string;
  is_staff?: boolean;
  is_superuser?: boolean;
  is_active?: boolean;
  date_joined?: string;
  created_at?: string;
  raw?: RawUser;
};

type AdminRiderWallet = {
  rider_id: number;
  username: string;
  name: string;
  phone: string;
  balance: string;
};

type AdminWasherWallet = {
  washer_id: number;
  username: string;
  name: string;
  phone: string;
  balance: string;
};

type LoanApplication = {
  id?: string;
  loan_type?: string;
  loan_amount?: string | number;
  duration_days?: number;
  purpose?: string;
  status?: string;
  total_repayment?: string | number;
  created_at?: string;
  approved_at?: string;
  order_code?: string;
  user_id?: number;
  user_name?: string;
  user_email?: string;
  user_phone?: string;
  guarantors?: Array<{
    id?: string;
    name?: string;
    phone_number?: string;
    email?: string;
  }>;
  raw?: RawLoan;
};

type PartnerApplication = {
  id: number;
  account_is_active: boolean;
  username: string;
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
  status: 'pending' | 'approved' | 'rejected';
  reviewer_notes: string;
  active_order_count: number;
  completed_order_count: number;
  average_rating: number | null;
  rating_count: number;
  created_at: string;
};

type TradeIn = {
  id?: number;
  user_id?: number;
  user_name?: string;
  user_phone?: string;
  description?: string;
  estimated_price?: string | number;
  contact_phone?: string;
  status?: string;
  created_at?: string;
  raw?: Record<string, any>;
};

type BNPLUser = {
  id?: number;
  user_id?: number;
  user_name?: string;
  user_phone?: string;
  is_enrolled?: boolean;
  is_active?: boolean;
  credit_limit?: string | number;
  current_balance?: string | number;
  created_at?: string;
  updated_at?: string;
  raw?: Record<string, any>;
};

/* --- Module-Level Constants --- */
const STATUS_COLORS: Record<string, string> = {
  'delivered': 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400',
  'cancelled': 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400',
  'default': 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400',
};

const TRANSACTION_STATUS_COLORS: Record<string, string> = {
  'success': 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400',
  'failed': 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400',
  'pending': 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400',
  'initiated': 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400',
};

const LOAN_STATUS_COLORS: Record<string, string> = {
  'approved': 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400',
  'rejected': 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400',
  'pending': 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400',
  'default': 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400',
};

/* --- Helper Functions --- */
function getStatusColorClass(status: string | undefined, colorMap: Record<string, string> = STATUS_COLORS): string {
  if (!status) return colorMap['default'];
  return colorMap[status] || colorMap['default'];
}

function getRiderNameHelper(rider: any): string {
  if (!rider) return '';
  if (typeof rider === 'string') return rider;
  if (typeof rider === 'number') return String(rider);
  if (typeof rider === 'object') {
    return rider.username || rider.first_name || rider.name || String(rider.id || '');
  }
  return '';
}

/* --- Component --- */
export default function AdminPage(): React.ReactElement {
  const dispatch = useDispatch<AppDispatch>();

  // Redux state
  const adminState = useSelector((state: RootState) => state.admin);
  const {
    orders,
    locations,
    users,
    loans,
    tradeIns,
    bnplUsers,
    transactions,
    ordersLoading,
    locationsLoading,
    usersLoading,
    loansLoading,
    tradeInsLoading,
    bnplLoading,
    transactionsLoading,
    ordersRefreshing,
    locationsRefreshing,
    usersRefreshing,
    loansRefreshing,
    tradeInsRefreshing,
    bnplRefreshing,
    transactionsRefreshing,
    ordersError,
    locationsError,
    usersError,
    loansError,
    tradeInsError,
    bnplError,
    transactionsError,
  } = adminState;

  // Local UI state
  const [activeTab, setActiveTab] = useState<'orders' | 'riders' | 'users' | 'loans' | 'partners' | 'tradeins' | 'bnpl' | 'transactions' | 'analytics'>('orders');
  const [ordersPage, setOrdersPage] = useState(1);
  const [totalOrdersCount, setTotalOrdersCount] = useState(0);
  const [allOrders, setAllOrders] = useState<Order[]>([]);
  const [scheduledOrders, setScheduledOrders] = useState<Order[]>([]);
  const [scheduledOrdersLoading, setScheduledOrdersLoading] = useState(true);
  const [scheduledOrdersError, setScheduledOrdersError] = useState('');
  const [adminStats, setAdminStats] = useState<AdminStats | null>(null);
  const [adminStatsLoading, setAdminStatsLoading] = useState(true);
  const [adminStatsError, setAdminStatsError] = useState('');
  const [ordersPageLoading, setOrdersPageLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [reachedEndOfOrders, setReachedEndOfOrders] = useState(false);
  const [progressiveLoadedCount, setProgressiveLoadedCount] = useState(0);
  const tableScrollRef = useRef<HTMLDivElement>(null);
  const progressiveLoadTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [riderFilter, setRiderFilter] = useState<string>('');
  const [locationFilter, setLocationFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [dateFilter, setDateFilter] = useState<'today' | 'week' | 'month' | 'custom'>('week');
  const [userSearchQuery, setUserSearchQuery] = useState<string>('');
  const [userRoleFilter, setUserRoleFilter] = useState<string>('');
  const [userJoinDateFilter, setUserJoinDateFilter] = useState<string>('');
  const [loanStatusFilter, setLoanStatusFilter] = useState<string>('');
  const [tradeInStatusFilter, setTradeInStatusFilter] = useState<string>('');
  const [bnplSearchQuery, setBnplSearchQuery] = useState<string>('');
  const [transactionStatusFilter, setTransactionStatusFilter] = useState<string>('');
  const [transactionProviderFilter, setTransactionProviderFilter] = useState<string>('');
  const [selectedLoan, setSelectedLoan] = useState<LoanApplication | null>(null);
  const [selectedOrderForDetails, setSelectedOrderForDetails] = useState<Order | null>(null);
  const [staffDetailsModalOpen, setStaffDetailsModalOpen] = useState(false);

  // User Management States
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editFormData, setEditFormData] = useState({ first_name: '', last_name: '', email: '', phone: '' });
  const [userActionLoading, setUserActionLoading] = useState(false);
  const [userActionError, setUserActionError] = useState<string | null>(null);
  const [userActionSuccess, setUserActionSuccess] = useState<string | null>(null);
  const [activityLogs, setActivityLogs] = useState<any[]>([]);
  const [selectedUserForLogs, setSelectedUserForLogs] = useState<User | null>(null);
  const [riderWallets, setRiderWallets] = useState<AdminRiderWallet[]>([]);
  const [riderWalletsLoading, setRiderWalletsLoading] = useState(false);
  const [riderWalletActionError, setRiderWalletActionError] = useState('');
  const [riderWalletActionMessage, setRiderWalletActionMessage] = useState('');
  const [riderCreditAmounts, setRiderCreditAmounts] = useState<Record<number, string>>({});
  const [riderCreditReasons, setRiderCreditReasons] = useState<Record<number, string>>({});
  const [washerWallets, setWasherWallets] = useState<AdminWasherWallet[]>([]);
  const [washerWalletsLoading, setWasherWalletsLoading] = useState(false);
  const [washerWalletActionError, setWasherWalletActionError] = useState('');
  const [washerWalletActionMessage, setWasherWalletActionMessage] = useState('');
  const [washerCreditAmounts, setWasherCreditAmounts] = useState<Record<number, string>>({});
  const [washerCreditReasons, setWasherCreditReasons] = useState<Record<number, string>>({});
  const [partnerApplications, setPartnerApplications] = useState<PartnerApplication[]>([]);
  const [partnerApplicationsLoading, setPartnerApplicationsLoading] = useState(false);
  const [partnerApplicationsError, setPartnerApplicationsError] = useState('');
  const [partnerReviewNotes, setPartnerReviewNotes] = useState<Record<number, string>>({});
  const [partnerReviewingId, setPartnerReviewingId] = useState<number | null>(null);
  const [partnerStatusFilter, setPartnerStatusFilter] = useState('');
  const [selectedPartnerApplications, setSelectedPartnerApplications] = useState<number[]>([]);
  const [partnerBulkStatusLoading, setPartnerBulkStatusLoading] = useState(false);
  const [partnerBulkStatusMessage, setPartnerBulkStatusMessage] = useState('');

  const loadPartnerApplications = useCallback(async () => {
    setPartnerApplicationsLoading(true);
    setPartnerApplicationsError('');
    try {
      const data = await client.get('/users/partner-applications/');
      const applications = Array.isArray(data) ? data : Array.isArray(data?.results) ? data.results : [];
      setPartnerApplications(applications);
    } catch (loadError) {
      setPartnerApplicationsError(loadError instanceof Error ? loadError.message : 'Unable to load partner applications.');
    } finally {
      setPartnerApplicationsLoading(false);
    }
  }, []);

  const reviewPartnerApplication = useCallback(async (applicationId: number, decision: 'approve' | 'reject') => {
    setPartnerReviewingId(applicationId);
    setPartnerApplicationsError('');
    try {
      const updated = await client.post(`/users/partner-applications/${applicationId}/${decision}/`, {
        notes: partnerReviewNotes[applicationId] ?? '',
      });
      setPartnerApplications((current) => current.map((application) => application.id === applicationId ? updated : application));
    } catch (reviewError) {
      setPartnerApplicationsError(reviewError instanceof Error ? reviewError.message : 'Unable to update this application.');
    } finally {
      setPartnerReviewingId(null);
    }
  }, [partnerReviewNotes]);

  const setSelectedPartnerAccountsActive = useCallback(async (isActive: boolean) => {
    setPartnerBulkStatusLoading(true);
    setPartnerApplicationsError('');
    setPartnerBulkStatusMessage('');
    try {
      const result = await client.post('/users/partner-applications/bulk-account-status/', {
        application_ids: selectedPartnerApplications,
        is_active: isActive,
      });
      setPartnerApplications((current) => current.map((application) => (
        selectedPartnerApplications.includes(application.id)
          ? { ...application, account_is_active: isActive }
          : application
      )));
      setPartnerBulkStatusMessage(`${result.updated_count} partner account(s) ${isActive ? 'activated' : 'disabled'}.`);
      setSelectedPartnerApplications([]);
    } catch (statusError) {
      setPartnerApplicationsError(statusError instanceof Error ? statusError.message : 'Unable to update selected partner accounts.');
    } finally {
      setPartnerBulkStatusLoading(false);
    }
  }, [selectedPartnerApplications]);

  // Initialize Redux API client once
  useEffect(() => {
    setAdminApiClient(client);
    
    // Cleanup on unmount
    return () => {
      if (progressiveLoadTimeoutRef.current) {
        clearTimeout(progressiveLoadTimeoutRef.current);
      }
    };
  }, []);

  // Fetch orders with limit support for progressive loading
  const fetchOrdersWithLimit = useCallback(async (limit: number) => {
    try {
      // Optimize: Request only necessary fields to reduce payload size and parsing time
      // Using page_size instead of limit (Django's PageNumberPagination)
      const data = await client.get(
        `/orders/?page_size=${limit}&fields=id,code,created_at,price,total_price,status,rider,pickup_rider,delivery_rider,washer,user,service_location,order_items`
      );
      const list: any[] = Array.isArray(data?.results) ? data.results : [];
      const count = data?.count || 0;
      
      setTotalOrdersCount(count);
      
      // Transform with 'raw' property for admin compatibility
      const transformedOrders = list.map((order: any) => ({
        ...order,
        raw: order
      }));
      
      // Accumulate orders (don't replace)
      setAllOrders(transformedOrders);
      setProgressiveLoadedCount(limit);
      return { orders: transformedOrders, total: count };
    } catch (err: any) {
      console.error('Error fetching orders:', err);
      return { orders: [], total: 0 };
    }
  }, []);

  const fetchScheduledOrders = useCallback(async () => {
    setScheduledOrdersLoading(true);
    setScheduledOrdersError('');
    try {
      const response: unknown = await client.get('/orders/scheduled/');
      if (!Array.isArray(response)) {
        throw new Error('The schedule API returned an invalid response.');
      }

      const transformedOrders: Order[] = response.map((entry: any) => {
        if (
          typeof entry.id !== 'number'
          || typeof entry.order_code !== 'string'
          || typeof entry.date !== 'string'
          || typeof entry.time !== 'string'
        ) {
          throw new Error('The schedule API returned an invalid order.');
        }

        const customer = typeof entry.customer === 'string' ? entry.customer : '';
        const paidAmount = entry.rider_amount_paid;
        const amount = paidAmount !== null && paidAmount !== undefined
          ? paidAmount
          : entry.estimated_total ?? 0;
        const nameParts = customer.trim().split(/\s+/);
        const raw: RawOrder = {
          schedule_entry: true,
          title: entry.title ?? '',
          is_paid: paidAmount !== null && paidAmount !== undefined,
          user: {
            username: customer,
            first_name: nameParts[0] ?? '',
            last_name: nameParts.slice(1).join(' '),
            phone: entry.phone ?? '',
            location: entry.location ?? '',
          },
        };

        return {
          id: -entry.id,
          code: entry.order_code,
          created_at: `${entry.date}T${entry.time}`,
          price: amount,
          status: entry.completed ? 'delivered' : 'scheduled',
          rider: null,
          washer: null,
          is_scheduled: true,
          raw,
        };
      });

      setScheduledOrders(transformedOrders);
    } catch (loadError) {
      console.error('Unable to load scheduled orders for admin.', loadError);
      setScheduledOrdersError(loadError instanceof Error ? loadError.message : 'Unable to load scheduled orders.');
    } finally {
      setScheduledOrdersLoading(false);
    }
  }, []);

  const fetchAdminStats = useCallback(async () => {
    setAdminStatsLoading(true);
    setAdminStatsError('');
    try {
      const response: unknown = await client.get('/orders/admin-stats/');
      if (!response || typeof response !== 'object') {
        throw new Error('The admin stats API returned an invalid response.');
      }

      const stats = response as Record<string, unknown>;
      const fields: Array<keyof AdminStats> = [
        'total_orders',
        'in_progress',
        'completed',
        'revenue',
        'active_riders',
        'total_users',
      ];
      if (!fields.every((field) => (
        typeof stats[field] === 'number' && Number.isFinite(stats[field])
      ))) {
        throw new Error('The admin stats API returned invalid totals.');
      }

      setAdminStats(stats as AdminStats);
    } catch (loadError) {
      console.error('Unable to load admin order statistics.', loadError);
      setAdminStatsError(loadError instanceof Error ? loadError.message : 'Unable to load admin statistics.');
    } finally {
      setAdminStatsLoading(false);
    }
  }, []);

  // Progressive loading: Load 5 → 10 → 15 → 20 with delays
  const startProgressiveLoad = useCallback(() => {
    // Clear any pending timeouts
    if (progressiveLoadTimeoutRef.current) {
      clearTimeout(progressiveLoadTimeoutRef.current);
    }

    // Load 5 items immediately
    setOrdersPageLoading(true);
    fetchOrdersWithLimit(5).then(() => {
      setOrdersPageLoading(false);

      // Load 10 after 500ms
      progressiveLoadTimeoutRef.current = setTimeout(async () => {
        setIsLoadingMore(true);
        await fetchOrdersWithLimit(10);
        setIsLoadingMore(false);
      }, 500);

      // Load 15 after 1s
      progressiveLoadTimeoutRef.current = setTimeout(async () => {
        setIsLoadingMore(true);
        await fetchOrdersWithLimit(15);
        setIsLoadingMore(false);
      }, 1000);

      // Load 20 after 1.5s
      progressiveLoadTimeoutRef.current = setTimeout(async () => {
        setIsLoadingMore(true);
        await fetchOrdersWithLimit(20);
        setIsLoadingMore(false);
      }, 1500);
    });
  }, [fetchOrdersWithLimit]);

  // Legacy function for backward compatibility
  const fetchOrdersPage = useCallback(async (page: number) => {
    const pageSize = 25;
    try {
      setOrdersPageLoading(true);
      const data = await client.get(
        `/orders/?page=${page}&page_size=${pageSize}&fields=id,code,created_at,price,total_price,status,rider,pickup_rider,delivery_rider,washer,user,service_location,order_items`
      );
      const list: any[] = Array.isArray(data?.results) ? data.results : [];
      const count = data?.count || 0;
      
      setTotalOrdersCount(count);
      
      const transformedOrders = list.map((order: any) => ({
        ...order,
        raw: order
      }));
      
      setAllOrders(transformedOrders);
      setProgressiveLoadedCount(list.length);
      setOrdersPageLoading(false);
    } catch (err: any) {
      console.error('Error fetching orders page:', err);
      setOrdersPageLoading(false);
    }
  }, []);

  // Progressive loading on initial mount (orders tab)
  useEffect(() => {
    if (activeTab === 'orders' && allOrders.length === 0) {
      startProgressiveLoad();
    }
  }, [activeTab, startProgressiveLoad]);

  // Infinite scroll detection - load more when user scrolls near bottom
  useEffect(() => {
    let isLoading = false;
    
    const handleScroll = () => {
      if (!tableScrollRef.current || isLoading) return;
      
      const { scrollTop, scrollHeight, clientHeight } = tableScrollRef.current;
      const isNearBottom = scrollHeight - scrollTop - clientHeight < 100;
      
      if (isNearBottom && progressiveLoadedCount < totalOrdersCount && activeTab === 'orders' && !isLoadingMore) {
        // Load next batch
        const nextLimit = Math.min(progressiveLoadedCount + 10, totalOrdersCount);
        if (nextLimit > progressiveLoadedCount) {
          isLoading = true;
          setIsLoadingMore(true);
          fetchOrdersWithLimit(nextLimit).finally(() => {
            isLoading = false;
            setIsLoadingMore(false);
          });
        }
      }
    };

    const scrollContainer = tableScrollRef.current;
    if (scrollContainer && activeTab === 'orders') {
      scrollContainer.addEventListener('scroll', handleScroll);
      return () => scrollContainer.removeEventListener('scroll', handleScroll);
    }
  }, [activeTab, progressiveLoadedCount, totalOrdersCount, fetchOrdersWithLimit, isLoadingMore]);

  // Simple pagination (not infinite scroll)
  const PAGE_SIZE = 25;
  const totalPages = Math.ceil(totalOrdersCount / PAGE_SIZE);

  // Fetch current page when ordersPage changes (for manual pagination if needed)
  useEffect(() => {
    if (ordersPage > 1 && ordersPage <= totalPages) {
      fetchOrdersPage(ordersPage);
    }
  }, [ordersPage, totalPages, fetchOrdersPage]);

  // Display orders: use paginated orders if available, fallback to Redux orders
  const cartOrders = allOrders.length > 0 ? allOrders : orders;
  const displayOrders = [...scheduledOrders, ...cartOrders];
  const scheduledOrderCodes = new Set(scheduledOrders.map((order) => order.code));

  const refreshVisibleOrders = useCallback(() => {
    if (activeTab !== 'orders') return;
    const visibleLimit = Math.max(progressiveLoadedCount, allOrders.length, 20);
    void fetchOrdersWithLimit(visibleLimit);
    void fetchScheduledOrders();
    void fetchAdminStats();
  }, [activeTab, allOrders.length, fetchAdminStats, fetchOrdersWithLimit, fetchScheduledOrders, progressiveLoadedCount]);

  useOrderEvents(refreshVisibleOrders, activeTab === 'orders');

  const updateDisplayedOrder = useCallback((orderId: number, updatedOrder: RawOrder) => {
    setAllOrders((currentOrders) => currentOrders.map((order) => {
      if (order.id !== orderId) return order;
      return {
        ...order,
        ...updatedOrder,
        raw: { ...order.raw, ...updatedOrder },
      };
    }));
  }, []);

  // Helper function to calculate price from order_items with quantities
  const calculateOrderPrice = (order: any): number => {
    if (order.order_items && Array.isArray(order.order_items) && order.order_items.length > 0) {
      return order.order_items.reduce((total: number, item: any) => {
        const itemPrice = Number(item.service_price ?? 0);
        const quantity = Number(item.quantity ?? 1);
        return total + (itemPrice * quantity);
      }, 0);
    }
    return Number(order.total_price ?? order.price ?? order.price_display ?? 0);
  };

  // User Management Functions
  const updateUserDetails = useCallback(async (userId: number, data: any) => {
    setUserActionLoading(true);
    setUserActionError(null);
    try {
      await client.patch(`/users/users/${userId}/`, {
        first_name: data.first_name,
        last_name: data.last_name,
        email: data.email,
        phone_number: data.phone,
      });
      setUserActionSuccess('User details updated successfully');
      setEditModalOpen(false);
      dispatch(fetchUsers());
      setTimeout(() => setUserActionSuccess(null), 3000);
    } catch (err: any) {
      setUserActionError(err?.message ?? 'Failed to update user');
    } finally {
      setUserActionLoading(false);
    }
  }, [dispatch]);

  const resetUserPassword = useCallback(async (userId: number, email: string) => {
    setUserActionLoading(true);
    setUserActionError(null);
    try {
      await client.post('/users/password-reset/', { email });
      setUserActionSuccess('Password reset email sent successfully');
      setTimeout(() => setUserActionSuccess(null), 3000);
    } catch (err: any) {
      setUserActionError(err?.message ?? 'Failed to send password reset email');
    } finally {
      setUserActionLoading(false);
    }
  }, []);

  const changeUserRole = useCallback(async (userId: number, newRole: string) => {
    setUserActionLoading(true);
    setUserActionError(null);
    try {
      const payload: any = {};
      if (newRole === 'admin') {
        payload.is_superuser = true;
        payload.is_staff = true;
      } else if (newRole === 'staff') {
        payload.is_staff = true;
        payload.is_superuser = false;
      } else {
        payload.is_staff = false;
        payload.is_superuser = false;
        payload.role = newRole || 'customer';
      }
      await client.patch(`/users/users/${userId}/`, payload);
      setUserActionSuccess(`User role changed to ${newRole}`);
      dispatch(fetchUsers());
      setTimeout(() => setUserActionSuccess(null), 3000);
    } catch (err: any) {
      setUserActionError(err?.message ?? 'Failed to change user role');
    } finally {
      setUserActionLoading(false);
    }
  }, [dispatch]);

  const toggleUserStatus = useCallback(async (userId: number, shouldDeactivate: boolean) => {
    setUserActionLoading(true);
    setUserActionError(null);
    try {
      await client.patch(`/users/users/${userId}/`, { is_active: !shouldDeactivate });
      setUserActionSuccess(shouldDeactivate ? 'User account suspended' : 'User account reactivated');
      dispatch(fetchUsers());
      setTimeout(() => setUserActionSuccess(null), 3000);
    } catch (err: any) {
      setUserActionError(err?.message ?? 'Failed to change user status');
    } finally {
      setUserActionLoading(false);
    }
  }, [dispatch]);

  const fetchActivityLogs = useCallback(async (userId: number) => {
    try {
      const response = await client.get(`/users/users/${userId}/activity-logs/`);
      setActivityLogs(Array.isArray(response) ? response : response?.results ?? []);
    } catch (err: any) {
      console.error('Failed to load activity logs:', err);
      setActivityLogs([]);
    }
  }, []);

  const handleRiderAssignment = useCallback(async (orderId: number, riderId: number, orderStatus?: string) => {
    try {
      // Determine if this is a pickup or delivery rider assignment based on order status
      const payload: any = {};
      
      // Default to pickup_rider for most statuses
      if (!orderStatus || ['requested', 'pending_assignment', 'assigned_pickup', 'picked', 'in_progress', 'washed', 'folded'].includes(orderStatus)) {
        payload.pickup_rider = riderId;
      } 
      // Use delivery_rider for ready and delivery stages
      else if (['ready', 'pending_delivery', 'assigned_delivery'].includes(orderStatus)) {
        payload.delivery_rider = riderId;
      } 
      // Fallback to old rider field for compatibility
      else {
        payload.rider = riderId;
      }
      
      const updatedOrder = await client.patch(`/orders/update/?id=${orderId}`, payload);
      if (updatedOrder && typeof updatedOrder === 'object') {
        updateDisplayedOrder(orderId, updatedOrder);
      }
      setUserActionSuccess('Rider assigned successfully');
      dispatch(fetchOrders());
      setTimeout(() => setUserActionSuccess(null), 3000);
    } catch (err: any) {
      setUserActionError(err?.message ?? 'Failed to assign rider');
      setTimeout(() => setUserActionError(null), 3000);
      throw err;
    }
  }, [dispatch, updateDisplayedOrder]);

  const handleWasherAssignment = useCallback(async (orderId: number, washerId: number) => {
    const response = await client.post('/orders/assign-washer/', {
      order_id: orderId,
      washer_id: washerId,
    });
    const washer = response?.washer;
    setAllOrders((current) => current.map((order) => (
      order.id === orderId
        ? { ...order, washer, raw: { ...order.raw, washer } }
        : order
    )));
    setUserActionSuccess(response?.sms_sent
      ? 'Washer assigned successfully. SMS notification sent.'
      : `Washer assigned successfully. ${response?.sms_message || 'SMS notification could not be confirmed.'}`);
    dispatch(fetchOrders());
    setTimeout(() => setUserActionSuccess(null), 3000);
  }, [dispatch]);

  const loadRiderWallets = useCallback(async () => {
    setRiderWalletsLoading(true);
    setRiderWalletActionError('');
    try {
      const data = await client.get('/riders/wallets/');
      setRiderWallets(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setRiderWalletActionError(err?.message || 'Unable to load rider wallets.');
    } finally {
      setRiderWalletsLoading(false);
    }
  }, []);

  const creditRiderWallet = useCallback(async (riderId: number) => {
    setRiderWalletActionError('');
    setRiderWalletActionMessage('');
    try {
      await client.post(`/riders/wallets/${riderId}/credit/`, {
        amount: riderCreditAmounts[riderId],
        reason: riderCreditReasons[riderId],
      });
      setRiderWalletActionMessage('Wallet credited and audit entry recorded.');
      setRiderCreditAmounts((current) => ({ ...current, [riderId]: '' }));
      await loadRiderWallets();
    } catch (err: any) {
      setRiderWalletActionError(err?.message || 'Unable to credit rider wallet.');
    }
  }, [loadRiderWallets, riderCreditAmounts, riderCreditReasons]);

  const loadWasherWallets = useCallback(async () => {
    setWasherWalletsLoading(true);
    setWasherWalletActionError('');
    try {
      const data = await client.get('/riders/washer-wallets/');
      setWasherWallets(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setWasherWalletActionError(err?.message || 'Unable to load washer wallets.');
    } finally {
      setWasherWalletsLoading(false);
    }
  }, []);

  const creditWasherWallet = useCallback(async (washerId: number) => {
    setWasherWalletActionError('');
    setWasherWalletActionMessage('');
    try {
      await client.post(`/riders/washer-wallets/${washerId}/credit/`, {
        amount: washerCreditAmounts[washerId],
        reason: washerCreditReasons[washerId],
      });
      setWasherWalletActionMessage('Washer wallet credited and audit entry recorded.');
      setWasherCreditAmounts((current) => ({ ...current, [washerId]: '' }));
      await loadWasherWallets();
    } catch (err: any) {
      setWasherWalletActionError(err?.message || 'Unable to credit washer wallet.');
    }
  }, [loadWasherWallets, washerCreditAmounts, washerCreditReasons]);

  const handleLaundryAssignment = useCallback(async (orderId: number, locationId: number, location: LaundryLocation) => {
    await client.post('/orders/assign-location/', {
      order_id: orderId,
      service_location_id: locationId,
    });
    setAllOrders((currentOrders) => currentOrders.map((order) => (
      order.id === orderId
        ? { ...order, raw: { ...order.raw, service_location: location } }
        : order
    )));
    setUserActionSuccess(`Order assigned to ${location.name}`);
    setTimeout(() => setUserActionSuccess(null), 3000);
  }, []);

  const openEditModal = (user: User) => {
    setSelectedUser(user);
    setEditFormData({
      first_name: user.first_name || '',
      last_name: user.last_name || '',
      email: user.email || '',
      phone: user.phone || '',
    });
    setEditModalOpen(true);
  };

  // Track which tabs have been loaded to avoid re-fetching
  const loadedTabsRef = useRef<Set<string>>(new Set());

  // Initial data load - PARALLEL for optimal performance
  // Orders, Locations, and Users load simultaneously
  useEffect(() => {
    const loadInitialData = async () => {
      try {
        // Load ALL initial data in parallel (not sequential)
        await Promise.all([
          // Step 1: Load first page of orders (priority)
          fetchOrdersPage(1).then(() => {
            setOrdersPage(1);
            loadedTabsRef.current.add('orders');
          }),

          fetchScheduledOrders(),

          fetchAdminStats(),
          
          // Step 2: Load locations in parallel (for rider tracking)
          dispatch(fetchLocations()).unwrap().catch(() => {
            loadedTabsRef.current.add('riders');
          }),
          
          // Step 3: Load users in parallel (for rider assignment dropdown)
          dispatch(fetchUsers()).unwrap().catch(() => {
            loadedTabsRef.current.add('users');
          })
        ]);
      } catch (err) {
        console.error('Error loading initial data:', err);
      }
    };

    loadInitialData();
  }, [dispatch, fetchAdminStats, fetchOrdersPage, fetchScheduledOrders]);

  // Lazy load other tabs when clicked
  useEffect(() => {
    if (activeTab === 'loans' && !loadedTabsRef.current.has('loans')) {
      dispatch(fetchLoans());
      loadedTabsRef.current.add('loans');
    } else if (activeTab === 'tradeins' && !loadedTabsRef.current.has('tradeins')) {
      dispatch(fetchTradeIns());
      loadedTabsRef.current.add('tradeins');
    } else if (activeTab === 'bnpl' && !loadedTabsRef.current.has('bnpl')) {
      dispatch(fetchBNPL());
      loadedTabsRef.current.add('bnpl');
    } else if (activeTab === 'transactions' && !loadedTabsRef.current.has('transactions')) {
      dispatch(fetchTransactions());
      loadedTabsRef.current.add('transactions');
    } else if (activeTab === 'partners' && !loadedTabsRef.current.has('partners')) {
      void loadPartnerApplications();
      loadedTabsRef.current.add('partners');
    }
    // 'analytics' tab uses existing orders data, no fetch needed
  }, [activeTab, dispatch, loadPartnerApplications]);

  useEffect(() => {
    if (activeTab === 'riders') void loadRiderWallets();
  }, [activeTab, loadRiderWallets]);

  useEffect(() => {
    if (activeTab === 'analytics') void loadWasherWallets();
  }, [activeTab, loadWasherWallets]);

  // Latest location per rider - memoized to avoid recalculation
  const { latestLocationByRider, riderCount } = useMemo(() => {
    const map = new Map<string, RiderLocation>();
    for (const loc of locations) {
      const key = String(loc.rider ?? loc.rider_display ?? loc.id ?? Math.random());
      const existing = map.get(key);
      const tsExisting = existing ? new Date(existing.recorded_at ?? existing.raw?.created_at ?? 0).getTime() : 0;
      const tsNew = new Date(loc.recorded_at ?? loc.raw?.created_at ?? 0).getTime();
      if (!existing || tsNew >= tsExisting) map.set(key, loc);
    }
    const latest = Array.from(map.entries()).map(([riderKey, loc]) => ({ riderKey, ...loc }));
    return { latestLocationByRider: latest, riderCount: latest.length };
  }, [locations]);

  // daily stats for charts
  const dailyStats = Object.values(
    displayOrders.reduce((acc: Record<string, { date: string; orders: number; revenue: number }>, o) => {
      const date = o.created_at?.split?.("T")?.[0] ?? new Date().toISOString().split("T")[0];
      if (!acc[date]) acc[date] = { date, orders: 0, revenue: 0 };
      acc[date].orders += 1;
      const price = Number(o.price ?? 0);
      acc[date].revenue += isNaN(price) ? 0 : price;
      return acc;
    }, {})
  );

  const refreshAll = async () => {
    // Reset orders to first page and refresh from API
    await Promise.all([fetchOrdersPage(1), fetchScheduledOrders(), fetchAdminStats()]);
    setOrdersPage(1);
    dispatch(fetchLocations());
    dispatch(fetchUsers());
    dispatch(fetchLoans());
    dispatch(fetchTradeIns());
    dispatch(fetchBNPL());
    dispatch(fetchTransactions());
  };

  // filter helpers
  const getRiderName = useCallback((rider: any): string => {
    return getRiderNameHelper(rider);
  }, []);

  const availableStatuses = Array.from(new Set(displayOrders.map(o => (o.status ?? '').toString()))).filter(Boolean);
  const availableRiders = Array.from(new Set(displayOrders.map(o => getRiderName(o.rider)))).filter(Boolean);
  const availableLocations = Array.from(new Set(displayOrders.map(o => (o.raw?.user?.location || '').toString()))).filter(Boolean);

  const getDateRange = useCallback(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    switch (dateFilter) {
      case 'today':
        return {
          start: today.toISOString().split('T')[0],
          end: new Date().toISOString().split('T')[0]
        };
      case 'week':
        const weekStart = new Date(today);
        weekStart.setDate(today.getDate() - 7);
        return {
          start: weekStart.toISOString().split('T')[0],
          end: new Date().toISOString().split('T')[0]
        };
      case 'month':
        const monthStart = new Date(today);
        monthStart.setMonth(today.getMonth() - 1);
        return {
          start: monthStart.toISOString().split('T')[0],
          end: new Date().toISOString().split('T')[0]
        };
      case 'custom':
        return {
          start: startDate,
          end: endDate
        };
      default:
        return { start: '', end: '' };
    }
  }, [dateFilter, startDate, endDate]);

  const filteredOrders = useMemo(() => {
    const filtered = displayOrders.filter(o => {
      if (statusFilter && String(o.status ?? '').toLowerCase() !== statusFilter.toLowerCase()) return false;
      if (riderFilter && getRiderName(o.rider).toLowerCase() !== riderFilter.toLowerCase()) return false;
      if (locationFilter) {
        const customerLocation = (o.raw?.user?.location || '').toLowerCase();
        if (customerLocation !== locationFilter.toLowerCase()) return false;
      }
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const matchesCode = String(o.code ?? '').toLowerCase().includes(q);
        const matchesRider = getRiderName(o.rider).toLowerCase().includes(q);
        if (!matchesCode && !matchesRider) return false;
      }

      // Date filtering
      const { start, end } = getDateRange();
      if (start && end) {
        const orderDate = o.created_at?.split('T')[0];
        if (!orderDate || orderDate < start || orderDate > end) return false;
      }

      return true;
    });
    
    // Sort by creation date (latest first)
    return [...filtered].sort((a, b) => {
      const dateA = new Date(a.created_at || 0).getTime();
      const dateB = new Date(b.created_at || 0).getTime();
      return dateB - dateA; // Descending order (latest first)
    });
  }, [displayOrders, statusFilter, riderFilter, locationFilter, searchQuery, dateFilter, startDate, endDate, getRiderName, getDateRange]);

  const filteredUsers = useMemo(() => {
    return users.filter(u => {
      // Search by username, email, or name
      if (userSearchQuery) {
        const q = userSearchQuery.toLowerCase();
        const matchesUsername = String(u.username ?? '').toLowerCase().includes(q);
        const matchesEmail = String(u.email ?? '').toLowerCase().includes(q);
        const matchesName = `${u.first_name ?? ''} ${u.last_name ?? ''}`.toLowerCase().includes(q);
        if (!matchesUsername && !matchesEmail && !matchesName) return false;
      }

      // Filter by role
      if (userRoleFilter) {
        if (userRoleFilter === 'admin' && !u.is_superuser) return false;
        if (userRoleFilter === 'staff' && (!u.is_staff || u.is_superuser)) return false;
        if (userRoleFilter === 'user' && (u.is_staff || u.is_superuser)) return false;
      }

      // Filter by join date
      if (userJoinDateFilter) {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const userJoinDate = new Date(u.date_joined ?? '');
        userJoinDate.setHours(0, 0, 0, 0);

        switch (userJoinDateFilter) {
          case 'today':
            if (userJoinDate.getTime() !== today.getTime()) return false;
            break;
          case 'week':
            const weekAgo = new Date(today);
            weekAgo.setDate(today.getDate() - 7);
            if (userJoinDate.getTime() < weekAgo.getTime()) return false;
            break;
          case 'month':
            const monthAgo = new Date(today);
            monthAgo.setMonth(today.getMonth() - 1);
            if (userJoinDate.getTime() < monthAgo.getTime()) return false;
            break;
        }
      }

      return true;
    });
  }, [users, userSearchQuery, userRoleFilter, userJoinDateFilter]);

  // Compute body JSX separately to avoid complex inline nested ternaries in JSX
  const body = (() => {
    // Show error state only if there's an actual error (not loading)
    if ((ordersError || locationsError) && !ordersLoading && !locationsLoading) {
      return (
        <div className="py-8">
          {ordersError && <div className="mb-2 text-red-600 flex items-center gap-2"><AlertCircle className="w-4 h-4"/> Orders error: {ordersError}</div>}
          {locationsError && <div className="text-red-600 flex items-center gap-2"><AlertCircle className="w-4 h-4"/> Riders error: {locationsError}</div>}
        </div>
      );
    }

    return (
      <div className="min-w-0">
        {/* Tab Navigation */}
        <div className="mb-8 flex gap-2 sm:gap-3 md:gap-4 overflow-x-auto overflow-y-hidden pb-2 -mx-4 px-4 sm:mx-0 sm:px-0">
          <button
            onClick={() => setActiveTab('orders')}
            className={`px-3 sm:px-6 md:px-8 py-2 sm:py-3 text-xs sm:text-sm md:text-base font-semibold rounded-lg transition-all whitespace-nowrap flex-shrink-0 ${
              activeTab === 'orders'
                ? 'bg-red-600 text-white shadow-lg hover:bg-red-700'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            Orders
          </button>
          <button
            onClick={() => setActiveTab('riders')}
            className={`px-3 sm:px-6 md:px-8 py-2 sm:py-3 text-xs sm:text-sm md:text-base font-semibold rounded-lg transition-all whitespace-nowrap flex-shrink-0 ${
              activeTab === 'riders'
                ? 'bg-red-600 text-white shadow-lg hover:bg-red-700'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            Riders
          </button>
          <button
            onClick={() => setActiveTab('users')}
            className={`px-3 sm:px-6 md:px-8 py-2 sm:py-3 text-xs sm:text-sm md:text-base font-semibold rounded-lg transition-all whitespace-nowrap flex-shrink-0 ${
              activeTab === 'users'
                ? 'bg-red-600 text-white shadow-lg hover:bg-red-700'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            Users
          </button>
          <button
            onClick={() => setActiveTab('loans')}
            className={`px-3 sm:px-6 md:px-8 py-2 sm:py-3 text-xs sm:text-sm md:text-base font-semibold rounded-lg transition-all whitespace-nowrap flex-shrink-0 ${
              activeTab === 'loans'
                ? 'bg-red-600 text-white shadow-lg hover:bg-red-700'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            Loans
          </button>
          <button
            onClick={() => setActiveTab('partners')}
            className={`px-3 sm:px-6 md:px-8 py-2 sm:py-3 text-xs sm:text-sm md:text-base font-semibold rounded-lg transition-all whitespace-nowrap flex-shrink-0 ${
              activeTab === 'partners'
                ? 'bg-red-600 text-white shadow-lg hover:bg-red-700'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            Partner applications
          </button>
          <button
            onClick={() => setActiveTab('tradeins')}
            className={`px-3 sm:px-6 md:px-8 py-2 sm:py-3 text-xs sm:text-sm md:text-base font-semibold rounded-lg transition-all whitespace-nowrap flex-shrink-0 ${
              activeTab === 'tradeins'
                ? 'bg-red-600 text-white shadow-lg hover:bg-red-700'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            Trade-Ins
          </button>
          <button
            onClick={() => setActiveTab('bnpl')}
            className={`px-3 sm:px-6 md:px-8 py-2 sm:py-3 text-xs sm:text-sm md:text-base font-semibold rounded-lg transition-all whitespace-nowrap flex-shrink-0 ${
              activeTab === 'bnpl'
                ? 'bg-red-600 text-white shadow-lg hover:bg-red-700'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            BNPL
          </button>
          <button
            onClick={() => setActiveTab('transactions')}
            className={`px-3 sm:px-6 md:px-8 py-2 sm:py-3 text-xs sm:text-sm md:text-base font-semibold rounded-lg transition-all whitespace-nowrap flex-shrink-0 ${
              activeTab === 'transactions'
                ? 'bg-red-600 text-white shadow-lg hover:bg-red-700'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            Transactions
          </button>
          <button
            onClick={() => setActiveTab('analytics')}
            className={`px-3 sm:px-6 md:px-8 py-2 sm:py-3 text-xs sm:text-sm md:text-base font-semibold rounded-lg transition-all whitespace-nowrap flex-shrink-0 ${
              activeTab === 'analytics'
                ? 'bg-red-600 text-white shadow-lg hover:bg-red-700'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            Analytics
          </button>
        </div>

        {activeTab === 'partners' && (
          <section className="mb-8 rounded-2xl border border-slate-200/50 bg-white/80 p-6 shadow-lg dark:border-slate-700/50 dark:bg-slate-900/50">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Partner applications</h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Review applications before granting washer dashboard access.</p>
              </div>
              <button type="button" onClick={() => void loadPartnerApplications()} disabled={partnerApplicationsLoading} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
                {partnerApplicationsLoading ? 'Refreshing…' : 'Refresh'}
              </button>
            </div>
            {partnerApplicationsError && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{partnerApplicationsError}</p>}
            {partnerBulkStatusMessage && <p role="status" className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">{partnerBulkStatusMessage}</p>}
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Application status
                <select value={partnerStatusFilter} onChange={(event) => setPartnerStatusFilter(event.target.value)} className="ml-2 rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950">
                  <option value="">All applications</option>
                  <option value="pending">Pending</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                </select>
              </label>
              {selectedPartnerApplications.length > 0 && (
                <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Bulk partner account actions">
                  <span className="mr-1 text-sm text-slate-600 dark:text-slate-400">{selectedPartnerApplications.length} selected</span>
                  <button type="button" onClick={() => void setSelectedPartnerAccountsActive(true)} disabled={partnerBulkStatusLoading} className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">
                    Activate selected
                  </button>
                  <button type="button" onClick={() => void setSelectedPartnerAccountsActive(false)} disabled={partnerBulkStatusLoading} className="rounded-lg bg-amber-600 px-3 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50">
                    Disable selected
                  </button>
                  <button type="button" onClick={() => setSelectedPartnerApplications([])} disabled={partnerBulkStatusLoading} className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
                    Clear selection
                  </button>
                </div>
              )}
            </div>
            {partnerApplicationsLoading && partnerApplications.length === 0 ? (
              <div className="flex justify-center py-10"><Loader2 className="animate-spin text-blue-600" /></div>
            ) : partnerApplications.filter((application) => !partnerStatusFilter || application.status === partnerStatusFilter).length === 0 ? (
              <p className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500 dark:bg-slate-800 dark:text-slate-400">No partner applications have been submitted.</p>
            ) : (
              <div className="space-y-4">
                {partnerApplications.filter((application) => !partnerStatusFilter || application.status === partnerStatusFilter).map((application) => (
                  <article key={application.id} className="rounded-xl border border-slate-200 p-4 dark:border-slate-700 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        {application.status === 'approved' && (
                          <label className="mb-2 inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                            <input
                              type="checkbox"
                              checked={selectedPartnerApplications.includes(application.id)}
                              onChange={(event) => setSelectedPartnerApplications((current) => event.target.checked
                                ? [...new Set([...current, application.id])]
                                : current.filter((id) => id !== application.id))}
                              className="h-4 w-4 accent-blue-600"
                              aria-label={`Select ${application.business_name} partner account`}
                            />
                            Select account
                          </label>
                        )}
                        <h3 className="font-semibold text-slate-900 dark:text-white">{application.business_name}</h3>
                        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{application.first_name} {application.last_name} · @{application.username}</p>
                        <p className="text-sm text-slate-500 dark:text-slate-400">{application.email} · {application.phone}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          application.status === 'approved' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300' :
                          application.status === 'rejected' ? 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300' :
                          'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300'
                        }`}>{application.status}</span>
                        {application.status === 'approved' && (
                          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${application.account_is_active ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}>
                            Account {application.account_is_active ? 'active' : 'disabled'}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="mt-4 grid gap-3 text-sm text-slate-700 dark:text-slate-300 sm:grid-cols-2">
                      <p><span className="font-semibold">Business:</span> {application.business_type}</p>
                      <p><span className="font-semibold">Area:</span> {application.location}</p>
                      <p><span className="font-semibold">Address:</span> {application.pickup_address}</p>
                      <p><span className="font-semibold">Service coverage:</span> {application.service_area}</p>
                      <p><span className="font-semibold">Machines:</span> {application.machine_count}</p>
                      <p><span className="font-semibold">Active orders:</span> {application.active_order_count}</p>
                      <p><span className="font-semibold">Completed orders:</span> {application.completed_order_count}</p>
                      <p><span className="font-semibold">Customer rating:</span> {application.average_rating == null ? 'No ratings yet' : `${Number(application.average_rating).toFixed(1)} / 5 (${application.rating_count})`}</p>
                      <p><span className="font-semibold">Submitted:</span> {new Date(application.created_at).toLocaleDateString()}</p>
                    </div>
                    {application.status === 'pending' && (
                      <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                          Review note (optional)
                          <textarea rows={2} value={partnerReviewNotes[application.id] ?? ''} onChange={(event) => setPartnerReviewNotes((current) => ({ ...current, [application.id]: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                        </label>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button type="button" onClick={() => void reviewPartnerApplication(application.id, 'approve')} disabled={partnerReviewingId !== null} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">
                            {partnerReviewingId === application.id ? 'Saving…' : 'Approve & activate'}
                          </button>
                          <button type="button" onClick={() => void reviewPartnerApplication(application.id, 'reject')} disabled={partnerReviewingId !== null} className="rounded-lg border border-red-300 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40">
                            Reject
                          </button>
                        </div>
                      </div>
                    )}
                    {application.reviewer_notes && <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300"><span className="font-semibold">Review note:</span> {application.reviewer_notes}</p>}
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Summary - Only show for Orders tab */}
        {activeTab === 'orders' && (
        <div className="mb-6 grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-6">
          <StatCard icon={<Users />} label="Total Orders" value={adminStats ? String(adminStats.total_orders) : adminStatsLoading ? '…' : '—'} />
          <StatCard icon={<Loader2 />} label="In Progress" value={adminStats ? String(adminStats.in_progress) : adminStatsLoading ? '…' : '—'} />
          <StatCard icon={<CheckCircle />} label="Completed" value={adminStats ? String(adminStats.completed) : adminStatsLoading ? '…' : '—'} />
          <StatCard icon={<DollarSign />} label="Revenue" value={adminStats ? `KSh ${adminStats.revenue.toLocaleString()}` : adminStatsLoading ? '…' : '—'} />
          <StatCard icon={<Truck />} label="Active Riders" value={adminStats ? String(adminStats.active_riders) : adminStatsLoading ? '…' : '—'} />
          <StatCard icon={<Users />} label="Total Users" value={adminStats ? String(adminStats.total_users) : adminStatsLoading ? '…' : '—'} />
        </div>
        )}
        {activeTab === 'orders' && adminStatsError && (
          <div role="alert" className="mb-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
            <AlertCircle className="h-4 w-4 shrink-0" />
            Admin statistics error: {adminStatsError}
          </div>
        )}
        {activeTab === 'orders' && scheduledOrdersError && (
          <div role="alert" className="mb-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
            <AlertCircle className="h-4 w-4 shrink-0" />
            Scheduled orders error: {scheduledOrdersError}
          </div>
        )}

        {/* Recent Orders - Orders Tab */}
        {activeTab === 'orders' && (
        <div className="mb-8 min-w-0">
          <div className="rounded-2xl bg-white/80 p-3 shadow-lg shadow-slate-200/20 backdrop-blur-sm border border-slate-200/50 dark:border-slate-700/50 dark:bg-slate-900/50 sm:p-6 dark:shadow-slate-900/30">
            <h2 className="text-xl font-semibold mb-4 text-slate-900 dark:text-white">Recent Orders</h2>
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <div className="flex-1 min-w-[200px]">
                <select 
                  value={statusFilter} 
                  onChange={(e) => setStatusFilter(e.target.value)} 
                  className="w-full rounded-lg border border-slate-200 bg-white/50 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/50 px-3 py-2 text-sm transition-shadow duration-200 hover:bg-white dark:hover:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20"
                >
                  <option value="">All statuses</option>
                  {availableStatuses.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>

              <div className="flex-1 min-w-[200px]">
                <select 
                  value={riderFilter} 
                  onChange={(e) => setRiderFilter(e.target.value)} 
                  className="w-full rounded-lg border border-slate-200 bg-white/50 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/50 px-3 py-2 text-sm transition-shadow duration-200 hover:bg-white dark:hover:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20"
                >
                  <option value="">All riders</option>
                  {availableRiders.map(r => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
              
              <div className="flex-1 min-w-[200px]">
                <select 
                  value={locationFilter} 
                  onChange={(e) => setLocationFilter(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white/50 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/50 px-3 py-2 text-sm transition-shadow duration-200 hover:bg-white dark:hover:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20"
                >
                  <option value="">All locations</option>
                  {availableLocations.map(l => <option key={l} value={l}>{l}</option>)}
                </select>
              </div>

              <div className="flex-1 min-w-[200px]">
                <input 
                  value={searchQuery} 
                  onChange={(e) => setSearchQuery(e.target.value)} 
                  placeholder="Search code or rider" 
                  className="w-full rounded-lg border border-slate-200 bg-white/50 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/50 px-3 py-2 text-sm transition-shadow duration-200 hover:bg-white dark:hover:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20" 
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <select 
                  value={dateFilter} 
                  onChange={(e) => setDateFilter(e.target.value as any)} 
                  className="rounded-lg border border-slate-200 bg-white/50 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/50 px-3 py-2 text-sm transition-shadow duration-200 hover:bg-white dark:hover:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20"
                >
                  <option value="week">Last 7 days</option>
                  <option value="today">Today</option>
                  <option value="month">Last 30 days</option>
                  <option value="custom">Custom range</option>
                </select>

                {dateFilter === 'custom' && (
                  <>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white/50 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/50 px-3 py-2 text-sm transition-shadow duration-200 hover:bg-white dark:hover:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20"
                    />
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white/50 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/50 px-3 py-2 text-sm transition-shadow duration-200 hover:bg-white dark:hover:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20"
                    />
                  </>
                )}
              </div>

              <button 
                onClick={() => { 
                  setStatusFilter(''); 
                  setRiderFilter(''); 
                  setLocationFilter('');
                  setSearchQuery(''); 
                  setDateFilter('week');
                  setStartDate('');
                  setEndDate('');
                }} 
                className="text-sm px-3 py-2 text-slate-500 hover:text-slate-900 dark:hover:text-slate-300 transition-colors duration-200 flex items-center gap-2 rounded-full"
              >
                <FiRefreshCw className="animate-spin-once" size={16} />
                Reset all filters
              </button>
            </div>

            {/* Show skeleton loader while orders are loading and no orders are displayed yet */}
            {(ordersLoading || ordersPageLoading || scheduledOrdersLoading)
              && allOrders.length === 0
              && scheduledOrders.length === 0 && (
              <div className="space-y-3">
                <div className="h-12 bg-slate-200 dark:bg-slate-700 rounded-lg animate-pulse"></div>
                {[...Array(5)].map((_, i) => (
                  <div key={i} className="h-16 bg-slate-200 dark:bg-slate-700 rounded-lg animate-pulse"></div>
                ))}
              </div>
            )}

            {/* Show table when orders are loaded or loading is done */}
            {!(ordersLoading || ordersPageLoading || scheduledOrdersLoading)
              || allOrders.length > 0
              || scheduledOrders.length > 0 ? (
            <div ref={tableScrollRef} className="overflow-x-auto overflow-y-auto max-h-[600px] scrollbar-thin scrollbar-thumb-gray-400 scrollbar-track-gray-100 dark:scrollbar-thumb-gray-600 dark:scrollbar-track-gray-800">
              <table className="min-w-full text-sm divide-y divide-slate-200/50 dark:divide-slate-800/50">
                <thead className="sticky top-0 text-slate-600 dark:text-slate-400 bg-white/50 dark:bg-slate-900/50 z-10">
                  <tr>
                    <th className="text-left py-3 px-4 font-medium">Code</th>
                    <th className="text-left py-3 px-4 font-medium">Status</th>
                    <th className="text-left py-3 px-4 font-medium">Payment</th>
                    <th className="text-left py-3 px-4 font-medium">User Name</th>
                    <th className="text-left py-3 px-4 font-medium">Phone</th>
                    <th className="text-left py-3 px-4 font-medium">Location</th>
                    <th className="text-left py-3 px-4 font-medium">Laundry</th>
                    <th className="text-left py-3 px-4 font-medium">Rider</th>
                    <th className="text-left py-3 px-4 font-medium">Washer</th>
                    <th className="text-right py-3 px-4 font-medium">Price (KSh)</th>
                    <th className="text-right py-3 px-4 font-medium">Date</th>
                    <th className="text-left py-3 px-4 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/50 dark:divide-slate-800/50">
                  {filteredOrders.slice(0, 100).map((o) => (
                    <tr key={o.code ?? o.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/50 transition-colors duration-150">
                      <td className="py-3 px-4 font-mono text-indigo-600 dark:text-indigo-400">
                        {scheduledOrderCodes.has(o.code) ? (
                          <Link href={`/schedule/order/${encodeURIComponent(o.code ?? '')}`} className="hover:underline">
                            {o.code}
                          </Link>
                        ) : (
                          <Link href={`/admin/order/${o.code}`} className="hover:underline">
                            {o.code}
                          </Link>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex px-2 py-1 rounded-full text-xs font-medium ${getStatusColorClass(o.status)}`}>
                          {o.status}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex px-2 py-1 rounded-full text-xs font-medium ${
                          o.raw?.is_paid 
                            ? 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400' 
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400'
                        }`}>
                          {o.raw?.is_paid ? '✓ Paid' : 'Pending'}
                        </span>
                      </td>
                      <td className="py-3 px-4">{o.raw?.user?.first_name && o.raw?.user?.last_name ? `${o.raw.user.first_name} ${o.raw.user.last_name}` : o.raw?.user?.username || "—"}</td>
                      <td className="py-3 px-4">{o.raw?.user?.phone || "—"}</td>
                      <td className="py-3 px-4">{o.raw?.user?.location || "—"}</td>
                      <td className="py-3 px-4">
                        {scheduledOrderCodes.has(o.code)
                          ? <span>{o.raw?.title || 'Scheduled job'}</span>
                          : <LaundryAssignmentButton order={o} onAssign={handleLaundryAssignment} />}
                      </td>
                      <td className="py-3 px-4">
                        {scheduledOrderCodes.has(o.code) ? (
                          <span className="text-slate-500">—</span>
                        ) : o.rider ? (
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-slate-900 dark:text-slate-100">{getRiderName(o.rider)}</span>
                            <span className="text-green-600 dark:text-green-400">✓</span>
                          </div>
                        ) : (o.status === 'requested' || o.status === 'pending_assignment') ? (
                          <InlineAssignRiderButton order={o} users={users} onAssign={(orderId, riderId) => handleRiderAssignment(orderId, riderId, o.status)} />
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {scheduledOrderCodes.has(o.code) ? (
                          <span className="text-slate-500">—</span>
                        ) : o.raw?.washer ? (
                          <span className="font-medium text-slate-900 dark:text-slate-100">
                            {`${o.raw.washer.first_name || ''} ${o.raw.washer.last_name || ''}`.trim() || o.raw.washer.username}
                          </span>
                        ) : o.status === 'in_progress' ? (
                          <InlineAssignWasherButton
                            order={o}
                            users={users}
                            onAssign={handleWasherAssignment}
                          />
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-medium">
                        {isNaN(Number(o.price)) || o.price === null || o.price === undefined 
                          ? '—' 
                          : Number(o.price).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right text-slate-500">{o.created_at?.split?.("T")?.[0] ?? "—"}</td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          {scheduledOrderCodes.has(o.code) ? (
                            <Link
                              href={`/schedule/order/${encodeURIComponent(o.code ?? '')}`}
                              className="inline-flex items-center rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                              View schedule
                            </Link>
                          ) : (
                            <>
                              <button
                                onClick={() => {
                                  setSelectedOrderForDetails(o);
                                  setStaffDetailsModalOpen(true);
                                }}
                                className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                                title="View staff input details"
                              >
                                <Eye className="w-5 h-5" />
                              </button>
                              <Link
                                href="/staff/admin"
                                className="inline-flex items-center rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-red-700"
                                title="Open the staff order tools"
                              >
                                View as staff
                              </Link>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredOrders.length === 0 && (
                    <tr>
                      <td colSpan={11} className="py-8 text-center text-slate-500">
                        <div className="flex flex-col items-center gap-2">
                          <FiInbox size={24} />
                          <span>No orders found</span>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              
              {/* Loading More Spinner */}
              {isLoadingMore && (
                <div className="flex justify-center items-center py-6">
                  <div className="flex items-center gap-3">
                    <Loader2 className="animate-spin text-red-600 w-5 h-5" />
                    <span className="text-sm text-slate-600 dark:text-slate-400">Loading more orders...</span>
                  </div>
                </div>
              )}
            </div>
            ) : null}

            {/* Simple Pagination Controls */}
            {totalPages > 1 && (
              <div className="mt-6 flex items-center justify-center gap-3">
                <button
                  onClick={() => setOrdersPage(Math.max(1, ordersPage - 1))}
                  disabled={ordersPage === 1 || ordersPageLoading}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-medium"
                >
                  ← Previous
                </button>
                <div className="text-sm font-medium text-slate-600 dark:text-slate-300">
                  Page <span className="font-bold">{ordersPage}</span> of <span className="font-bold">{totalPages}</span>
                </div>
                <button
                  onClick={() => setOrdersPage(Math.min(totalPages, ordersPage + 1))}
                  disabled={ordersPage === totalPages || ordersPageLoading}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-medium"
                >
                  Next →
                </button>
              </div>
            )}
          </div>
        </div>
        )}

        {/* Recent Transactions - Transactions Tab */}
        {activeTab === 'transactions' && (
        <div className="mb-8">
          <div className="rounded-2xl bg-white/80 dark:bg-slate-900/50 backdrop-blur-sm p-6 shadow-lg shadow-slate-200/20 dark:shadow-slate-900/30 border border-slate-200/50 dark:border-slate-700/50">
            <h2 className="text-xl font-semibold mb-4 text-slate-900 dark:text-white">Recent Transactions</h2>

            {transactionsError && (
              <div className="mb-4 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-red-600 dark:text-red-400 flex items-center gap-2">
                <AlertCircle className="w-4 h-4" />
                {transactionsError}
              </div>
            )}

            {/* Filters */}
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <div className="flex-1 min-w-[200px]">
                <select
                  value={transactionStatusFilter}
                  onChange={(e) => setTransactionStatusFilter(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white/50 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/50 px-3 py-2 text-sm transition-shadow duration-200 hover:bg-white dark:hover:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20"
                >
                  <option value="">All statuses</option>
                  <option value="success">Success</option>
                  <option value="pending">Pending</option>
                  <option value="failed">Failed</option>
                  <option value="initiated">Initiated</option>
                </select>
              </div>

              <div className="flex-1 min-w-[200px]">
                <select
                  value={transactionProviderFilter}
                  onChange={(e) => setTransactionProviderFilter(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white/50 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/50 px-3 py-2 text-sm transition-shadow duration-200 hover:bg-white dark:hover:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20"
                >
                  <option value="">All providers</option>
                  <option value="mpesa">M-Pesa</option>
                </select>
              </div>

              <button
                onClick={() => {
                  setTransactionStatusFilter('');
                  setTransactionProviderFilter('');
                  dispatch(fetchTransactions());
                }}
                className="px-4 py-2 bg-slate-300 dark:bg-slate-700 rounded-lg hover:bg-slate-400 dark:hover:bg-slate-600 transition-all font-medium text-sm"
              >
                Reset
              </button>
            </div>

            {transactionsLoading && !transactionsRefreshing ? (
              <div className="flex justify-center items-center py-10">
                <Loader2 className="animate-spin text-red-600 w-6 h-6" />
              </div>
            ) : (
              <div className="overflow-x-auto overflow-y-auto max-h-[600px] scrollbar-thin scrollbar-thumb-gray-400 scrollbar-track-gray-100 dark:scrollbar-thumb-gray-600 dark:scrollbar-track-gray-800 relative">
                {transactionsRefreshing && (
                  <div className="absolute inset-0 z-10 pointer-events-none flex items-start justify-center pt-2">
                    <div className="bg-blue-500 text-white px-2 py-1 rounded text-xs flex items-center gap-1 opacity-75">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      Refreshing...
                    </div>
                  </div>
                )}
                <table className="min-w-full text-sm divide-y divide-slate-200/50 dark:divide-slate-800/50">
                  <thead className="text-slate-600 dark:text-slate-400 sticky top-0 bg-white/50 dark:bg-slate-900/50">
                    <tr>
                      <th className="text-left py-3 px-4 font-medium">ID</th>
                      <th className="text-left py-3 px-4 font-medium">User</th>
                      <th className="text-left py-3 px-4 font-medium">Phone</th>
                      <th className="text-right py-3 px-4 font-medium">Amount</th>
                      <th className="text-center py-3 px-4 font-medium">Provider</th>
                      <th className="text-center py-3 px-4 font-medium">Status</th>
                      <th className="text-left py-3 px-4 font-medium">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/50 dark:divide-slate-800/50">
                    {transactions
                      .filter(t => {
                        if (transactionStatusFilter && t.status !== transactionStatusFilter) return false;
                        if (transactionProviderFilter && t.provider !== transactionProviderFilter) return false;
                        return true;
                      })
                      .slice(0, 100)
                      .map((t) => (
                        <tr key={t.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/50 transition-colors duration-150">
                          <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-400">{t.id}</td>
                          <td className="py-3 px-4 font-medium text-indigo-600 dark:text-indigo-400">{t.user_name || '—'}</td>
                          <td className="py-3 px-4 text-slate-600 dark:text-slate-400">{t.user_phone}</td>
                          <td className="py-3 px-4 text-right font-semibold text-slate-900 dark:text-white">
                            {t.currency} {Number(t.amount).toLocaleString()}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className="inline-flex px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400 uppercase">
                              {t.provider}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className={`inline-flex px-2 py-1 rounded-full text-xs font-medium ${getStatusColorClass(t.status, TRANSACTION_STATUS_COLORS)}`}>
                              {t.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            {t.created_at ? new Date(t.created_at).toLocaleString() : '—'}
                          </td>
                        </tr>
                      ))}
                    {transactions.filter(t => {
                      if (transactionStatusFilter && t.status !== transactionStatusFilter) return false;
                      if (transactionProviderFilter && t.provider !== transactionProviderFilter) return false;
                      return true;
                    }).length === 0 && (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-500">
                          <div className="flex flex-col items-center gap-2">
                            <DollarSign className="w-6 h-6" />
                            <span>No transactions found</span>
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
        )}

        {/* Charts and Statistics - Analytics Tab */}
        {activeTab === 'analytics' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-8 mb-8">
          {/* Orders per Day Chart */}
          <ChartCard title="Orders per Day">
            <BarChart data={dailyStats}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" />
              <YAxis />
              <Tooltip />
              <Bar dataKey="orders" fill="#10b981" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ChartCard>

          {/* Rider Order Statistics */}
          <div className="rounded-2xl bg-white/80 dark:bg-white/5 p-6 shadow">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold">Rider Statistics</h2>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400">
                  <tr>
                    <th className="text-left py-3 px-4">Rider</th>
                    <th className="text-left py-3 px-4">Location</th>
                    <th className="text-center py-3 px-4">Total Orders</th>
                    <th className="text-center py-3 px-4">Completed</th>
                    <th className="text-center py-3 px-4">In Progress</th>
                    <th className="text-center py-3 px-4">Success Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {availableRiders.map((rider) => {
                    const riderOrders = orders.filter(o => String(o.rider) === rider);
                    const completed = riderOrders.filter(o => String(o.status).toLowerCase() === 'delivered').length;
                    const inProgress = riderOrders.filter(o => !['delivered', 'cancelled'].includes(String(o.status).toLowerCase())).length;
                    const total = riderOrders.length;
                    const successRate = total > 0 ? ((completed / total) * 100).toFixed(1) : '0';
                    
                    return (
                      <tr key={rider} className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50/50 dark:hover:bg-slate-800/50">
                        <td className="py-3 px-4 font-medium">{rider}</td>
                        <td className="py-3 px-4">{riderOrders[0]?.raw?.rider?.service_location?.name || "—"}</td>
                        <td className="py-3 px-4 text-center">{total}</td>
                        <td className="py-3 px-4 text-center text-green-600">{completed}</td>
                        <td className="py-3 px-4 text-center text-blue-600">{inProgress}</td>
                        <td className="py-3 px-4 text-center font-medium">{successRate}%</td>
                      </tr>
                    );
                  })}
                  {availableRiders.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-500">No riders found.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="mt-8 border-t border-slate-200 pt-6 dark:border-slate-700">
              <h3 className="mb-1 text-lg font-semibold">Rider wallets</h3>
              <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">Credits immediately increase the rider’s available balance and are permanently attributed to the admin account and reason.</p>
              {riderWalletActionError && <p role="alert" className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-900/20 dark:text-red-300">{riderWalletActionError}</p>}
              {riderWalletActionMessage && <p role="status" className="mb-3 rounded-lg bg-green-50 p-3 text-sm text-green-700 dark:bg-green-900/20 dark:text-green-300">{riderWalletActionMessage}</p>}
              {riderWalletsLoading ? <div className="py-6 text-center text-sm text-slate-500">Loading rider wallets…</div> : (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead className="border-b border-slate-200 text-left text-xs uppercase text-slate-500 dark:border-slate-700"><tr><th className="py-3 pr-4">Rider</th><th className="py-3 pr-4">M-Pesa phone</th><th className="py-3 pr-4">Balance</th><th className="py-3 pr-4">Credit amount</th><th className="py-3 pr-4">Reason (required)</th><th className="py-3">Action</th></tr></thead>
                    <tbody>
                      {riderWallets.map((rider) => (
                        <tr key={rider.rider_id} className="border-b border-slate-100 dark:border-slate-800">
                          <td className="py-3 pr-4 font-medium">{rider.name}<div className="text-xs text-slate-500">@{rider.username}</div></td>
                          <td className="py-3 pr-4">{rider.phone || '—'}</td>
                          <td className="py-3 pr-4 font-semibold">KSh {Number(rider.balance).toLocaleString('en-KE')}</td>
                          <td className="py-3 pr-4"><input aria-label={`Credit amount for ${rider.username}`} type="number" min="0.01" step="0.01" value={riderCreditAmounts[rider.rider_id] || ''} onChange={(event) => setRiderCreditAmounts((current) => ({ ...current, [rider.rider_id]: event.target.value }))} className="w-32 rounded-lg border border-slate-300 bg-white px-2 py-2 dark:border-slate-600 dark:bg-slate-800" placeholder="Amount" /></td>
                          <td className="py-3 pr-4"><input aria-label={`Credit reason for ${rider.username}`} type="text" value={riderCreditReasons[rider.rider_id] || ''} onChange={(event) => setRiderCreditReasons((current) => ({ ...current, [rider.rider_id]: event.target.value }))} className="min-w-48 rounded-lg border border-slate-300 bg-white px-2 py-2 dark:border-slate-600 dark:bg-slate-800" placeholder="e.g. weekly earnings" /></td>
                          <td className="py-3"><button type="button" onClick={() => void creditRiderWallet(rider.rider_id)} disabled={!riderCreditAmounts[rider.rider_id] || !riderCreditReasons[rider.rider_id]?.trim()} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50">Add funds</button></td>
                        </tr>
                      ))}
                      {riderWallets.length === 0 && <tr><td colSpan={6} className="py-6 text-center text-slate-500">No riders found.</td></tr>}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            <div className="mt-8 border-t border-slate-200 pt-6 dark:border-slate-700">
              <h3 className="mb-1 text-lg font-semibold">Washer wallets</h3>
              <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">Credit a washer’s withdrawable balance. Each credit is recorded with the administrator and reason.</p>
              {washerWalletActionError && <p role="alert" className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-900/20 dark:text-red-300">{washerWalletActionError}</p>}
              {washerWalletActionMessage && <p role="status" className="mb-3 rounded-lg bg-green-50 p-3 text-sm text-green-700 dark:bg-green-900/20 dark:text-green-300">{washerWalletActionMessage}</p>}
              {washerWalletsLoading ? <div className="py-6 text-center text-sm text-slate-500">Loading washer wallets…</div> : (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead className="border-b border-slate-200 text-left text-xs uppercase text-slate-500 dark:border-slate-700"><tr><th className="py-3 pr-4">Washer</th><th className="py-3 pr-4">Phone</th><th className="py-3 pr-4">Balance</th><th className="py-3 pr-4">Credit amount</th><th className="py-3 pr-4">Reason (required)</th><th className="py-3">Action</th></tr></thead>
                    <tbody>
                      {washerWallets.map((washer) => (
                        <tr key={washer.washer_id} className="border-b border-slate-100 dark:border-slate-800">
                          <td className="py-3 pr-4 font-medium">{washer.name}<div className="text-xs text-slate-500">@{washer.username}</div></td>
                          <td className="py-3 pr-4">{washer.phone || '—'}</td>
                          <td className="py-3 pr-4 font-semibold">KSh {Number(washer.balance).toLocaleString('en-KE')}</td>
                          <td className="py-3 pr-4"><input aria-label={`Credit amount for ${washer.username}`} type="number" min="0.01" step="0.01" value={washerCreditAmounts[washer.washer_id] || ''} onChange={(event) => setWasherCreditAmounts((current) => ({ ...current, [washer.washer_id]: event.target.value }))} className="w-32 rounded-lg border border-slate-300 bg-white px-2 py-2 dark:border-slate-600 dark:bg-slate-800" placeholder="Amount" /></td>
                          <td className="py-3 pr-4"><input aria-label={`Credit reason for ${washer.username}`} type="text" value={washerCreditReasons[washer.washer_id] || ''} onChange={(event) => setWasherCreditReasons((current) => ({ ...current, [washer.washer_id]: event.target.value }))} className="min-w-48 rounded-lg border border-slate-300 bg-white px-2 py-2 dark:border-slate-600 dark:bg-slate-800" placeholder="e.g. weekly earnings" /></td>
                          <td className="py-3"><button type="button" onClick={() => void creditWasherWallet(washer.washer_id)} disabled={!washerCreditAmounts[washer.washer_id] || !washerCreditReasons[washer.washer_id]?.trim()} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50">Add funds</button></td>
                        </tr>
                      ))}
                      {washerWallets.length === 0 && <tr><td colSpan={6} className="py-6 text-center text-slate-500">No washers found.</td></tr>}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
        )}

        {/* Loan Applications - Loans Tab */}
        {activeTab === 'loans' && (
        <div className="mb-8">
          <div className="rounded-2xl bg-white/80 dark:bg-slate-900/50 backdrop-blur-sm p-6 shadow-lg shadow-slate-200/20 dark:shadow-slate-900/30 border border-slate-200/50 dark:border-slate-700/50">
            <h2 className="text-xl font-semibold mb-4 text-slate-900 dark:text-white">Loan Applications</h2>
            
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <div className="flex-1 min-w-[200px]">
                <select 
                  value={loanStatusFilter} 
                  onChange={(e) => setLoanStatusFilter(e.target.value)} 
                  className="w-full rounded-lg border border-slate-200 bg-white/50 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/50 px-3 py-2 text-sm transition-shadow duration-200 hover:bg-white dark:hover:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20"
                >
                  <option value="">All statuses</option>
                  <option value="pending">Pending</option>
                  <option value="approved">Approved</option>
                  <option value="active">Active</option>
                  <option value="repaid">Repaid</option>
                  <option value="rejected">Rejected</option>
                  <option value="defaulted">Defaulted</option>
                </select>
              </div>

              <button 
                onClick={() => { 
                  setLoanStatusFilter('');
                  fetchLoans();
                }} 
                className="px-4 py-2 bg-slate-300 dark:bg-slate-700 rounded-full hover:bg-slate-400 dark:hover:bg-slate-600 transition-all font-medium text-sm"
              >
                Clear Filters
              </button>
            </div>

            {loansLoading ? (
              <div className="flex justify-center items-center py-10">
                <Loader2 className="animate-spin text-red-600 w-6 h-6" />
              </div>
            ) : loansError ? (
              <div className="p-4 text-red-600 dark:text-red-400 bg-red-100 dark:bg-red-900/30 rounded-lg flex items-center gap-2">
                <AlertCircle className="w-4 h-4" /> {loansError}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400">
                    <tr>
                      <th className="text-left py-3 px-4">ID</th>
                      <th className="text-left py-3 px-4">User</th>
                      <th className="text-left py-3 px-4">Type</th>
                      <th className="text-right py-3 px-4">Amount</th>
                      <th className="text-right py-3 px-4">Repayment</th>
                      <th className="text-center py-3 px-4">Duration</th>
                      <th className="text-left py-3 px-4">Status</th>
                      <th className="text-left py-3 px-4">Purpose</th>
                      <th className="text-left py-3 px-4">Guarantors</th>
                      <th className="text-left py-3 px-4">Created</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loans.filter(l => !loanStatusFilter || String(l.status).toLowerCase() === loanStatusFilter.toLowerCase()).map((loan) => (
                      <tr key={loan.id} className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50/50 dark:hover:bg-slate-800/50">
                        <td className="py-3 px-4">
                          <button
                            onClick={() => setSelectedLoan(loan)}
                            className="font-mono text-xs text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 hover:underline cursor-pointer transition-all"
                          >
                            {String(loan.id).substring(0, 12)}...
                          </button>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-col gap-1">
                            <p className="font-medium text-slate-900 dark:text-white text-xs">{loan.user_name || "Unknown"}</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">{loan.user_email || "—"}</p>
                            {loan.user_phone && (
                              <p className="text-xs text-slate-500 dark:text-slate-400">{loan.user_phone}</p>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span className="inline-block px-2 py-1 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 rounded text-xs font-medium">
                            {loan.loan_type === 'order_collateral' ? 'Order' : 'Asset'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-semibold text-slate-900 dark:text-white">
                          KSh {Number(loan.loan_amount ?? 0).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-right text-slate-600 dark:text-slate-400">
                          KSh {Number(loan.total_repayment ?? 0).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-center">{loan.duration_days}d</td>
                        <td className="py-3 px-4">
                          <span className={`inline-block px-2 py-1 rounded text-xs font-medium ${
                            loan.status === 'pending' ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400' :
                            loan.status === 'approved' ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400' :
                            loan.status === 'active' ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400' :
                            loan.status === 'repaid' ? 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400' :
                            loan.status === 'rejected' ? 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400' :
                            loan.status === 'defaulted' ? 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400' :
                            'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-400'
                          }`}>
                            {String(loan.status).charAt(0).toUpperCase() + String(loan.status).slice(1)}
                          </span>
                        </td>
                        <td className="py-3 px-4 max-w-xs truncate text-slate-600 dark:text-slate-400">{loan.purpose}</td>
                        <td className="py-3 px-4 text-center">{loan.guarantors?.length ?? 0}</td>
                        <td className="py-3 px-4 text-sm text-slate-500">
                          {loan.created_at ? new Date(loan.created_at).toLocaleDateString() : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
        )}

        {/* Loan Details Modal */}
        {selectedLoan && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
            <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
              {/* Modal Header */}
              <div className="flex items-center justify-between p-6 border-b border-slate-200 dark:border-slate-700 sticky top-0 bg-white dark:bg-slate-900">
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">Loan Application Details</h2>
                <button
                  onClick={() => setSelectedLoan(null)}
                  className="text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 transition-all"
                >
                  ✕
                </button>
              </div>

              {/* Modal Content */}
              <div className="p-6 space-y-6">
                {/* Applicant Information */}
                <div className="p-4 bg-gradient-to-r from-blue-50 to-purple-50 dark:from-blue-900/20 dark:to-purple-900/20 rounded-lg border border-blue-200 dark:border-blue-800">
                  <p className="text-xs text-slate-600 dark:text-slate-400 font-medium mb-3">Applicant Information</p>
                  <div className="space-y-2">
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-500">Name</p>
                      <p className="font-semibold text-slate-900 dark:text-white">{selectedLoan.user_name || "Unknown User"}</p>
                    </div>
                    {selectedLoan.user_email && (
                      <div>
                        <p className="text-xs text-slate-500 dark:text-slate-500">Email</p>
                        <p className="text-sm text-blue-600 dark:text-blue-400 break-all">{selectedLoan.user_email}</p>
                      </div>
                    )}
                    {selectedLoan.user_phone && (
                      <div>
                        <p className="text-xs text-slate-500 dark:text-slate-500">Phone</p>
                        <p className="text-sm text-slate-900 dark:text-white">{selectedLoan.user_phone}</p>
                      </div>
                    )}
                    {selectedLoan.user_id && (
                      <div>
                        <p className="text-xs text-slate-500 dark:text-slate-500">User ID</p>
                        <p className="text-xs font-mono text-slate-600 dark:text-slate-400">{selectedLoan.user_id}</p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Loan ID and Status */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 font-medium mb-1">Loan ID</p>
                    <p className="font-mono text-sm text-slate-900 dark:text-white break-all">{selectedLoan.id}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 font-medium mb-1">Status</p>
                    <span className={`inline-block px-3 py-1 rounded-full text-xs font-bold ${
                      selectedLoan.status === 'pending' ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400' :
                      selectedLoan.status === 'approved' ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400' :
                      selectedLoan.status === 'active' ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400' :
                      selectedLoan.status === 'repaid' ? 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400' :
                      selectedLoan.status === 'rejected' ? 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400' :
                      selectedLoan.status === 'defaulted' ? 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400' :
                      'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-400'
                    }`}>
                      {String(selectedLoan.status).charAt(0).toUpperCase() + String(selectedLoan.status).slice(1)}
                    </span>
                  </div>
                </div>

                {/* Loan Type and Amount */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-lg">
                    <p className="text-xs text-slate-600 dark:text-slate-400 font-medium mb-2">Loan Type</p>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {selectedLoan.loan_type === 'order_collateral' ? 'Order Collateral' : 'Asset Collateral'}
                    </p>
                  </div>
                  <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-lg">
                    <p className="text-xs text-slate-600 dark:text-slate-400 font-medium mb-2">Loan Amount</p>
                    <p className="text-lg font-bold text-red-600 dark:text-red-400">
                      KSh {Number(selectedLoan.loan_amount ?? 0).toLocaleString()}
                    </p>
                  </div>
                </div>

                {/* Repayment Details */}
                <div className="grid grid-cols-3 gap-4">
                  <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-lg">
                    <p className="text-xs text-slate-600 dark:text-slate-400 font-medium mb-2">Total Repayment</p>
                    <p className="text-sm font-bold text-orange-600 dark:text-orange-400">
                      KSh {Number(selectedLoan.total_repayment ?? 0).toLocaleString()}
                    </p>
                  </div>
                  <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-lg">
                    <p className="text-xs text-slate-600 dark:text-slate-400 font-medium mb-2">Duration</p>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {selectedLoan.duration_days} days
                    </p>
                  </div>
                  <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-lg">
                    <p className="text-xs text-slate-600 dark:text-slate-400 font-medium mb-2">Interest</p>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      KSh {(Number(selectedLoan.total_repayment ?? 0) - Number(selectedLoan.loan_amount ?? 0)).toLocaleString()}
                    </p>
                  </div>
                </div>

                {/* Purpose */}
                <div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 font-medium mb-2">Purpose</p>
                  <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-lg">
                    <p className="text-sm text-slate-900 dark:text-white leading-relaxed">{selectedLoan.purpose}</p>
                  </div>
                </div>

                {/* Collateral Information */}
                {selectedLoan.loan_type === 'order_collateral' && selectedLoan.order_code && (
                  <div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 font-medium mb-2">Order Collateral</p>
                    <div className="p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800">
                      <p className="font-mono font-semibold text-blue-900 dark:text-blue-200">{selectedLoan.order_code}</p>
                    </div>
                  </div>
                )}

                {/* Guarantors */}
                {selectedLoan.guarantors && selectedLoan.guarantors.length > 0 && (
                  <div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 font-medium mb-3">
                      Guarantor{selectedLoan.guarantors.length !== 1 ? 's' : ''} ({selectedLoan.guarantors.length})
                    </p>
                    <div className="space-y-2">
                      {selectedLoan.guarantors.map((guarantor, idx) => (
                        <div key={idx} className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-lg border-l-2 border-red-500">
                          <p className="font-semibold text-sm text-slate-900 dark:text-white">{guarantor.name}</p>
                          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                            📧 {guarantor.email}
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-400">
                            📞 {guarantor.phone_number}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Dates */}
                <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-200 dark:border-slate-700">
                  <div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 font-medium mb-1">Created</p>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {selectedLoan.created_at ? new Date(selectedLoan.created_at).toLocaleString() : '—'}
                    </p>
                  </div>
                  {selectedLoan.approved_at && (
                    <div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 font-medium mb-1">Approved</p>
                      <p className="text-sm font-semibold text-green-600 dark:text-green-400">
                        {new Date(selectedLoan.approved_at).toLocaleString()}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Modal Footer */}
              <div className="p-6 border-t border-slate-200 dark:border-slate-700 flex justify-end gap-3 sticky bottom-0 bg-white dark:bg-slate-900">
                <button
                  onClick={() => setSelectedLoan(null)}
                  className="px-6 py-2 bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-slate-100 rounded-full hover:bg-slate-300 dark:hover:bg-slate-600 transition-all font-medium"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Riders Section - Riders Tab */}
        {activeTab === 'riders' && (
        <div className="mb-8">
          <div className="rounded-2xl bg-white/80 dark:bg-white/5 p-6 shadow">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold">Rider Statistics</h2>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400">
                  <tr>
                    <th className="text-left py-3 px-4">Rider</th>
                    <th className="text-left py-3 px-4">Location</th>
                    <th className="text-center py-3 px-4">Total Orders</th>
                    <th className="text-center py-3 px-4">Completed</th>
                    <th className="text-center py-3 px-4">In Progress</th>
                    <th className="text-center py-3 px-4">Success Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {availableRiders.map((rider) => {
                    const riderOrders = orders.filter(o => String(o.rider) === rider);
                    const completed = riderOrders.filter(o => String(o.status).toLowerCase() === 'delivered').length;
                    const inProgress = riderOrders.filter(o => !['delivered', 'cancelled'].includes(String(o.status).toLowerCase())).length;
                    const total = riderOrders.length;
                    const successRate = total > 0 ? ((completed / total) * 100).toFixed(1) : '0';
                    
                    // Safely get location name from nested service_location
                    const getLocationName = () => {
                      const svcLoc = riderOrders[0]?.raw?.rider?.service_location;
                      if (!svcLoc) return '—';
                      if (typeof svcLoc === 'string') return svcLoc;
                      if (typeof svcLoc === 'object' && svcLoc?.name) return String(svcLoc.name);
                      return '—';
                    };
                    
                    return (
                      <tr key={rider} className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50/50 dark:hover:bg-slate-800/50">
                        <td className="py-3 px-4 font-medium">{rider}</td>
                        <td className="py-3 px-4">{getLocationName()}</td>
                        <td className="py-3 px-4 text-center">{total}</td>
                        <td className="py-3 px-4 text-center text-green-600">{completed}</td>
                        <td className="py-3 px-4 text-center text-blue-600">{inProgress}</td>
                        <td className="py-3 px-4 text-center font-medium">{successRate}%</td>
                      </tr>
                    );
                  })}
                  {availableRiders.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">No riders found.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        )}

        {/* Users Section - Users Tab */}
        {activeTab === 'users' && (
        <div className="mb-8">
          <div className="rounded-2xl bg-white/80 dark:bg-slate-900/50 backdrop-blur-sm p-6 shadow-lg shadow-slate-200/20 dark:shadow-slate-900/30 border border-slate-200/50 dark:border-slate-700/50">
            <h2 className="text-xl font-semibold mb-4 text-slate-900 dark:text-white">Registered Users</h2>
            
            {usersError && (
              <div className="mb-4 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-red-600 dark:text-red-400 flex items-center gap-2">
                <AlertCircle className="w-4 h-4" />
                {usersError}
              </div>
            )}

            {/* User Filters */}
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <div className="flex-1 min-w-[200px]">
                <input 
                  value={userSearchQuery} 
                  onChange={(e) => setUserSearchQuery(e.target.value)} 
                  placeholder="Search by username, email, or name" 
                  className="w-full rounded-lg border border-slate-200 bg-white/50 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/50 px-3 py-2 text-sm transition-shadow duration-200 hover:bg-white dark:hover:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20" 
                />
              </div>

              <div className="flex-1 min-w-[200px]">
                <select 
                  value={userRoleFilter} 
                  onChange={(e) => setUserRoleFilter(e.target.value)} 
                  className="w-full rounded-lg border border-slate-200 bg-white/50 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/50 px-3 py-2 text-sm transition-shadow duration-200 hover:bg-white dark:hover:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20"
                >
                  <option value="">All roles</option>
                  <option value="admin">Admin</option>
                  <option value="staff">Staff</option>
                  <option value="user">User</option>
                </select>
              </div>

              <div className="flex-1 min-w-[200px]">
                <select 
                  value={userJoinDateFilter} 
                  onChange={(e) => setUserJoinDateFilter(e.target.value)} 
                  className="w-full rounded-lg border border-slate-200 bg-white/50 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/50 px-3 py-2 text-sm transition-shadow duration-200 hover:bg-white dark:hover:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20"
                >
                  <option value="">All join dates</option>
                  <option value="today">Joined Today</option>
                  <option value="week">Joined This Week</option>
                  <option value="month">Joined This Month</option>
                </select>
              </div>

              <button 
                onClick={() => { 
                  setUserSearchQuery('');
                  setUserRoleFilter('');
                  setUserJoinDateFilter('');
                }} 
                className="text-sm px-3 py-2 text-slate-500 hover:text-slate-900 dark:hover:text-slate-300 transition-colors duration-200 flex items-center gap-2 rounded-full"
              >
                <FiRefreshCw className="animate-spin-once" size={16} />
                Reset
              </button>
            </div>

            <div className="overflow-x-auto overflow-y-auto max-h-[500px] scrollbar-thin scrollbar-thumb-gray-400 scrollbar-track-gray-100 dark:scrollbar-thumb-gray-600 dark:scrollbar-track-gray-800">
              <table className="min-w-full text-sm divide-y divide-slate-200/50 dark:divide-slate-800/50">
                <thead className="text-slate-600 dark:text-slate-400">
                  <tr>
                    <th className="text-left py-3 px-4 font-medium">Username</th>
                    <th className="text-left py-3 px-4 font-medium">Phone</th>
                    <th className="text-left py-3 px-4 font-medium">Name</th>
                    <th className="text-center py-3 px-4 font-medium">Role</th>
                    <th className="text-center py-3 px-4 font-medium">Status</th>
                    <th className="text-right py-3 px-4 font-medium">Joined</th>
                    <th className="text-center py-3 px-4 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/50 dark:divide-slate-800/50">
                  {filteredUsers.slice(0, 50).map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/50 transition-colors duration-150">
                      <td className="py-3 px-4 font-medium text-indigo-600 dark:text-indigo-400">{u.username}</td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-400">{u.phone || u.phone_number || u.email || "—"}</td>
                      <td className="py-3 px-4">{u.first_name && u.last_name ? `${u.first_name} ${u.last_name}` : "—"}</td>
                      <td className="py-3 px-4 text-center">
                        <span className="inline-flex gap-1">
                          {u.is_superuser && <span className="inline-flex px-2 py-1 rounded-full text-xs font-medium bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400">Admin</span>}
                          {u.is_staff && !u.is_superuser && <span className="inline-flex px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400">Staff</span>}
                          {!u.is_staff && !u.is_superuser && u.role && <span className="inline-flex px-2 py-1 rounded-full text-xs font-medium bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400 capitalize">{u.role}</span>}
                          {!u.is_staff && !u.is_superuser && !u.role && <span className="inline-flex px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400">User</span>}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className={`inline-flex px-2 py-1 rounded-full text-xs font-medium ${u.raw?.is_active !== false ? 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400' : 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400'}`}>
                          {u.raw?.is_active !== false ? 'Active' : 'Suspended'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right text-slate-500 whitespace-nowrap">{(u.created_at || u.date_joined)?.split?.("T")?.[0] ?? "—"}</td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => openEditModal(u)}
                            className="px-2 py-1 text-xs bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 rounded hover:bg-blue-200 dark:hover:bg-blue-900/50 transition-colors"
                            title="Edit user"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => resetUserPassword(u.id!, u.email!)}
                            disabled={userActionLoading}
                            className="px-2 py-1 text-xs bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 rounded hover:bg-amber-200 dark:hover:bg-amber-900/50 transition-colors disabled:opacity-50"
                            title="Reset password"
                          >
                            Reset Pwd
                          </button>
                          <div className="relative group">
                            <button
                              className="px-2 py-1 text-xs bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300 rounded hover:bg-slate-300 dark:hover:bg-slate-600 transition-colors"
                              title="Change role"
                            >
                              Role ▼
                            </button>
                            <div className="absolute right-0 mt-1 w-32 bg-white dark:bg-slate-800 rounded-lg shadow-lg border border-slate-200 dark:border-slate-700 hidden group-hover:block z-10">
                              <button onClick={() => changeUserRole(u.id!, 'admin')} className="w-full text-left px-3 py-2 text-xs hover:bg-slate-100 dark:hover:bg-slate-700">Make Admin</button>
                              <button onClick={() => changeUserRole(u.id!, 'staff')} className="w-full text-left px-3 py-2 text-xs hover:bg-slate-100 dark:hover:bg-slate-700">Make Staff</button>
                              <button onClick={() => changeUserRole(u.id!, 'customer')} className="w-full text-left px-3 py-2 text-xs hover:bg-slate-100 dark:hover:bg-slate-700">Make Customer</button>
                            </div>
                          </div>
                          <button
                            onClick={() => toggleUserStatus(u.id!, u.raw?.is_active !== false)}
                            disabled={userActionLoading}
                            className={`px-2 py-1 text-xs rounded transition-colors disabled:opacity-50 ${
                              u.raw?.is_active !== false
                                ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 hover:bg-red-200 dark:hover:bg-red-900/50'
                                : 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 hover:bg-green-200 dark:hover:bg-green-900/50'
                            }`}
                            title={u.raw?.is_active !== false ? 'Suspend account' : 'Activate account'}
                          >
                            {u.raw?.is_active !== false ? 'Suspend' : 'Activate'}
                          </button>
                          <button
                            onClick={() => {
                              setSelectedUserForLogs(u);
                              fetchActivityLogs(u.id!);
                            }}
                            className="px-2 py-1 text-xs bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400 rounded hover:bg-purple-200 dark:hover:bg-purple-900/50 transition-colors"
                            title="View activity logs"
                          >
                            Logs
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredUsers.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">
                        <div className="flex flex-col items-center gap-2">
                          <FiInbox size={24} />
                          <span>No users found</span>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        )}

        {/* Edit User Modal */}
        {editModalOpen && selectedUser && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-2xl max-w-md w-full p-6">
            <h3 className="text-xl font-semibold mb-4 text-slate-900 dark:text-white">Edit User Details</h3>
            
            {userActionError && (
              <div className="mb-4 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-sm text-red-600 dark:text-red-400 flex items-center gap-2">
                <AlertCircle className="w-4 h-4" />
                {userActionError}
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">First Name</label>
                <input
                  type="text"
                  value={editFormData.first_name}
                  onChange={(e) => setEditFormData({ ...editFormData, first_name: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Last Name</label>
                <input
                  type="text"
                  value={editFormData.last_name}
                  onChange={(e) => setEditFormData({ ...editFormData, last_name: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Email</label>
                <input
                  type="email"
                  value={editFormData.email}
                  onChange={(e) => setEditFormData({ ...editFormData, email: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Phone</label>
                <input
                  type="tel"
                  value={editFormData.phone}
                  onChange={(e) => setEditFormData({ ...editFormData, phone: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <button
                onClick={() => setEditModalOpen(false)}
                className="flex-1 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => updateUserDetails(selectedUser.id!, editFormData)}
                disabled={userActionLoading}
                className="flex-1 px-4 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {userActionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                Save Changes
              </button>
            </div>
          </div>
        </div>
        )}

        {/* Activity Logs Modal */}
        {selectedUserForLogs && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-2xl max-w-2xl w-full p-6 max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-semibold text-slate-900 dark:text-white">Activity Logs for {selectedUserForLogs.username}</h3>
              <button
                onClick={() => {
                  setSelectedUserForLogs(null);
                  setActivityLogs([]);
                }}
                className="text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
              >
                ✕
              </button>
            </div>

            {activityLogs.length === 0 ? (
              <div className="text-center py-8 text-slate-500">
                <p>No activity logs found</p>
              </div>
            ) : (
              <div className="space-y-3">
                {activityLogs.map((log: any, idx: number) => (
                  <div key={idx} className="p-4 bg-slate-50 dark:bg-slate-900/50 rounded-lg border border-slate-200 dark:border-slate-700">
                    <div className="flex items-center justify-between mb-2">
                      <p className="font-medium text-slate-900 dark:text-white">{log.action || 'Activity'}</p>
                      <span className="text-xs text-slate-500">{log.timestamp?.split('T')[0]}</span>
                    </div>
                    {log.details && <p className="text-sm text-slate-600 dark:text-slate-400">{log.details}</p>}
                    {log.ip_address && <p className="text-xs text-slate-500 mt-1">IP: {log.ip_address}</p>}
                  </div>
                ))}
              </div>
            )}

            <button
              onClick={() => {
                setSelectedUserForLogs(null);
                setActivityLogs([]);
              }}
              className="w-full mt-4 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            >
              Close
            </button>
          </div>
        </div>
        )}

        {/* Success Message Toast */}
        {userActionSuccess && (
        <div className="fixed bottom-4 right-4 z-50 p-4 bg-green-100 dark:bg-green-900/30 border border-green-200 dark:border-green-800 rounded-lg text-green-700 dark:text-green-400 flex items-center gap-2 animate-pulse">
          <FiCheck className="w-5 h-5" />
          {userActionSuccess}
        </div>
        )}

        {/* Trade-Ins Section - Trade-Ins Tab */}
        {activeTab === 'tradeins' && (
        <div className="mb-8">
          <div className="rounded-2xl bg-white/80 dark:bg-slate-900/50 backdrop-blur-sm p-6 shadow-lg shadow-slate-200/20 dark:shadow-slate-900/30 border border-slate-200/50 dark:border-slate-700/50">
            <h2 className="text-xl font-semibold mb-4 text-slate-900 dark:text-white">Trade-In Submissions</h2>
            
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <div className="flex-1 min-w-[200px]">
                <select 
                  value={tradeInStatusFilter} 
                  onChange={(e) => setTradeInStatusFilter(e.target.value)} 
                  className="w-full rounded-lg border border-slate-200 bg-white/50 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/50 px-3 py-2 text-sm transition-shadow duration-200 hover:bg-white dark:hover:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20"
                >
                  <option value="">All statuses</option>
                  <option value="pending">Pending</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                </select>
              </div>

              <button 
                onClick={() => { 
                  setTradeInStatusFilter('');
                  fetchTradeIns();
                }} 
                className="px-4 py-2 bg-slate-300 dark:bg-slate-700 rounded-full hover:bg-slate-400 dark:hover:bg-slate-600 transition-all font-medium text-sm"
                           >
                Clear Filters
              </button>
            </div>

            {tradeInsLoading ? (
              <div className="flex justify-center items-center py-10">
                <Loader2 className="animate-spin text-red-600 w-6 h-6" />
              </div>
            ) : tradeInsError ? (
              <div className="p-4 text-red-600 dark:text-red-400 bg-red-100 dark:bg-red-900/30 rounded-lg flex items-center gap-2">
                <AlertCircle className="w-4 h-4" /> {tradeInsError}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400">
                    <tr>
                      <th className="text-left py-3 px-4">ID</th>
                      <th className="text-left py-3 px-4">User</th>
                      <th className="text-left py-3 px-4">Contact Phone</th>
                      <th className="text-left py-3 px-4">Item Description</th>
                      <th className="text-right py-3 px-4">Estimated Price</th>
                      <th className="text-left py-3 px-4">Status</th>
                      <th className="text-left py-3 px-4">Submitted</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tradeIns.filter(t => !tradeInStatusFilter || String(t.status).toLowerCase() === tradeInStatusFilter.toLowerCase()).map((trade) => (
                      <tr key={trade.id} className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50/50 dark:hover:bg-slate-800/50">
                        <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-400">{trade.id}</td>
                        <td className="py-3 px-4">
                          <div className="flex flex-col gap-1">
                            <p className="font-medium text-slate-900 dark:text-white">{trade.user_name}</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">{trade.user_phone}</p>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-400">{trade.contact_phone || "—"}</td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-400 max-w-xs truncate">{trade.description || "—"}</td>
                        <td className="py-3 px-4 text-right font-semibold text-slate-900 dark:text-white">
                          KSh {Number(trade.estimated_price ?? 0).toLocaleString()}
                        </td>
                        <td className="py-3 px-4">
                          <span className={`inline-block px-2 py-1 rounded text-xs font-medium ${
                            trade.status === 'pending' ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400' :
                            trade.status === 'approved' ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400' :
                            trade.status === 'rejected' ? 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400' :
                            'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-400'
                          }`}>
                            {String(trade.status).charAt(0).toUpperCase() + String(trade.status).slice(1)}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-sm text-slate-500">
                          {trade.created_at ? new Date(trade.created_at).toLocaleDateString() : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
        )}

        {/* BNPL Users Section - BNPL Tab */}
        {activeTab === 'bnpl' && (
        <div className="mb-8">
          <div className="rounded-2xl bg-white/80 dark:bg-slate-900/50 backdrop-blur-sm p-6 shadow-lg shadow-slate-200/20 dark:shadow-slate-900/30 border border-slate-200/50 dark:border-slate-700/50">
            <h2 className="text-xl font-semibold mb-4 text-slate-900 dark:text-white">BNPL Users</h2>
            
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <div className="flex-1 min-w-[200px]">
                <input 
                  value={bnplSearchQuery} 
                  onChange={(e) => setBnplSearchQuery(e.target.value)} 
                  placeholder="Search by username or phone" 
                  className="w-full rounded-lg border border-slate-200 bg-white/50 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/50 px-3 py-2 text-sm transition-shadow duration-200 hover:bg-white dark:hover:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20" 
                />
              </div>

              <button 
                onClick={() => { 
                  setBnplSearchQuery('');
                  fetchBNPL();
                }} 
                className="px-4 py-2 bg-slate-300 dark:bg-slate-700 rounded-full hover:bg-slate-400 dark:hover:bg-slate-600 transition-all font-medium text-sm"
              >
                Clear Filters
              </button>
            </div>

            {bnplLoading ? (
              <div className="flex justify-center items-center py-10">
                <Loader2 className="animate-spin text-red-600 w-6 h-6" />
              </div>
            ) : bnplError ? (
              <div className="p-4 text-red-600 dark:text-red-400 bg-red-100 dark:bg-red-900/30 rounded-lg flex items-center gap-2">
                <AlertCircle className="w-4 h-4" /> {bnplError}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400">
                    <tr>
                      <th className="text-left py-3 px-4">User</th>
                      <th className="text-left py-3 px-4">Phone</th>
                      <th className="text-center py-3 px-4">Enrolled</th>
                      <th className="text-center py-3 px-4">Active</th>
                      <th className="text-right py-3 px-4">Credit Limit</th>
                      <th className="text-right py-3 px-4">Current Balance</th>
                      <th className="text-right py-3 px-4">Available Credit</th>
                      <th className="text-left py-3 px-4">Created</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bnplUsers.filter(b => {
                      if (bnplSearchQuery) {
                        const q = bnplSearchQuery.toLowerCase();
                        return String(b.user_name ?? '').toLowerCase().includes(q) || String(b.user_phone ?? '').toLowerCase().includes(q);
                      }
                      return true;
                    }).map((bnpl) => {
                      const availableCredit = Number(bnpl.credit_limit ?? 0) - Number(bnpl.current_balance ?? 0);
                      return (
                        <tr key={bnpl.id} className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50/50 dark:hover:bg-slate-800/50">
                          <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">{bnpl.user_name}</td>
                          <td className="py-3 px-4 text-slate-600 dark:text-slate-400">{bnpl.user_phone || "—"}</td>
                          <td className="py-3 px-4 text-center">
                            <span className={`inline-block px-2 py-1 rounded-full text-xs font-medium ${bnpl.is_enrolled ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-400'}`}>
                              {bnpl.is_enrolled ? 'Yes' : 'No'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className={`inline-block px-2 py-1 rounded-full text-xs font-medium ${bnpl.is_active ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400' : 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400'}`}>
                              {bnpl.is_active ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-semibold text-slate-900 dark:text-white">
                            KSh {Number(bnpl.credit_limit ?? 0).toLocaleString()}
                          </td>
                          <td className="py-3 px-4 text-right font-semibold text-orange-600 dark:text-orange-400">
                            KSh {Number(bnpl.current_balance ?? 0).toLocaleString()}
                          </td>
                          <td className="py-3 px-4 text-right font-semibold text-green-600 dark:text-green-400">
                            KSh {availableCredit.toLocaleString()}
                          </td>
                          <td className="py-3 px-4 text-sm text-slate-500">
                            {bnpl.created_at ? new Date(bnpl.created_at).toLocaleDateString() : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
        )}
      </div>
    );
  })();

  return (
    <RouteGuard requireAdmin>
      <div className="min-h-screen overflow-x-clip bg-gradient-to-b from-white via-[#f8fafc] to-[#eef2ff] py-4 text-slate-900 dark:from-[#071025] dark:via-[#041022] dark:to-[#011018] dark:text-slate-100 sm:py-12">
        <div className="mx-auto min-w-0 max-w-7xl px-3 sm:px-4">
          <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
            <div>
              <h1 className="text-2xl font-extrabold sm:text-3xl">Admin</h1>
            </div>

            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:justify-end sm:gap-3">
              <Link
                href="/admin/inventory"
                className="inline-flex min-w-0 items-center justify-center gap-2 rounded-full border bg-white/90 px-2 py-2 text-center text-xs hover:bg-white dark:bg-white/5 dark:hover:bg-white/10 sm:px-3 sm:text-sm"
              >
                <Boxes className="w-4 h-4" /> Inventory
              </Link>
              <Link
                href="/admin/balance-sheet"
                className="inline-flex min-w-0 items-center justify-center gap-2 rounded-full border bg-white/90 px-2 py-2 text-center text-xs hover:bg-white dark:bg-white/5 dark:hover:bg-white/10 sm:px-3 sm:text-sm"
              >
                <FileText className="w-4 h-4" /> Balance sheet
              </Link>
              <Link
                href="/admin/expenses"
                className="inline-flex min-w-0 items-center justify-center gap-2 rounded-full border bg-white/90 px-2 py-2 text-center text-xs hover:bg-white dark:bg-white/5 dark:hover:bg-white/10 sm:px-3 sm:text-sm"
              >
                <Receipt className="w-4 h-4" /> Expenses
              </Link>
              <button
                onClick={refreshAll}
                className="inline-flex min-w-0 items-center justify-center gap-2 rounded-full border bg-white/90 px-2 py-2 text-xs dark:bg-white/5 sm:px-3 sm:text-sm"
              >
                <RefreshCw className="w-4 h-4" /> Refresh
              </button>
            </div>
          </header>

          {body}
        </div>
      </div>

      {/* Staff Details Viewer Modal */}
      {selectedOrderForDetails && (
        <OrderStaffDetailsViewer
          orderId={selectedOrderForDetails.id!}
          orderCode={selectedOrderForDetails.code}
          isOpen={staffDetailsModalOpen}
          onClose={() => {
            setStaffDetailsModalOpen(false);
            setSelectedOrderForDetails(null);
          }}
        />
      )}
    </RouteGuard>
  );
}



/* --- Helpers & small components --- */
function formatDateTime(s?: string | null) {
  if (!s) return "—";
  try {
    const d = new Date(s);
    if (isNaN(d.getTime())) return String(s);
    return d.toLocaleString();
  } catch {
    return String(s);
  }
}

function latestTimeSummary(arr: Array<any>) {
  if (!arr || arr.length === 0) return "No data";
  const times = arr
    .map((r) => new Date(r.recorded_at ?? r.created_at ?? 0).getTime())
    .filter(Boolean)
    .sort((a, b) => b - a);
  if (times.length === 0) return "No timestamps";
  const latest = new Date(times[0]);
  return `Latest ${latest.toLocaleString()}`;
}

function StatCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-xl border border-slate-200/50 bg-white/80 p-3 shadow-lg shadow-slate-200/20 backdrop-blur-sm transition-all duration-300 hover:scale-[1.02] hover:shadow-xl dark:border-slate-700/50 dark:bg-slate-900/50 dark:shadow-slate-900/30 sm:gap-2 sm:p-4">
      <div className="flex items-center gap-1.5 text-red-600">
        <span className="w-4 h-4 sm:w-5 sm:h-5">{icon}</span>
        <span className="font-medium text-slate-600 dark:text-slate-300 text-xs sm:text-sm truncate">{label}</span>
      </div>
      <div className="break-words text-base font-bold leading-tight text-slate-900 dark:text-white sm:text-2xl">{value}</div>
    </div>
  );
}

function ChartCard({ title, children }: { title: string; children: React.ReactElement }) {
  return (
    <div className="rounded-2xl border border-slate-200/50 bg-white/80 p-3 shadow-lg shadow-slate-200/20 backdrop-blur-sm dark:border-slate-700/50 dark:bg-slate-900/50 dark:shadow-slate-900/30 sm:p-6">
      <h2 className="text-lg font-semibold mb-4 text-slate-900 dark:text-white">{title}</h2>
      <div className="transition-transform duration-300 hover:scale-[1.02]">
        <ResponsiveContainer width="100%" height={250}>
          {children}
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function AssignRiderButton({ order, users, onAssign }: { order: Order; users: User[]; onAssign: (orderId: number, riderId: number) => void }) {
  const [selectedRider, setSelectedRider] = useState<string>('');
  const [isAssigning, setIsAssigning] = useState(false);

  // Filter riders: by role='rider', or by is_staff=true (fallback for older data)
  // Only include if is_active is not explicitly false (allow null/undefined as active)
  const availableRiders = users.filter(u => 
    (u.role === 'rider' || u.roles?.includes('rider') || (u.is_staff && u.role !== 'customer')) &&
    u.is_active !== false
  );

  const handleAssign = async () => {
    if (!selectedRider) return;
    setIsAssigning(true);
    try {
      await onAssign(order.id!, parseInt(selectedRider));
      setSelectedRider('');
    } finally {
      setIsAssigning(false);
    }
  };

  if (availableRiders.length === 0) {
    return <span className="text-xs text-slate-400">No riders</span>;
  }

  return (
    <div className="flex items-center gap-2">
      <select
        value={selectedRider}
        onChange={(e) => setSelectedRider(e.target.value)}
        className="text-xs rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2 py-1"
        disabled={isAssigning}
      >
        <option value="">Select Rider</option>
        {availableRiders.map(rider => (
          <option key={rider.id} value={rider.id}>
            {rider.first_name && rider.last_name ? `${rider.first_name} ${rider.last_name}` : rider.username}
          </option>
        ))}
      </select>
      <button
        onClick={handleAssign}
        disabled={!selectedRider || isAssigning}
        className="px-2 py-1 text-xs bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {isAssigning ? <><Loader2 className="mr-1 inline h-3.5 w-3.5 animate-spin" />Assigning…</> : 'Assign'}
      </button>
    </div>
  );
}

function InlineAssignWasherButton({
  order,
  users,
  onAssign,
}: {
  order: Order;
  users: User[];
  onAssign: (orderId: number, washerId: number) => Promise<void>;
}) {
  const [selectedWasher, setSelectedWasher] = useState('');
  const [isAssigning, setIsAssigning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const availableWashers = users.filter((user) => (
    (user.role === 'washer' || user.roles?.includes('washer') || user.staff_type === 'washer')
    && user.is_active !== false
    && user.id != null
    && Number(user.service_location) === Number(order.raw?.service_location?.id ?? order.raw?.service_location)
  ));
  const hasServiceLocation = order.raw?.service_location?.id != null || order.raw?.service_location != null;

  const handleConfirm = async () => {
    if (!selectedWasher || order.id == null) return;

    setIsAssigning(true);
    setError(null);
    try {
      await onAssign(order.id, Number(selectedWasher));
      setSelectedWasher('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign washer');
    } finally {
      setIsAssigning(false);
    }
  };

  if (availableWashers.length === 0) {
    return (
      <span className="text-slate-400 text-sm italic">
        {hasServiceLocation ? 'No active washers at this location' : 'Assign a laundry location first'}
      </span>
    );
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <div className="flex items-center gap-1.5">
        <select
          aria-label={`Assign washer to order ${order.code ?? ''}`}
          value={selectedWasher}
          onChange={(event) => setSelectedWasher(event.target.value)}
          disabled={isAssigning}
          className="max-w-40 rounded border border-slate-300 bg-white px-2 py-1.5 text-sm font-medium text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
        >
          <option value="">Select washer...</option>
          {availableWashers.map((washer) => (
            <option key={washer.id} value={washer.id}>
              {washer.first_name && washer.last_name
                ? `${washer.first_name} ${washer.last_name}`
                : washer.username}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => void handleConfirm()}
          disabled={!selectedWasher || isAssigning}
          className="rounded bg-blue-600 px-2 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isAssigning ? <span className="inline-flex items-center gap-1"><Loader2 className="h-3.5 w-3.5 animate-spin" />Assigning…</span> : 'Assign'}
        </button>
      </div>
      {error && <span role="alert" className="max-w-48 text-xs text-red-600">{error}</span>}
    </div>
  );
}

// Inline variant for Rider column - shows dropdown directly in table cell
function InlineAssignRiderButton({ order, users, onAssign }: { order: Order; users: User[]; onAssign: (orderId: number, riderId: number, status?: string) => Promise<void> }) {
  const [selectedRider, setSelectedRider] = useState<string>('');
  const [isAssigning, setIsAssigning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filter riders: by role='rider', or by is_staff=true (fallback for older data)
  // Only include if is_active is not explicitly false (allow null/undefined as active)
  const availableRiders = users.filter(u => 
    (u.role === 'rider' || u.roles?.includes('rider') || (u.is_staff && u.role !== 'customer')) &&
    u.is_active !== false
  );

  // Debug: Log available riders
  if (availableRiders.length === 0 && users.length > 0) {
    console.log('No riders found. Total users:', users.length, 'Sample users:', users.slice(0, 3).map(u => ({ id: u.id, name: u.username, role: u.role, is_staff: u.is_staff })));
  }

  const handleConfirm = async () => {
    if (!selectedRider) return;

    setIsAssigning(true);
    setError(null);
    try {
      await onAssign(order.id!, parseInt(selectedRider));
      setSelectedRider('');
    } catch (assignmentError) {
      setError(assignmentError instanceof Error ? assignmentError.message : 'Failed to assign rider');
    } finally {
      setIsAssigning(false);
    }
  };

  const handleCancel = () => {
    setSelectedRider('');
  };

  if (availableRiders.length === 0) {
    return <span className="text-slate-400 text-sm italic">No riders available</span>;
  }

  return (
    <div className="flex items-center gap-1.5">
      <select
        value={selectedRider}
        onChange={(e) => setSelectedRider(e.target.value)}
        disabled={isAssigning}
        aria-label={`Assign rider to order ${order.code ?? ''}`}
        className="text-sm rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-1.5 font-medium text-slate-900 dark:text-slate-100 hover:border-slate-400 dark:hover:border-slate-500 transition-colors"
      >
        <option value="">Select rider...</option>
        {availableRiders.map(rider => (
          <option key={rider.id} value={rider.id}>
            {rider.first_name && rider.last_name ? `${rider.first_name} ${rider.last_name}` : rider.username}
          </option>
        ))}
      </select>
      
      {selectedRider && (
        <>
          <button
            onClick={handleConfirm}
            disabled={isAssigning}
            className="px-2 py-1.5 text-sm bg-green-600 text-white rounded hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-medium"
            title="Confirm assignment"
          >
            {isAssigning ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Assigning…</> : 'Assign'}
          </button>
          <button
            onClick={handleCancel}
            disabled={isAssigning}
            className="px-2 py-1.5 text-sm bg-slate-300 dark:bg-slate-600 text-slate-700 dark:text-slate-200 rounded hover:bg-slate-400 dark:hover:bg-slate-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            title="Cancel"
          >
            ✕
          </button>
        </>
      )}
      {error && <span role="alert" className="text-xs text-red-600">{error}</span>}
    </div>
  );
}

function LaundryAssignmentButton({
  order,
  onAssign,
}: {
  order: Order;
  onAssign: (orderId: number, locationId: number, location: LaundryLocation) => Promise<void>;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [locations, setLocations] = useState<LaundryLocation[]>([]);
  const [search, setSearch] = useState('');
  const [selectedLocationId, setSelectedLocationId] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const customerRegion = String(order.raw?.user?.location ?? '').trim();
  const currentLocation = order.raw?.service_location as LaundryLocation | null | undefined;

  const openSelector = async () => {
    setIsOpen(true);
    setLoading(true);
    setError(null);
    setSelectedLocationId('');
    try {
      const response = await client.get('/users/locations/?page_size=100');
      const results = Array.isArray(response) ? response : response?.results ?? [];
      const activeLocations = results.filter((location: LaundryLocation) => location.is_active !== false);
      setLocations(activeLocations);

      const normalize = (value?: string) => String(value ?? '').trim().toLowerCase();
      const recommended = activeLocations.find((location: LaundryLocation) => (
        customerRegion && normalize(location.region) === normalize(customerRegion)
      ));
      const current = activeLocations.find((location: LaundryLocation) => location.id === currentLocation?.id);
      setSearch(recommended && !current ? customerRegion : '');
      if (current || recommended) setSelectedLocationId(String((current || recommended).id));
    } catch (requestError: any) {
      setError(requestError?.message ?? 'Could not load laundry locations');
    } finally {
      setLoading(false);
    }
  };

  const normalizedQuery = search.trim().toLowerCase();
  const normalizedRegion = customerRegion.toLowerCase();
  const filteredLocations = locations
    .filter((location) => (
      !normalizedQuery ||
      location.name.toLowerCase().includes(normalizedQuery) ||
      String(location.region ?? '').toLowerCase().includes(normalizedQuery)
    ))
    .sort((first, second) => {
      const firstMatches = normalizedRegion && first.region?.trim().toLowerCase() === normalizedRegion;
      const secondMatches = normalizedRegion && second.region?.trim().toLowerCase() === normalizedRegion;
      return Number(Boolean(secondMatches)) - Number(Boolean(firstMatches)) || first.name.localeCompare(second.name);
    });

  const confirmAssignment = async () => {
    const selectedLocation = locations.find((location) => String(location.id) === selectedLocationId);
    if (!selectedLocation || !order.id) return;
    setSaving(true);
    setError(null);
    try {
      await onAssign(order.id, selectedLocation.id, selectedLocation);
      setIsOpen(false);
    } catch (requestError: any) {
      setError(requestError?.message ?? 'Could not assign this order');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="flex min-w-40 flex-col items-start gap-1">
        <span className="font-medium text-slate-800 dark:text-slate-200">
          {currentLocation?.name || 'Unassigned'}
        </span>
        {currentLocation?.region && (
          <span className="text-xs text-slate-500">{currentLocation.region}</span>
        )}
        <button
          type="button"
          onClick={openSelector}
          className="text-xs font-semibold text-blue-700 hover:text-blue-900 dark:text-blue-400 dark:hover:text-blue-300"
        >
          {currentLocation?.name ? 'Change laundry' : 'Assign laundry'}
        </button>
      </div>

      {isOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" role="presentation">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="laundry-assignment-title"
            className="w-full max-w-xl rounded-xl bg-white p-5 shadow-2xl dark:bg-slate-900"
          >
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <h2 id="laundry-assignment-title" className="text-lg font-semibold text-slate-900 dark:text-white">
                  Assign order to a laundry
                </h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  {customerRegion ? `Customer region: ${customerRegion}` : 'Customer has no profile region set.'}
                </p>
              </div>
              <button type="button" onClick={() => setIsOpen(false)} className="text-sm text-slate-500 hover:text-slate-900 dark:hover:text-white">
                Close
              </button>
            </div>

            <label className="mb-3 block">
              <span className="sr-only">Filter laundries by name or region</span>
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Filter by laundry or region"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </label>

            {error && <p className="mb-3 text-sm text-red-600" role="alert">{error}</p>}
            <div className="max-h-72 space-y-2 overflow-y-auto">
              {loading ? (
                <p className="py-8 text-center text-sm text-slate-500">Loading laundry locations...</p>
              ) : filteredLocations.length ? filteredLocations.map((location) => {
                const isRecommended = Boolean(normalizedRegion) && location.region?.trim().toLowerCase() === normalizedRegion;
                const isSelected = String(location.id) === selectedLocationId;
                return (
                  <button
                    key={location.id}
                    type="button"
                    onClick={() => setSelectedLocationId(String(location.id))}
                    className={`flex w-full items-center justify-between gap-3 rounded-md border p-3 text-left transition-colors ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50 dark:border-blue-400 dark:bg-blue-950/40'
                        : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span>
                      <span className="block font-medium text-slate-900 dark:text-white">{location.name}</span>
                      <span className="block text-xs text-slate-500">{location.region || 'Region not set'}</span>
                    </span>
                    {isRecommended && (
                      <span className="whitespace-nowrap text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                        Customer region
                      </span>
                    )}
                  </button>
                );
              }) : !loading ? (
                <p className="py-8 text-center text-sm text-slate-500">No matching laundry locations.</p>
              ) : null}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmAssignment}
                disabled={!selectedLocationId || saving || loading}
                className="rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? <span className="inline-flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />Assigning…</span> : 'Confirm assignment'}
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
