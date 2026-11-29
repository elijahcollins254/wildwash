"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useDispatch } from "react-redux";
import { client } from "@/lib/api/client";
import { getLatestActualPrice, getActualPriceStaffInfo, formatActualPrice } from "@/lib/utils/orderPricing";
import RouteGuard from "@/components/RouteGuard";
import OrderStaffDetailsViewer from "@/components/OrderStaffDetailsViewer";
import Modal from "@/components/ui/Modal";
import { addToCart } from "@/redux/features/cartSlice";
import { Eye, ArrowLeft, Loader2, AlertCircle, Send, RefreshCw, MapPin } from "lucide-react";
import dynamic from "next/dynamic";

const PickupMap = dynamic(() => import("@/components/PickupMap"), { ssr: false });

interface OrderDetail {
  id?: number;
  code?: string;
  created_at?: string;
  price?: string | number;
  actual_price?: string | number;
  status?: string;
  rider?: any;
  user?: any;
  service_location?: any;
  items?: number;
  weight_kg?: number;
  package?: string;
  pickup_address?: string;
  pickup_latitude?: number | string | null;
  pickup_longitude?: number | string | null;
  dropoff_address?: string;
  estimated_delivery?: string;
  is_paid?: boolean;
  order_items?: any[];
  staff_input_details?: any;
  washer_name?: string;
  folder_name?: string;
  fumigator_name?: string;
  rider_name?: string;
  raw?: Record<string, any>;
}

