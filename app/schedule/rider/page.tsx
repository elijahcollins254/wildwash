'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import RouteGuard from '@/components/RouteGuard';
import { client } from '@/lib/api/client';
import {
  ArrowLeft,
  CalendarDays,
  Check,
  Clock3,
  LoaderCircle,
  MapPin,
  Navigation,
  Phone,
  Route as RouteIcon,
  Crosshair,
  X,
} from 'lucide-react';

const API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
const MAP_ID = process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID;
const DEFAULT_MAP_CENTER = { lat: -1.1, lng: 37.014 };

type ScheduledOrder = {
  id: number;
  title: string;
  customer: string;
  phone: string;
  location: string;
  location_latitude: number | null;
  location_longitude: number | null;
  date: string;
  time: string;
  completed: boolean;
  rider_amount_paid: number | string | null;
  reference: string;
};

type Point = { lat: number; lng: number };
type GoogleLatLng = {
  lat: (() => number) | number;
  lng: (() => number) | number;
};
type GoogleBounds = { extend: (point: Point) => void };
type GoogleMapPadding = number | { top: number; right: number; bottom: number; left: number };
type GoogleMap = {
  fitBounds: (bounds: GoogleBounds, padding?: GoogleMapPadding) => void;
  panTo: (point: Point) => void;
  setHeading: (heading: number) => void;
  setTilt: (tilt: number) => void;
  setZoom: (zoom: number) => void;
};
type GooglePolyline = { setMap: (map: GoogleMap | null) => void };
type GoogleMarker = {
  setMap: (map: GoogleMap | null) => void;
  setPosition: (position: Point) => void;
  setIcon: (icon: GoogleSymbol) => void;
  setLabel: (label: string) => void;
};
type GoogleSymbol = {
  path: string | number;
  fillColor: string;
  fillOpacity: number;
  strokeColor: string;
  strokeWeight: number;
  scale: number;
  rotation: number;
};
type GoogleRouteStep = {
  instructions?: string;
  distanceMeters?: number;
  endLocation?: GoogleLatLng;
  navigationInstruction?: { instructions?: string; maneuver?: string };
};
type GoogleRouteLeg = {
  startLocation?: GoogleLatLng;
  endLocation?: GoogleLatLng;
  durationMillis?: number;
  distanceMeters?: number;
  steps?: GoogleRouteStep[];
};
type GoogleRoute = {
  path?: GoogleLatLng[];
  durationMillis?: number;
  distanceMeters?: number;
  legs?: GoogleRouteLeg[];
};
type GoogleRoutesLibrary = {
  Route: {
    computeRoutes: (request: {
      origin: Point;
      destination: Point | string;
      travelMode: 'DRIVING';
      routingPreference: 'TRAFFIC_AWARE';
      fields: string[];
    }) => Promise<{ routes?: GoogleRoute[] }>;
  };
};
type GoogleMapsApi = {
  Map: new (element: HTMLElement, options: {
    center: Point;
    zoom: number;
    mapTypeControl: boolean;
    streetViewControl: boolean;
    fullscreenControl: boolean;
    zoomControl: boolean;
    gestureHandling: 'greedy';
    mapId?: string;
  }) => GoogleMap;
  Polyline: new (options: {
    map: GoogleMap;
    path: Point[];
    strokeColor: string;
    strokeOpacity: number;
    strokeWeight: number;
  }) => GooglePolyline;
  Marker: new (options: {
    map: GoogleMap;
    position: Point;
    title: string;
    label: string;
  }) => GoogleMarker;
  SymbolPath: { FORWARD_CLOSED_ARROW: number };
  LatLngBounds: new () => GoogleBounds;
  importLibrary: (library: 'maps' | 'routes') => Promise<unknown>;
};
type GoogleNamespace = { maps?: GoogleMapsApi };
type Tab = 'orders' | 'map';
type OrderFilter = 'all' | 'upcoming' | 'completed';

function isScheduledOrder(value: unknown): value is ScheduledOrder {
  if (!value || typeof value !== 'object') return false;
  const order = value as Record<string, unknown>;
  return typeof order.id === 'number'
    && typeof order.title === 'string'
    && typeof order.customer === 'string'
    && typeof order.phone === 'string'
    && typeof order.location === 'string'
    && (typeof order.location_latitude === 'number' || order.location_latitude === null)
    && (typeof order.location_longitude === 'number' || order.location_longitude === null)
    && typeof order.date === 'string'
    && /^\d{4}-\d{2}-\d{2}$/.test(order.date)
    && typeof order.time === 'string'
    && typeof order.completed === 'boolean'
    && (typeof order.rider_amount_paid === 'number'
      || typeof order.rider_amount_paid === 'string'
      || order.rider_amount_paid === null)
    && typeof order.reference === 'string';
}