export default function AdminOrderDetailPage() {
  const params = useParams<{ code: string }>();
  const router = useRouter();
  const dispatch = useDispatch();
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [staffDetailsModalOpen, setStaffDetailsModalOpen] = useState(false);
  const [initiatingPayment, setInitiatingPayment] = useState(false);
  const [rebookLoading, setRebookLoading] = useState(false);
  const [stkPhoneNumber, setStkPhoneNumber] = useState<string>('');
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTitle, setModalTitle] = useState('');
  const [modalMessage, setModalMessage] = useState('');
  const [modalType, setModalType] = useState<'success' | 'error' | 'info' | 'warning'>('info');

  const API_BASE = process.env.NEXT_PUBLIC_API_BASE || '';

  const showModal = (title: string, message: string, type: 'success' | 'error' | 'info' | 'warning' = 'info') => {
    setModalTitle(title);
    setModalMessage(message);
    setModalType(type);
    setModalOpen(true);
  };

  useEffect(() => {
    const fetchOrder = async () => {
      try {
        setLoading(true);
        setError(null);
        
        const response = await client.get(`/orders/?code=${params.code}`);
        // Response is either an array or paginated object with results
        const orderData = Array.isArray(response) ? response[0] : response?.results?.[0];
        
        if (!orderData) {
          setError('Order not found');
          return;
        }
        
        // Store the full response in raw property for accessing user data
        const orderWithRaw = {
          ...orderData,
          raw: orderData,
        };
        
        setOrder(orderWithRaw);
      } catch (err: any) {
        console.error('Error fetching order:', err);
        setError(err?.message ?? 'Failed to load order details');
      } finally {
        setLoading(false);
      }
    };

    if (params.code) {
      fetchOrder();
    }
  }, [params.code]);

  if (loading) {
    return (
      <RouteGuard requireAdmin>
        <div className="min-h-screen bg-gradient-to-b from-white via-[#f8fafc] to-[#eef2ff] dark:from-[#071025] dark:via-[#041022] dark:to-[#011018] py-12">
          <div className="max-w-4xl mx-auto px-4">
            <div className="flex justify-center items-center py-20">
              <Loader2 className="animate-spin text-red-600 w-6 h-6" />
            </div>
          </div>
        </div>
      </RouteGuard>
    );
  }

  if (error || !order) {
    return (
      <RouteGuard requireAdmin>
        <div className="min-h-screen bg-gradient-to-b from-white via-[#f8fafc] to-[#eef2ff] dark:from-[#071025] dark:via-[#041022] dark:to-[#011018] py-12">
          <div className="max-w-4xl mx-auto px-4">
            <button
              onClick={() => router.back()}
              className="mb-6 flex items-center gap-2 text-red-600 hover:text-red-700 font-medium transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
              Back to Admin
            </button>
            
            <div className="rounded-2xl bg-white/80 dark:bg-slate-900/50 backdrop-blur-sm p-6 shadow-lg border border-slate-200/50 dark:border-slate-700/50">
              <div className="flex items-center gap-2 text-red-600 dark:text-red-400">
                <AlertCircle className="w-5 h-5" />
                <span>{error || 'Order not found'}</span>
              </div>
            </div>
          </div>
        </div>
      </RouteGuard>
    );
  }

  const getRiderName = (rider: any): string => {
    if (!rider) return 'Not assigned';
    if (typeof rider === 'string') return rider;
    if (typeof rider === 'object') {
      return rider.first_name && rider.last_name 
        ? `${rider.first_name} ${rider.last_name}` 
        : rider.username || String(rider.id || '');
    }
    return 'Not assigned';
  };

  const rawPickupLatitude = order.pickup_latitude
    ?? order.raw?.pickup_latitude
    ?? order.user?.pickup_latitude
    ?? order.raw?.user?.pickup_latitude;
  const rawPickupLongitude = order.pickup_longitude
    ?? order.raw?.pickup_longitude
    ?? order.user?.pickup_longitude
    ?? order.raw?.user?.pickup_longitude;
  const pickupLatitude = Number(rawPickupLatitude);
  const pickupLongitude = Number(rawPickupLongitude);
  const hasPickupCoordinates = rawPickupLatitude != null
    && rawPickupLongitude != null
    && Number.isFinite(pickupLatitude)
    && Number.isFinite(pickupLongitude)
    && pickupLatitude >= -90
    && pickupLatitude <= 90
    && pickupLongitude >= -180
    && pickupLongitude <= 180;
  const pickupPosition: [number, number] = [pickupLatitude, pickupLongitude];
  const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    hasPickupCoordinates ? `${pickupLatitude},${pickupLongitude}` : order.pickup_address || '',
  )}`;

  const handleInitiatePayment = async () => {
    if (!order?.code) {
      showModal('Error', 'Order code not found', 'error');
      return;
    }

    const customerPhone = order.raw?.user?.phone || order.user?.phone;
    const phoneForSTK = stkPhoneNumber.trim() || customerPhone;

    if (!phoneForSTK) {
      showModal('Error', 'Customer phone number not found and no STK phone number provided', 'error');
      return;
    }

    // Get the latest actual_price from staff input details
    const actualPrice = getLatestActualPrice(order.staff_input_details);
    if (!actualPrice) {
      showModal('Cannot Initiate Payment', 'Staff has not set the actual price for this order. Please set the actual_price before attempting checkout.', 'warning');
      return;
    }

    setInitiatingPayment(true);
    try {
      // Initiate STK push for the specified phone number (or customer phone if not specified)
      const response = await client.post('/payments/mpesa/stk-push/', {
        order_id: order.code,  // Backend expects 'order_id', not 'order_code'
        phone: phoneForSTK,
        amount: actualPrice,
      });

      if (response.status === 'success' || response.success) {
        showModal('Success', `STK Push sent to ${phoneForSTK}. Customer will enter their M-Pesa PIN to complete payment.`, 'success');
        
        // Refresh order data after a few seconds to check if payment completed
        setTimeout(() => {
          const fetchOrder = async () => {
            try {
              const response = await client.get(`/orders/?code=${order.code}`);
              const orderData = Array.isArray(response) ? response[0] : response?.results?.[0];
              if (orderData) {
                setOrder({ ...orderData, raw: orderData });
              }
            } catch (err) {
              console.error('Error refreshing order:', err);
            }
          };
          fetchOrder();
        }, 3000);
      } else {
        showModal('Payment Failed', `${response.message || 'Unknown error'}`, 'error');
      }
    } catch (err: any) {
      console.error('Error initiating payment:', err);
      showModal('Error', `${err?.message || 'Failed to initiate payment'}`, 'error');
    } finally {
      setInitiatingPayment(false);
    }
  };


  const handleRebook = async () => {
    if (!order?.order_items || order.order_items.length === 0) {
      showModal('Error', 'No items found in this order to rebook', 'error');
      return;
    }

    setRebookLoading(true);
    try {
      // Add each service from the order to cart
      order.order_items.forEach((item: any) => {
        dispatch(addToCart({
          id: item.service_id || Math.random(), // Use service_id if available, otherwise generate unique id
          name: item.service_name || item.service || 'Service',
          price: String(item.service_price || 0),
          description: item.description || '',
          quantity: item.quantity || 1,
        }));
      });

      // Redirect to cart page
      router.push('/book/cart');
    } catch (err) {
      console.error('Error rebooking order:', err);
      showModal('Error', 'Failed to rebook order', 'error');
    } finally {
      setRebookLoading(false);
    }
  };

  return (
    <RouteGuard requireAdmin>
      <Modal
        isOpen={modalOpen}
        title={modalTitle}
        message={modalMessage}
        type={modalType}
        onClose={() => setModalOpen(false)}
      />
      <div className="min-h-screen bg-gradient-to-b from-white via-[#f8fafc] to-[#eef2ff] dark:from-[#071025] dark:via-[#041022] dark:to-[#011018] text-slate-900 dark:text-slate-100 py-12">
        <div className="max-w-4xl mx-auto px-4">
          {/* Header with back button */}
          <button
            onClick={() => router.back()}
            className="mb-6 flex items-center gap-2 text-red-600 hover:text-red-700 font-medium transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
            Back to Admin
          </button>

          {/* Order Header Card */}
          <div className="rounded-2xl bg-white/80 dark:bg-slate-900/50 backdrop-blur-sm p-6 shadow-lg shadow-slate-200/20 dark:shadow-slate-900/30 border border-slate-200/50 dark:border-slate-700/50 mb-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-3xl font-bold text-slate-900 dark:text-white font-mono mb-2">{order.code}</h1>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`inline-flex px-3 py-1 rounded-full text-sm font-semibold ${
                    order.status === 'delivered' ? 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400' :
                    order.status === 'cancelled' ? 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400' :
                    'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400'
                  }`}>
                    {order.status}
                  </span>
                  {order.is_paid && (
                    <span className="inline-flex px-3 py-1 rounded-full text-sm font-semibold bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400">
                      ✓ Paid
                    </span>
                  )}
                </div>
              </div>
              
              <div className="text-right">
                <div className="text-xs text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">Total Amount</div>
                <div className="text-3xl font-bold text-slate-900 dark:text-white">
                  {formatActualPrice(getLatestActualPrice(order.staff_input_details))}
                </div>
                {(() => {
                  const staffInfo = getActualPriceStaffInfo(order.staff_input_details);
                  return staffInfo ? (
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-2">
                      Set by {staffInfo.staffMember} ({staffInfo.role})<br/>
                      {new Date(staffInfo.recordedAt).toLocaleDateString()}
                    </div>
                  ) : (
                    <div className="text-xs text-red-500 dark:text-red-400 mt-2">Not yet set by any staff</div>
                  );
                })()}
              </div>
            </div>

            {/* Rebook Button for Completed Orders */}
            {order.status === 'delivered' && (
              <div className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-700">
                <button
                  onClick={handleRebook}
                  disabled={rebookLoading}
                  className="w-full px-6 py-3 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
                >
                  {rebookLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Preparing Order...
                    </>
                  ) : (
                    <>
                      <RefreshCw className="w-4 h-4" />
                      Rebook This Order
                    </>
                  )}
                </button>
                <p className="text-xs text-slate-500 dark:text-slate-400 text-center mt-2">
                  Add all services to cart and proceed to checkout
                </p>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
            {/* Customer Information */}
            <div className="lg:col-span-2 rounded-2xl bg-white/80 dark:bg-slate-900/50 backdrop-blur-sm p-6 shadow-lg shadow-slate-200/20 dark:shadow-slate-900/30 border border-slate-200/50 dark:border-slate-700/50">
              <h2 className="text-lg font-semibold mb-4 text-slate-900 dark:text-white">Customer Information</h2>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-medium uppercase mb-1">Full Name</p>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {(order.raw?.user?.first_name || order.user?.first_name) && (order.raw?.user?.last_name || order.user?.last_name)
                      ? `${order.raw?.user?.first_name || order.user?.first_name} ${order.raw?.user?.last_name || order.user?.last_name}`
                      : order.raw?.user?.username || order.user?.username || '—'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-medium uppercase mb-1">Phone</p>
                  <p className="font-semibold text-slate-900 dark:text-white">{order.raw?.user?.phone || order.user?.phone || '—'}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 mt-4">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-medium uppercase mb-1">Email</p>
                  <p className="font-semibold text-slate-900 dark:text-white">{order.raw?.user?.email || order.user?.email || '—'}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-medium uppercase mb-1">Location</p>
                  <p className="font-semibold text-slate-900 dark:text-white">{order.raw?.user?.location || order.user?.location || '—'}</p>
                </div>
              </div>

              {order.pickup_address && (
                <div className="mt-4">
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-medium uppercase mb-1">Pickup Address</p>
                  <p className="text-slate-900 dark:text-slate-100">{order.pickup_address}</p>
                </div>
              )}

              {order.dropoff_address && (
                <div className="mt-4">
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-medium uppercase mb-1">Dropoff Address</p>
                  <p className="text-slate-900 dark:text-slate-100">{order.dropoff_address}</p>
                </div>
              )}
            </div>

            {/* Quick Stats */}
            <div className="rounded-2xl bg-white/80 dark:bg-slate-900/50 backdrop-blur-sm p-6 shadow-lg shadow-slate-200/20 dark:shadow-slate-900/30 border border-slate-200/50 dark:border-slate-700/50">
              <h2 className="text-lg font-semibold mb-4 text-slate-900 dark:text-white">Order Details</h2>
              
              <div className="space-y-4">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-medium uppercase">Items</p>
                  <p className="text-2xl font-bold text-slate-900 dark:text-white">{order.items || '—'}</p>
                </div>

                {order.weight_kg && (
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-medium uppercase">Weight</p>
                    <p className="text-2xl font-bold text-slate-900 dark:text-white">{order.weight_kg} kg</p>
                  </div>
                )}

                {order.package && (
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-medium uppercase">Package</p>
                    <p className="font-semibold text-slate-900 dark:text-white">{order.package}</p>
                  </div>
                )}

                {order.estimated_delivery && (
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-medium uppercase">Est. Delivery</p>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {new Date(order.estimated_delivery).toLocaleDateString()}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Customer's saved pickup location */}
          <section className="rounded-2xl bg-white/80 dark:bg-slate-900/50 backdrop-blur-sm p-6 shadow-lg shadow-slate-200/20 dark:shadow-slate-900/30 border border-slate-200/50 dark:border-slate-700/50 mb-6">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-white">
                  <MapPin className="h-5 w-5 text-red-600" />
                  Pickup Location
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  {order.pickup_address || 'Pickup address unavailable'}
                </p>
              </div>
              {(hasPickupCoordinates || order.pickup_address) && (
                <a
                  href={googleMapsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm font-semibold text-red-600 hover:text-red-700 dark:text-red-400"
                >
                  Open in Google Maps
                </a>
              )}
            </div>
            {hasPickupCoordinates ? (
              <PickupMap
                position={pickupPosition}
                hasPin
                interactive={false}
                showCurrentLocation={false}
                markerTitle={`Order ${order.code || ''} pickup location`}
                compact
                onChange={() => undefined}
              />
            ) : (
              <div className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600 dark:bg-slate-800/50 dark:text-slate-300">
                No saved map pin is available for this order.
              </div>
            )}
          </section>

          {/* Order Items */}
          {order.order_items && order.order_items.length > 0 && (
            <div className="rounded-2xl bg-white/80 dark:bg-slate-900/50 backdrop-blur-sm p-6 shadow-lg shadow-slate-200/20 dark:shadow-slate-900/30 border border-slate-200/50 dark:border-slate-700/50 mb-6">
              <h2 className="text-lg font-semibold mb-4 text-slate-900 dark:text-white">Order Items</h2>
              
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th className="text-left py-3 px-4 font-semibold text-slate-600 dark:text-slate-400">Service</th>
                      <th className="text-center py-3 px-4 font-semibold text-slate-600 dark:text-slate-400">Quantity</th>
                      <th className="text-right py-3 px-4 font-semibold text-slate-600 dark:text-slate-400">Price</th>
                    </tr>
                  </thead>
                  <tbody>
                    {order.order_items.map((item: any, idx: number) => (
                      <tr key={idx} className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50/50 dark:hover:bg-slate-800/50">
                        <td className="py-3 px-4">{item.service_name || item.service || '—'}</td>
                        <td className="py-3 px-4 text-center">{item.quantity || 1}</td>
                        <td className="py-3 px-4 text-right font-semibold">KSh {Number(item.service_price || 0).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Rider Assignment */}
          <div className="rounded-2xl bg-white/80 dark:bg-slate-900/50 backdrop-blur-sm p-6 shadow-lg shadow-slate-200/20 dark:shadow-slate-900/30 border border-slate-200/50 dark:border-slate-700/50 mb-6">
            <h2 className="text-lg font-semibold mb-4 text-slate-900 dark:text-white">Assigned Rider</h2>
            
            <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-lg">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {getRiderName(order.rider)}
              </p>
              {order.raw?.rider?.service_location?.name && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {order.raw.rider.service_location.name}
                </p>
              )}
            </div>
          </div>

          {/* Payment Status & Actions */}
          <div className="rounded-2xl bg-white/80 dark:bg-slate-900/50 backdrop-blur-sm p-6 shadow-lg shadow-slate-200/20 dark:shadow-slate-900/30 border border-slate-200/50 dark:border-slate-700/50 mb-6">
            <h2 className="text-lg font-semibold mb-4 text-slate-900 dark:text-white">Payment Status</h2>
            
            <div className="space-y-4">
              {/* Payment Status Indicator */}
              <div className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-800/50 rounded-lg">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-medium uppercase mb-1">Status</p>
                  <div className="flex items-center gap-2">
                    {order.is_paid ? (
                      <>
                        <span className="inline-flex px-3 py-1 rounded-full text-sm font-semibold bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400">
                          ✓ Paid
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">No action needed</span>
                      </>
                    ) : (
                      <>
                        <span className="inline-flex px-3 py-1 rounded-full text-sm font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400">
                          Pending Payment
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">Awaiting M-Pesa payment</span>
                      </>
                    )}
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-medium uppercase mb-1">Amount Due</p>
                  <p className="text-2xl font-bold text-slate-900 dark:text-white">
                    {formatActualPrice(getLatestActualPrice(order.staff_input_details))}
                  </p>
                  {(() => {
                    const staffInfo = getActualPriceStaffInfo(order.staff_input_details);
                    return staffInfo && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Set by {staffInfo.staffMember}
                      </p>
                    );
                  })()}
                </div>
              </div>

              {/* Payment Action Buttons */}
              {!order.is_paid && (
                <>
                  {/* Custom STK Phone Number Input */}
                  <div className="space-y-2">
                    <label className="block text-xs text-slate-500 dark:text-slate-400 font-medium uppercase">
                      STK Phone Number (Optional)
                    </label>
                    <input
                      type="tel"
                      placeholder={order.raw?.user?.phone || order.user?.phone || 'Enter phone number'}
                      value={stkPhoneNumber}
                      onChange={(e) => setStkPhoneNumber(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-500 dark:focus:ring-red-500"
                    />
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Leave empty to use customer's phone: <span className="font-mono font-semibold">{order.raw?.user?.phone || order.user?.phone || 'N/A'}</span>
                    </p>
                  </div>

                  <div className="flex gap-3">
                    <button
                      onClick={handleInitiatePayment}
                      disabled={initiatingPayment || !getLatestActualPrice(order.staff_input_details)}
                      className="flex-1 px-4 py-3 bg-red-600 text-white font-semibold rounded-lg hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
                    >
                      {initiatingPayment ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Sending STK Push...
                        </>
                      ) : (
                        <>
                          <Send className="w-4 h-4" />
                          Initiate M-Pesa Payment
                        </>
                      )}
                    </button>
                  </div>
                </>
              )}

              {/* Warning: actual_price not set */}
              {!getLatestActualPrice(order.staff_input_details) && (
                <div className="p-3 bg-red-50 dark:bg-red-900/20 rounded-lg border border-red-200 dark:border-red-800">
                  <p className="text-xs text-red-600 dark:text-red-400 font-semibold uppercase mb-1">⚠️ Action Required</p>
                  <p className="text-sm text-red-700 dark:text-red-300">
                    Actual price has not been set by any staff member. A washer, folder, or fumigator must enter the final price before customer can proceed to checkout. The calculated price from packages is only an estimate.
                  </p>
                </div>
              )}

              {/* Payment Info */}
              <div className="p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800">
                <p className="text-xs text-blue-600 dark:text-blue-400 font-semibold uppercase mb-1">Payment Method</p>
                <p className="text-sm text-blue-700 dark:text-blue-300">
                  M-Pesa STK Push to <span className="font-mono font-bold">{stkPhoneNumber || order.raw?.user?.phone || order.user?.phone || 'N/A'}</span>
                </p>
                <p className="text-xs text-blue-600 dark:text-blue-400 mt-2">
                  {getLatestActualPrice(order.staff_input_details)
                    ? 'You can specify a different phone number above for the STK push, or leave it empty to use the customer\'s phone.' 
                    : 'Wait for staff to set the actual_price to enable payment initiation.'}
                </p>
              </div>
            </div>
          </div>

          {/* Staff Input Details */}
          <div className="rounded-2xl bg-white/80 dark:bg-slate-900/50 backdrop-blur-sm p-6 shadow-lg shadow-slate-200/20 dark:shadow-slate-900/30 border border-slate-200/50 dark:border-slate-700/50 mb-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Staff Input Details</h2>
              <button
                onClick={() => setStaffDetailsModalOpen(true)}
                className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                title="View detailed staff input"
              >
                <Eye className="w-5 h-5" />
              </button>
            </div>
            
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4">
              <div className="p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800">
                <p className="text-xs text-blue-600 dark:text-blue-400 font-semibold uppercase">Washer</p>
                <p className="font-semibold text-slate-900 dark:text-white mt-1">{order.washer_name || '—'}</p>
              </div>

              <div className="p-3 bg-purple-50 dark:bg-purple-900/20 rounded-lg border border-purple-200 dark:border-purple-800">
                <p className="text-xs text-purple-600 dark:text-purple-400 font-semibold uppercase">Folder</p>
                <p className="font-semibold text-slate-900 dark:text-white mt-1">{order.folder_name || '—'}</p>
              </div>

              <div className="p-3 bg-amber-50 dark:bg-amber-900/20 rounded-lg border border-amber-200 dark:border-amber-800">
                <p className="text-xs text-amber-600 dark:text-amber-400 font-semibold uppercase">Fumigator</p>
                <p className="font-semibold text-slate-900 dark:text-white mt-1">{order.fumigator_name || '—'}</p>
              </div>

              <div className="p-3 bg-teal-50 dark:bg-teal-900/20 rounded-lg border border-teal-200 dark:border-teal-800">
                <p className="text-xs text-teal-600 dark:text-teal-400 font-semibold uppercase">Rider</p>
                <p className="font-semibold text-slate-900 dark:text-white mt-1">{order.rider_name || '—'}</p>
              </div>
            </div>
          </div>

          {/* Staff Details Modal */}
          {order && (
            <OrderStaffDetailsViewer
              orderId={order.id!}
              orderCode={order.code}
              isOpen={staffDetailsModalOpen}
              onClose={() => setStaffDetailsModalOpen(false)}
            />
          )}
        </div>
      </div>
      
    </RouteGuard>
    
  );
}