function formatDay(value: string) {
  const [year, month, day] = value.split('-').map(Number);
  return new Intl.DateTimeFormat('en-KE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(year, month - 1, day));
}

function formatDistance(meters?: number) {
  if (typeof meters !== 'number' || !Number.isFinite(meters)) return 'Distance unavailable';
  return meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${Math.round(meters)} m`;
}

function formatDuration(milliseconds?: number) {
  if (typeof milliseconds !== 'number' || !Number.isFinite(milliseconds)) return 'Time unavailable';
  const minutes = Math.round(milliseconds / 60000);
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours} hr ${minutes % 60} min` : `${minutes} min`;
}

function toPoint(value: GoogleLatLng): Point | null {
  const lat = typeof value.lat === 'function' ? value.lat() : value.lat;
  const lng = typeof value.lng === 'function' ? value.lng() : value.lng;
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

function distanceBetween(first: Point, second: Point) {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const latitudeDelta = radians(second.lat - first.lat);
  const longitudeDelta = radians(second.lng - first.lng);
  const value = Math.sin(latitudeDelta / 2) ** 2
    + Math.cos(radians(first.lat)) * Math.cos(radians(second.lat))
    * Math.sin(longitudeDelta / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

type RoutePosition = {
  point: Point;
  heading: number;
  distance: number;
  progress: number;
};

function snapToRoute(position: Point, path?: GoogleLatLng[]): RoutePosition | null {
  const points = path?.flatMap((point) => {
    const normalized = toPoint(point);
    return normalized ? [normalized] : [];
  }) ?? [];
  if (points.length < 2) return null;

  let bestPosition: RoutePosition | null = null;
  let progress = 0;
  for (let index = 0; index < points.length - 1; index += 1) {
    const start = points[index];
    const end = points[index + 1];
    const segmentLength = distanceBetween(start, end);
    const meanLatitude = (start.lat + end.lat + position.lat) / 3;
    const metersPerLongitudeDegree = 111320 * Math.cos(meanLatitude * Math.PI / 180);
    const segmentX = (end.lng - start.lng) * metersPerLongitudeDegree;
    const segmentY = (end.lat - start.lat) * 111320;
    const positionX = (position.lng - start.lng) * metersPerLongitudeDegree;
    const positionY = (position.lat - start.lat) * 111320;
    const segmentLengthSquared = segmentX ** 2 + segmentY ** 2;
    const fraction = segmentLengthSquared > 0
      ? Math.max(0, Math.min(1, (positionX * segmentX + positionY * segmentY) / segmentLengthSquared))
      : 0;
    const snappedPoint = {
      lat: start.lat + (end.lat - start.lat) * fraction,
      lng: start.lng + (end.lng - start.lng) * fraction,
    };
    const distance = distanceBetween(position, snappedPoint);
    if (!bestPosition || distance < bestPosition.distance) {
      bestPosition = {
        point: snappedPoint,
        heading: bearingBetween(start, end),
        distance,
        progress: progress + segmentLength * fraction,
      };
    }
    progress += segmentLength;
  }
  return bestPosition;
}

function distanceAlongPath(start: Point, end: Point, path?: GoogleLatLng[]) {
  const startPosition = snapToRoute(start, path);
  const endPosition = snapToRoute(end, path);
  if (!startPosition || !endPosition || endPosition.progress < startPosition.progress) return null;
  return endPosition.progress - startPosition.progress;
}

function bearingBetween(first: Point, second: Point) {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const latitude1 = radians(first.lat);
  const latitude2 = radians(second.lat);
  const longitudeDelta = radians(second.lng - first.lng);
  const y = Math.sin(longitudeDelta) * Math.cos(latitude2);
  const x = Math.cos(latitude1) * Math.sin(latitude2)
    - Math.sin(latitude1) * Math.cos(latitude2) * Math.cos(longitudeDelta);
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
}

function pointAhead(point: Point, bearing: number, meters: number): Point {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const angularDistance = meters / 6371000;
  const direction = radians(bearing);
  const latitude1 = radians(point.lat);
  const longitude1 = radians(point.lng);
  const latitude2 = Math.asin(
    Math.sin(latitude1) * Math.cos(angularDistance)
      + Math.cos(latitude1) * Math.sin(angularDistance) * Math.cos(direction),
  );
  const longitude2 = longitude1 + Math.atan2(
    Math.sin(direction) * Math.sin(angularDistance) * Math.cos(latitude1),
    Math.cos(angularDistance) - Math.sin(latitude1) * Math.sin(latitude2),
  );
  return { lat: latitude2 * 180 / Math.PI, lng: longitude2 * 180 / Math.PI };
}

function stepInstructions(step: GoogleRouteStep) {
  return step.navigationInstruction?.instructions || step.instructions || 'Continue along the route';
}

function RiderScheduleContent() {
  const mapElement = useRef<HTMLDivElement>(null);
  const mapRef = useRef<GoogleMap | null>(null);
  const mapsApiRef = useRef<GoogleMapsApi | null>(null);
  const routeApiRef = useRef<GoogleRoutesLibrary['Route'] | null>(null);
  const polylineRef = useRef<GooglePolyline | null>(null);
  const markersRef = useRef<GoogleMarker[]>([]);
  const riderMarkerRef = useRef<GoogleMarker | null>(null);
  const routeRef = useRef<GoogleRoute | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const autoStartOnMapEntryRef = useRef(false);
  const previousPositionRef = useRef<Point | null>(null);
  const headingRef = useRef<number | null>(null);
  const [orders, setOrders] = useState<ScheduledOrder[]>([]);
  const [activeTab, setActiveTab] = useState<Tab>('orders');
  const [orderFilter, setOrderFilter] = useState<OrderFilter>('upcoming');
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null);
  const [riderPosition, setRiderPosition] = useState<Point | null>(null);
  const [locationAccuracy, setLocationAccuracy] = useState<number | null>(null);
  const [route, setRoute] = useState<GoogleRoute | null>(null);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [mapReady, setMapReady] = useState(false);
  const [locating, setLocating] = useState(false);
  const [calculating, setCalculating] = useState(false);
  const [navigationActive, setNavigationActive] = useState(false);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [error, setError] = useState('');
  const [mapError, setMapError] = useState('');
  const [success, setSuccess] = useState('');
  const [paymentAmounts, setPaymentAmounts] = useState<Record<number, string>>({});
  const [completingId, setCompletingId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    client.get('/orders/scheduled/')
      .then((payload: unknown) => {
        if (!Array.isArray(payload) || !payload.every(isScheduledOrder)) {
          throw new Error('The schedule API returned invalid orders.');
        }
        if (active) {
          const sorted = [...payload].sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
          const today = new Date();
          const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
          setOrders(sorted);
          setSelectedOrderId(
            sorted.find((order) => !order.completed && order.date === todayKey)?.id
              ?? sorted.find((order) => !order.completed)?.id
              ?? sorted[0]?.id
              ?? null,
          );
        }
      })
      .catch((loadError: unknown) => {
        console.error('Unable to load rider schedule.', loadError);
        if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load assigned orders.');
      })
      .finally(() => {
        if (active) setLoadingOrders(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (activeTab !== 'map') return;
    if (!API_KEY || !mapElement.current) {
      if (!API_KEY) setMapError('Google Maps is not configured. Set NEXT_PUBLIC_GOOGLE_MAPS_API_KEY.');
      return;
    }

    let active = true;
    let script: HTMLScriptElement | null = null;
    const initialize = async (mapsApi: GoogleMapsApi) => {
      const [mapsLibrary, routesLibrary] = await Promise.all([
        mapsApi.importLibrary('maps'),
        mapsApi.importLibrary('routes'),
      ]);
      if (!active || !mapElement.current) return;
      const { Map } = mapsLibrary as { Map: GoogleMapsApi['Map'] };
      const { Route } = routesLibrary as GoogleRoutesLibrary;
      mapRef.current = new Map(mapElement.current, {
        center: riderPosition ?? DEFAULT_MAP_CENTER,
        zoom: riderPosition ? 13 : 7,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: false,
        zoomControl: true,
        gestureHandling: 'greedy',
        ...(MAP_ID ? { mapId: MAP_ID } : {}),
      });
      mapsApiRef.current = mapsApi;
      routeApiRef.current = Route;
      setMapReady(true);
      setMapError('');
    };

    const google = Reflect.get(window, 'google') as GoogleNamespace | undefined;
    if (google?.maps) {
      void initialize(google.maps).catch((loadError: unknown) => {
        console.error('Unable to initialize rider directions.', loadError);
        if (active) setMapError('Google Maps directions could not be initialized.');
      });
    } else {
      const callbackName = '__wildwashRiderMapReady';
      Reflect.set(window, callbackName, () => {
        Reflect.deleteProperty(window, callbackName);
        if (!active) return;
        const mapsApi = (Reflect.get(window, 'google') as GoogleNamespace | undefined)?.maps;
        if (!mapsApi) {
          setMapError('Google Maps loaded without the directions library.');
          return;
        }
        void initialize(mapsApi).catch((loadError: unknown) => {
          console.error('Unable to initialize rider directions.', loadError);
          if (active) setMapError('Google Maps directions could not be initialized.');
        });
      });
      script = document.createElement('script');
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(API_KEY)}&loading=async&callback=${callbackName}`;
      script.async = true;
      script.onerror = () => {
        Reflect.deleteProperty(window, callbackName);
        if (active) setMapError('Unable to load Google Maps. Check the API key and Maps Routes API settings.');
      };
      document.head.appendChild(script);
    }

    return () => {
      active = false;
      script?.remove();
      Reflect.deleteProperty(window, '__wildwashRiderMapReady');
      polylineRef.current?.setMap(null);
      markersRef.current.forEach((marker) => marker.setMap(null));
      riderMarkerRef.current = null;
      markersRef.current = [];
      polylineRef.current = null;
      routeRef.current = null;
      mapRef.current = null;
      routeApiRef.current = null;
      mapsApiRef.current = null;
      setMapReady(false);
    };
  }, [activeTab]);

  useEffect(() => () => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
    }
  }, []);

  const selectedOrder = orders.find((order) => order.id === selectedOrderId) ?? null;
  const todayKey = (() => {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  })();
  const visibleOrders = useMemo(() => orders.filter((order) => {
    if (order.date !== todayKey) return false;
    if (orderFilter === 'completed') return order.completed;
    if (orderFilter === 'upcoming') return !order.completed;
    return true;
  }), [orderFilter, orders, todayKey]);
  const routableOrders = orders.filter((order) => order.date === todayKey && !order.completed);
  const destination: Point | string | null = useMemo(() => selectedOrder
    ? selectedOrder.location_latitude !== null && selectedOrder.location_longitude !== null
      ? { lat: selectedOrder.location_latitude, lng: selectedOrder.location_longitude }
      : selectedOrder.location.trim() || null
    : null, [selectedOrder]);

  useEffect(() => {
    if (!mapReady || activeTab !== 'map' || navigationActive) return;
    const focusPoint = riderPosition ?? (typeof destination === 'string' ? null : destination);
    if (!focusPoint) return;
    mapRef.current?.panTo(focusPoint);
    mapRef.current?.setZoom(14);
  }, [activeTab, destination, mapReady, navigationActive, riderPosition]);

  const getRiderLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setMapError('This device does not support location access.');
      return Promise.resolve(null);
    }
    setLocating(true);
    setMapError('');
    return new Promise<Point | null>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          const position = { lat: coords.latitude, lng: coords.longitude };
          previousPositionRef.current = position;
          if (typeof coords.heading === 'number' && Number.isFinite(coords.heading)) {
            headingRef.current = coords.heading;
          }
          setLocationAccuracy(Number.isFinite(coords.accuracy) ? coords.accuracy : null);
          setRiderPosition(position);
          setMapError('');
          setLocating(false);
          resolve(position);
        },
        (locationError) => {
          setMapError(locationError.code === locationError.PERMISSION_DENIED
            ? 'Location permission was denied. Allow location access in your browser to get directions from here.'
            : 'Unable to get your location. Check device location services and try again.');
          setLocating(false);
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
      );
    });
  }, []);

  const getDirections = useCallback(async (origin: Point) => {
    if (!selectedOrder || !destination || !routeApiRef.current || !mapRef.current || calculating) return false;
    setCalculating(true);
    setMapError('');
    setRoute(null);
    routeRef.current = null;
    polylineRef.current?.setMap(null);
    markersRef.current.forEach((marker) => marker.setMap(null));
    markersRef.current = [];
    riderMarkerRef.current = null;
    try {
      const { routes } = await routeApiRef.current.computeRoutes({
        origin,
        destination,
        travelMode: 'DRIVING',
        routingPreference: 'TRAFFIC_AWARE',
        fields: ['path', 'durationMillis', 'distanceMeters', 'legs'],
      });
      const calculatedRoute = routes?.[0];
      if (!calculatedRoute?.path?.length || !calculatedRoute.legs?.length) {
        throw new Error('Google Maps could not find a driving route to this order. Check the saved address or pin.');
      }
      const map = mapRef.current;
      const mapsApi = mapsApiRef.current;
      if (!map || !mapsApi) return false;
      const path = calculatedRoute.path.flatMap((point) => {
        const normalizedPoint = toPoint(point);
        return normalizedPoint ? [normalizedPoint] : [];
      });
      if (path.length < 2) {
        throw new Error('Google Maps returned an invalid route path. Please try again.');
      }
      polylineRef.current = new mapsApi.Polyline({
        map,
        path,
        strokeColor: '#1a73e8',
        strokeOpacity: 0.95,
        strokeWeight: 6,
      });
      const bounds = new mapsApi.LatLngBounds();
      path.forEach((point) => bounds.extend(point));
      markersRef.current.push(new mapsApi.Marker({
        map,
        position: origin,
        title: 'Your current location',
        label: 'Y',
      }));
      riderMarkerRef.current = markersRef.current[0];
      const end = calculatedRoute.legs[0].endLocation;
      const endPoint = end
        ? toPoint(end)
        : typeof destination === 'string' ? null : destination;
      if (endPoint) {
        markersRef.current.push(new mapsApi.Marker({
          map,
          position: endPoint,
          title: selectedOrder.title,
          label: '1',
        }));
        bounds.extend(endPoint);
      }
      bounds.extend(origin);
      const isMobileMap = window.matchMedia('(max-width: 1023px)').matches;
      map.fitBounds(bounds, isMobileMap
        ? { top: 104, right: 24, bottom: Math.round(window.innerHeight * 0.58) + 24, left: 24 }
        : { top: 96, right: 32, bottom: 32, left: 425 });
      routeRef.current = calculatedRoute;
      setRoute(calculatedRoute);
      setCurrentStepIndex(0);
      return true;
    } catch (routeError) {
      console.error('Unable to calculate rider directions.', routeError);
      setMapError(routeError instanceof Error ? routeError.message : 'Unable to calculate directions.');
      return false;
    } finally {
      setCalculating(false);
    }
  }, [calculating, destination, selectedOrder]);

  const stopNavigation = useCallback(() => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setNavigationActive(false);
  }, []);

  const closeMap = useCallback(() => {
    stopNavigation();
    setActiveTab('orders');
  }, [stopNavigation]);

  const completeJob = async (order: ScheduledOrder) => {
    const rawAmount = paymentAmounts[order.id]?.trim() ?? '';
    const amount = Number(rawAmount);
    if (!rawAmount || !Number.isFinite(amount) || amount < 0) {
      setError('Enter the amount paid for this job.');
      setSuccess('');
      return;
    }

    setCompletingId(order.id);
    setError('');
    setSuccess('');
    try {
      const updated = await client.patch(`/orders/scheduled/${order.id}/`, {
        completed: true,
        rider_amount_paid: amount.toFixed(2),
      }) as ScheduledOrder;
      setOrders((current) => current.map((entry) => (
        entry.id === order.id ? { ...entry, ...updated } : entry
      )));
      setSuccess(`Job completed. Payment recorded: KES ${amount.toLocaleString()}.`);
    } catch (completeError) {
      console.error('Unable to complete rider job.', completeError);
      setError(completeError instanceof Error ? completeError.message : 'Unable to complete this job.');
    } finally {
      setCompletingId(null);
    }
  };

  const recenterMap = useCallback(async () => {
    const position = riderPosition ?? await getRiderLocation();
    const map = mapRef.current;
    if (!position || !map) return;

    const routePosition = navigationActive
      ? snapToRoute(position, routeRef.current?.path)
      : null;
    const focusPoint = routePosition?.point ?? position;
    const heading = routePosition?.heading ?? headingRef.current;
    map.setZoom(navigationActive ? 18 : 16);
    if (navigationActive && MAP_ID && heading !== null) {
      map.setHeading(heading);
      map.setTilt(55);
      map.panTo(pointAhead(focusPoint, heading, 90));
    } else {
      map.panTo(focusPoint);
    }
  }, [getRiderLocation, navigationActive, riderPosition]);

  useEffect(() => {
    if (activeTab !== 'map') stopNavigation();
  }, [activeTab, stopNavigation]);

  const startNavigation = useCallback(async () => {
    stopNavigation();
    headingRef.current = null;
    const origin = await getRiderLocation();
    if (!origin) return;
    const routeStarted = await getDirections(origin);
    if (!routeStarted || !navigator.geolocation) return;

    const routePath = routeRef.current?.path?.flatMap((point) => {
      const normalized = toPoint(point);
      return normalized ? [normalized] : [];
    }) ?? [];
    const routePosition = snapToRoute(origin, routePath);
    const nextRoutePoint = routePath.find((point) => distanceBetween(origin, point) > 5);
    const routeHeading = routePosition?.heading
      ?? (nextRoutePoint ? bearingBetween(origin, nextRoutePoint) : null);
    const heading = routeHeading ?? headingRef.current;
    if (heading !== null) headingRef.current = heading;
    if (routePosition) riderMarkerRef.current?.setPosition(routePosition.point);
    const markerPosition = routePosition?.point ?? origin;
    riderMarkerRef.current?.setLabel('');
    riderMarkerRef.current?.setIcon({
      path: mapsApiRef.current?.SymbolPath.FORWARD_CLOSED_ARROW ?? 2,
      fillColor: '#dc2626',
      fillOpacity: 1,
      strokeColor: '#ffffff',
      strokeWeight: 2,
      scale: 6,
      rotation: heading ?? 0,
    });
    previousPositionRef.current = origin;
    mapRef.current?.setZoom(18);
    if (MAP_ID && heading !== null) {
      mapRef.current?.setHeading(heading);
      mapRef.current?.setTilt(55);
      mapRef.current?.panTo(pointAhead(markerPosition, heading, 90));
    } else {
      mapRef.current?.panTo(markerPosition);
    }

    setNavigationActive(true);
    watchIdRef.current = navigator.geolocation.watchPosition(
      ({ coords }) => {
        const position = { lat: coords.latitude, lng: coords.longitude };
        const previousPosition = previousPositionRef.current;
        const routePosition = snapToRoute(position, routeRef.current?.path);
        const movementHeading = previousPosition && distanceBetween(previousPosition, position) > 4
          ? bearingBetween(previousPosition, position)
          : null;
        const nextHeading = routePosition?.heading
          ?? (typeof coords.heading === 'number' && Number.isFinite(coords.heading)
            ? coords.heading
            : movementHeading ?? headingRef.current);
        const markerPosition = routePosition?.point ?? position;
        previousPositionRef.current = position;
        if (nextHeading !== null) headingRef.current = nextHeading;
        setLocationAccuracy(Number.isFinite(coords.accuracy) ? coords.accuracy : null);
        setRiderPosition(position);
        riderMarkerRef.current?.setPosition(markerPosition);
        if (nextHeading !== null) {
          riderMarkerRef.current?.setIcon({
            path: mapsApiRef.current?.SymbolPath.FORWARD_CLOSED_ARROW ?? 2,
            fillColor: '#dc2626',
            fillOpacity: 1,
            strokeColor: '#ffffff',
            strokeWeight: 2,
            scale: 6,
            rotation: nextHeading,
          });
        }
        const map = mapRef.current;
        if (map && MAP_ID && nextHeading !== null) {
          map.setHeading(nextHeading);
          map.setTilt(55);
          map.panTo(pointAhead(markerPosition, nextHeading, 90));
        } else {
          map?.panTo(markerPosition);
        }
        const routeSteps = routeRef.current?.legs?.[0]?.steps ?? [];
        setCurrentStepIndex((currentIndex) => {
          let nextIndex = currentIndex;
          while (nextIndex < routeSteps.length) {
            const endLocation = routeSteps[nextIndex].endLocation;
            const stepEnd = endLocation ? toPoint(endLocation) : null;
            if (!stepEnd || distanceBetween(position, stepEnd) > 10) break;
            nextIndex += 1;
          }
          return nextIndex;
        });
      },
      (locationError) => {
        console.error('Rider navigation location tracking failed.', locationError);
        setMapError('Live location updates stopped. Check device location services and restart navigation.');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }, [getDirections, getRiderLocation, stopNavigation]);

  useEffect(() => {
    if (activeTab !== 'map') {
      autoStartOnMapEntryRef.current = false;
      return;
    }
    autoStartOnMapEntryRef.current = true;
  }, [activeTab]);

  const selectedOrderIsRoutable = selectedOrder !== null
    && routableOrders.some((order) => order.id === selectedOrder.id);

  useEffect(() => {
    if (
      !autoStartOnMapEntryRef.current
      || activeTab !== 'map'
      || loadingOrders
      || !mapReady
      || !mapRef.current
      || !routeApiRef.current
      || !selectedOrderIsRoutable
      || !destination
    ) return;

    autoStartOnMapEntryRef.current = false;
    void startNavigation();
  }, [activeTab, destination, loadingOrders, mapReady, selectedOrderIsRoutable, startNavigation]);

  const selectOrder = (orderId: number | null) => {
    stopNavigation();
    setSelectedOrderId(orderId);
    setRoute(null);
    routeRef.current = null;
    polylineRef.current?.setMap(null);
    markersRef.current.forEach((marker) => marker.setMap(null));
    markersRef.current = [];
    riderMarkerRef.current = null;
    setCurrentStepIndex(0);
  };

  const leg = route?.legs?.[0];
  const steps = leg?.steps ?? [];
  const activeStep = steps[currentStepIndex];
  const remainingDistance = typeof leg?.distanceMeters === 'number'
    ? Math.max(0, leg.distanceMeters - steps.slice(0, currentStepIndex).reduce(
      (total, step) => total + (step.distanceMeters ?? 0),
      0,
    ))
    : undefined;
  const activeStepEnd = activeStep?.endLocation ? toPoint(activeStep.endLocation) : null;
  const nextTurnDistance = activeStepEnd && riderPosition
    ? distanceAlongPath(riderPosition, activeStepEnd, route?.path)
      ?? distanceBetween(riderPosition, activeStepEnd)
    : activeStep?.distanceMeters;
  const remainingDuration = typeof leg?.durationMillis === 'number'
    && typeof leg.distanceMeters === 'number'
    && leg.distanceMeters > 0
    ? leg.durationMillis * ((remainingDistance ?? leg.distanceMeters) / leg.distanceMeters)
    : leg?.durationMillis;

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-6 text-slate-900 dark:bg-slate-950 dark:text-slate-100 sm:px-6 sm:py-8">
      <div className="mx-auto max-w-6xl">
        {activeTab === 'orders' && !navigationActive && <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <Link href="/rider" className="inline-flex items-center gap-1 text-sm font-medium text-red-600 hover:underline dark:text-red-400">
              <ArrowLeft className="h-4 w-4" /> Rider dashboard
            </Link>
            <h1 className="mt-2 text-2xl font-bold">My scheduled orders</h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Orders assigned to you directly or through your team.</p>
          </div>
          <div className="flex gap-4 text-sm">
            <span><strong className="text-slate-900 dark:text-white">{orders.filter((order) => !order.completed).length}</strong> upcoming</span>
            <span><strong className="text-emerald-600">{orders.filter((order) => order.completed).length}</strong> completed</span>
          </div>
        </header>}

        {activeTab === 'orders' && !navigationActive && <nav className="mb-5 flex border-b border-slate-200 dark:border-slate-800" aria-label="Rider schedule views" role="tablist">
          {([
            ['orders', 'Orders'],
            ['map', 'Map & directions'],
          ] as const).map(([tab, label]) => (
            <button
              key={tab}
              id={`rider-schedule-tab-${tab}`}
              type="button"
              role="tab"
              aria-selected={activeTab === tab}
              aria-controls={`rider-schedule-panel-${tab}`}
              onClick={() => setActiveTab(tab)}
              className={`border-b-2 px-4 py-3 text-sm font-semibold transition ${activeTab === tab
                ? 'border-red-600 text-red-700 dark:text-red-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'}`}
            >
              {tab === 'map' && <RouteIcon className="mr-2 inline h-4 w-4" />}
              {label}
            </button>
          ))}
        </nav>}

        {activeTab === 'orders' && !navigationActive && error && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">{error}</p>}
        {activeTab === 'orders' && !navigationActive && success && <p role="status" className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">{success}</p>}

        {activeTab === 'orders' ? (
          <section id="rider-schedule-panel-orders" role="tabpanel" aria-labelledby="rider-schedule-tab-orders">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-semibold">Assigned orders <span className="font-normal text-slate-500">({visibleOrders.length})</span></h2>
              <div className="flex gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800" role="group" aria-label="Filter orders">
                {([
                  ['upcoming', 'Upcoming'],
                  ['completed', 'Completed'],
                  ['all', 'All'],
                ] as const).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={orderFilter === value}
                    onClick={() => setOrderFilter(value)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold ${orderFilter === value ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white' : 'text-slate-600 dark:text-slate-300'}`}
                  >{label}</button>
                ))}
              </div>
            </div>
            {loadingOrders ? (
              <p className="py-12 text-center text-sm text-slate-500">Loading your orders…</p>
            ) : visibleOrders.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 px-4 py-14 text-center dark:border-slate-700">
                <CalendarDays className="mx-auto h-8 w-8 text-slate-400" />
                <p className="mt-3 font-semibold">No assigned orders here</p>
                <p className="mt-1 text-sm text-slate-500">Try another filter or check back when orders are assigned.</p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-200 border-y border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {visibleOrders.map((order) => (
                  <li key={order.id}>
                    <article className="flex flex-wrap items-start justify-between gap-4 py-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className={`font-semibold ${order.completed ? 'text-slate-500 line-through dark:text-slate-400' : ''}`}>{order.title}</h3>
                          <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${order.completed ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'}`}>
                            {order.completed ? 'Completed' : 'Upcoming'}
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-sm text-slate-600 dark:text-slate-300">
                          <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-4 w-4 text-slate-400" />{formatDay(order.date)}</span>
                          <span className="inline-flex items-center gap-1.5"><Clock3 className="h-4 w-4 text-slate-400" />{order.time.slice(0, 5)}</span>
                          {order.customer && <span>{order.customer}</span>}
                          {order.reference && <span>Ref: {order.reference}</span>}
                        </div>
                        {(order.location || (order.location_latitude !== null && order.location_longitude !== null)) && (
                          <p className="mt-2 flex items-start gap-1.5 text-sm text-slate-600 dark:text-slate-300">
                            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                            {order.location || `${order.location_latitude}, ${order.location_longitude}`}
                          </p>
                        )}
                        {!order.completed && (
                          <form
                            className="mt-3 flex max-w-md flex-wrap items-end gap-2"
                            onSubmit={(event) => {
                              event.preventDefault();
                              void completeJob(order);
                            }}
                          >
                            <label className="min-w-[180px] flex-1 text-xs font-semibold text-slate-600 dark:text-slate-300" htmlFor={`rider-payment-${order.id}`}>
                              Amount paid (KES)
                              <input
                                id={`rider-payment-${order.id}`}
                                type="number"
                                inputMode="decimal"
                                min="0"
                                step="0.01"
                                required
                                value={paymentAmounts[order.id] ?? ''}
                                onChange={(event) => setPaymentAmounts((current) => ({
                                  ...current,
                                  [order.id]: event.target.value,
                                }))}
                                placeholder="0.00"
                                className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                              />
                            </label>
                            <button
                              type="submit"
                              disabled={completingId === order.id}
                              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              {completingId === order.id ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                              Complete job
                            </button>
                          </form>
                        )}
                        {order.completed && order.rider_amount_paid !== null && (
                          <p className="mt-2 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                            Paid: KES {Number(order.rider_amount_paid).toLocaleString()}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {order.phone && <a href={`tel:${order.phone.replace(/[^\d+]/g, '')}`} aria-label={`Call ${order.customer || 'customer'}`} title={`Call ${order.phone}`} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:border-red-300 hover:text-red-600 dark:border-slate-700 dark:text-slate-300"><Phone className="h-4 w-4" /></a>}
                        {!order.completed && <button type="button" onClick={() => { selectOrder(order.id); setActiveTab('map'); }} className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white hover:bg-red-700"><Navigation className="h-4 w-4" />Directions</button>}
                        {order.completed && <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400"><Check className="h-4 w-4" />Done</span>}
                      </div>
                    </article>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : (
          <section id="rider-schedule-panel-map" role="tabpanel" aria-label="Rider map and directions" className="fixed inset-0 z-[60] overflow-hidden bg-slate-100 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
            {!navigationActive && (
              <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center gap-3 p-3 sm:p-4" style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}>
                <button type="button" onClick={() => setActiveTab('orders')} aria-label="Back to scheduled orders" className="pointer-events-auto flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-slate-700 shadow-lg dark:bg-slate-900 dark:text-slate-100">
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <div className="pointer-events-auto flex min-h-12 min-w-0 flex-1 items-center rounded-full bg-white/95 px-4 shadow-lg backdrop-blur dark:bg-slate-900/95">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-widest text-red-600 dark:text-red-400">Rider directions</p>
                    <p className="truncate text-sm font-semibold">{selectedOrder?.title ?? 'Choose an assigned order'}</p>
                  </div>
                </div>
                <button type="button" onClick={() => void recenterMap()} disabled={locating} aria-label="Center map on my location" className="pointer-events-auto flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-slate-700 shadow-lg disabled:opacity-60 dark:bg-slate-900 dark:text-slate-100">
                  {locating ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <Crosshair className="h-5 w-5" />}
                </button>
                <button type="button" onClick={closeMap} aria-label="Close map" className="pointer-events-auto flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-slate-700 shadow-lg dark:bg-slate-900 dark:text-slate-100">
                  <X className="h-5 w-5" />
                </button>
              </div>
            )}
            {mapError && !navigationActive && (
              <p role="alert" className="absolute left-16 right-16 top-16 z-30 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950 shadow-lg dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100" style={{ top: 'max(4.5rem, calc(env(safe-area-inset-top) + 4rem))' }}>
                {mapError}
              </p>
            )}
            <div className="absolute inset-0">
              <div className="h-full w-full">
                <div ref={mapElement} role="application" aria-label="Map showing driving directions to the selected order" className="h-full w-full bg-slate-100 dark:bg-slate-800" />
                {!navigationActive && !mapReady && !mapError && <p className="absolute left-1/2 top-1/2 inline-flex -translate-x-1/2 -translate-y-1/2 items-center gap-2 rounded-full bg-white/95 px-4 py-3 text-sm text-slate-600 shadow-lg dark:bg-slate-900/95 dark:text-slate-300"><LoaderCircle className="h-4 w-4 animate-spin" /> Loading map…</p>}
              </div>
              {navigationActive && route && leg && (
                <>
                  <div className="pointer-events-none absolute inset-x-0 top-0 z-10 p-4" style={{ paddingTop: 'max(1rem, env(safe-area-inset-top))' }}>
                    <div className="pointer-events-auto mx-auto flex max-w-xl items-start gap-3 rounded-2xl bg-slate-950/95 p-4 text-white shadow-xl">
                      <Navigation className="mt-1 h-7 w-7 shrink-0 text-emerald-400" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold uppercase tracking-widest text-emerald-300">
                          {activeStep ? `In ${formatDistance(nextTurnDistance)}` : steps.length ? 'Destination reached' : 'Follow route'}
                        </p>
                        <p className="mt-1 text-xl font-bold leading-tight sm:text-2xl">
                          {activeStep
                            ? stepInstructions(activeStep)
                            : steps.length
                              ? `You’ve arrived at ${selectedOrder?.title ?? 'your destination'}`
                              : 'Continue on the highlighted route'}
                        </p>
                        <p className={`mt-2 text-xs ${locationAccuracy !== null && locationAccuracy <= 10 ? 'text-emerald-300' : 'text-amber-300'}`}>
                          {locationAccuracy === null
                            ? 'GPS accuracy unavailable'
                            : `GPS reported accuracy ±${Math.round(locationAccuracy)} m`}
                        </p>
                      </div>
                      <button type="button" onClick={() => void recenterMap()} aria-label="Center map on my location" disabled={locating || !riderPosition} className="shrink-0 rounded-full bg-white/10 p-2 text-white hover:bg-white/20 disabled:opacity-40">
                        <Crosshair className="h-5 w-5" />
                      </button>
                      <button type="button" onClick={stopNavigation} aria-label="End navigation" className="shrink-0 rounded-full bg-red-600 px-3 py-2 text-sm font-semibold text-white hover:bg-red-700">End</button>
                      <button type="button" onClick={closeMap} aria-label="Close map" className="shrink-0 rounded-full bg-white/10 p-2 text-white hover:bg-white/20">
                        <X className="h-5 w-5" />
                      </button>
                    </div>
                    {mapError && <p role="alert" className="pointer-events-auto mx-auto mt-2 max-w-xl rounded-lg bg-amber-100 px-3 py-2 text-sm text-amber-950 shadow">{mapError}</p>}
                  </div>
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 p-4" style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}>
                    <div className="pointer-events-auto mx-auto flex max-w-xl items-center justify-between gap-4 rounded-2xl bg-white/95 p-4 text-slate-900 shadow-xl backdrop-blur dark:bg-slate-900/95 dark:text-white">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{selectedOrder?.title}</p>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{selectedOrder?.location || selectedOrder?.customer}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-lg font-bold">{formatDistance(remainingDistance)}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{formatDuration(remainingDuration)} remaining</p>
                      </div>
                      {selectedOrder?.phone && (
                        <a
                          href={`tel:${selectedOrder.phone.replace(/[^\d+]/g, '')}`}
                          aria-label={`Call ${selectedOrder.customer || 'customer'}`}
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200"
                        >
                          <Phone className="h-5 w-5" />
                        </a>
                      )}
                    </div>
                  </div>
                </>
              )}
              <aside className={navigationActive ? 'hidden' : 'pointer-events-auto absolute inset-x-0 bottom-0 z-10 max-h-[58dvh] overflow-y-auto rounded-t-3xl border-t border-white/70 bg-white/95 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl backdrop-blur dark:border-slate-700 dark:bg-slate-950/95 lg:bottom-4 lg:left-4 lg:right-auto lg:top-20 lg:max-h-none lg:w-[390px] lg:rounded-3xl lg:border lg:p-5'}>
                {error && <p role="alert" className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">{error}</p>}
                {success && <p role="status" className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">{success}</p>}
                <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                  <p className="mb-3 text-xs font-bold uppercase tracking-widest text-red-600 dark:text-red-400">Your next stop</p>
                  <label htmlFor="rider-route-order" className="mb-2 block text-sm font-semibold">Choose an assigned order</label>
                  <select
                    id="rider-route-order"
                    value={selectedOrderId ?? ''}
                    onChange={(event) => selectOrder(Number(event.target.value) || null)}
                    disabled={loadingOrders || routableOrders.length === 0}
                    className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950"
                  >
                    {routableOrders.length === 0 ? <option value="">No upcoming orders</option> : routableOrders.map((order) => (
                      <option key={order.id} value={order.id}>{formatDay(order.date)} · {order.time.slice(0, 5)} · {order.title}</option>
                    ))}
                  </select>
                  {selectedOrder && (
                    <div className="mt-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-950">
                      <p className="font-semibold">{selectedOrder.title}</p>
                      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{selectedOrder.location || (selectedOrder.location_latitude !== null ? 'Customer map pin' : 'No address saved')}</p>
                      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{formatDay(selectedOrder.date)} · {selectedOrder.time.slice(0, 5)}{selectedOrder.customer ? ` · ${selectedOrder.customer}` : ''}</p>
                      {selectedOrder.phone && <a href={`tel:${selectedOrder.phone.replace(/[^\d+]/g, '')}`} className="mt-2 inline-flex min-h-9 items-center gap-2 text-sm font-semibold text-blue-700 dark:text-blue-300"><Phone className="h-4 w-4" /> Call customer</a>}
                      {!selectedOrder.completed ? (
                        <form
                          className="mt-3"
                          onSubmit={(event) => {
                            event.preventDefault();
                            void completeJob(selectedOrder);
                          }}
                        >
                          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300" htmlFor={`rider-map-payment-${selectedOrder.id}`}>
                            Amount paid (KES)
                            <input
                              id={`rider-map-payment-${selectedOrder.id}`}
                              type="number"
                              inputMode="decimal"
                              min="0"
                              step="0.01"
                              required
                              value={paymentAmounts[selectedOrder.id] ?? ''}
                              onChange={(event) => setPaymentAmounts((current) => ({
                                ...current,
                                [selectedOrder.id]: event.target.value,
                              }))}
                              placeholder="0.00"
                              className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            />
                          </label>
                          <button
                            type="submit"
                            disabled={completingId === selectedOrder.id}
                            className="mt-2 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            {completingId === selectedOrder.id ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                            Complete job
                          </button>
                        </form>
                      ) : selectedOrder.rider_amount_paid !== null && (
                        <p className="mt-3 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                          Paid: KES {Number(selectedOrder.rider_amount_paid).toLocaleString()}
                        </p>
                      )}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => void startNavigation()}
                    disabled={!mapReady || !destination || !selectedOrder || calculating || locating}
                    className="mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {calculating || locating ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Navigation className="h-4 w-4" />}
                    {locating ? 'Finding your location…' : calculating ? 'Calculating route…' : 'Start navigation'}
                  </button>
                  <button type="button" onClick={() => void getRiderLocation()} disabled={locating} className="mt-2 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
                    <Crosshair className="h-4 w-4" /> {riderPosition ? 'Refresh my location' : 'Use my location'}
                  </button>
                  {!riderPosition && <p className="mt-2 text-xs text-slate-500">Allow location access when prompted to start navigation.</p>}
                  {selectedOrder && !destination && <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">This order needs an address or customer location pin before it can be routed.</p>}
                </section>

                {route && leg && (
                  <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                    <h3 className="font-semibold">{selectedOrder?.title}</h3>
                    <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold">
                      <span className="inline-flex items-center gap-1.5"><Navigation className="h-4 w-4 text-red-600" />{formatDistance(leg.distanceMeters)}</span>
                      <span className="inline-flex items-center gap-1.5"><Clock3 className="h-4 w-4 text-red-600" />{formatDuration(leg.durationMillis)}</span>
                    </div>
                    {navigationActive && (
                      <div className="mt-4 rounded-lg bg-red-50 p-3 dark:bg-red-950/30">
                        <p className="text-xs font-bold uppercase tracking-wide text-red-700 dark:text-red-300">
                          {activeStep ? 'Next instruction' : steps.length ? 'You have arrived' : 'Route active'}
                        </p>
                        <p className="mt-1 font-semibold text-slate-900 dark:text-white">
                          {activeStep
                            ? stepInstructions(activeStep)
                            : steps.length
                              ? `You’ve reached ${selectedOrder?.title ?? 'your destination'}.`
                              : 'Follow the highlighted route on the map.'}
                        </p>
                        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                          {activeStep && typeof activeStep.distanceMeters === 'number'
                            ? `${formatDistance(activeStep.distanceMeters)} · `
                            : ''}{formatDistance(remainingDistance)} remaining
                        </p>
                      </div>
                    )}
                    {leg.steps?.length ? (
                      <ol className="mt-4 max-h-72 space-y-3 overflow-y-auto border-l border-slate-200 pl-4 dark:border-slate-700">
                        {leg.steps.map((step, index) => (
                          <li key={`${selectedOrder?.id}-${index}`} aria-current={navigationActive && index === currentStepIndex ? 'step' : undefined} className={`relative text-sm ${navigationActive && index === currentStepIndex ? 'font-semibold text-red-700 dark:text-red-300' : 'text-slate-700 dark:text-slate-200'}`}>
                            <span className={`absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full border-2 border-white dark:border-slate-900 ${navigationActive && index === currentStepIndex ? 'bg-red-600' : 'bg-slate-400'}`} />
                            <span>{stepInstructions(step)}</span>
                            {typeof step.distanceMeters === 'number' && <span className="ml-1 whitespace-nowrap text-xs text-slate-500">{formatDistance(step.distanceMeters)}</span>}
                          </li>
                        ))}
                      </ol>
                    ) : <p className="mt-3 text-sm text-slate-500">Turn-by-turn steps are unavailable for this route.</p>}
                  </section>
                )}
                {loadingOrders && <p className="text-sm text-slate-500">Loading assigned orders…</p>}
              </aside>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

export default function RiderSchedulePage() {
  return (
    <RouteGuard requireRider>
      <RiderScheduleContent />
    </RouteGuard>
  );
}