'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import RouteGuard from '@/components/RouteGuard';
import { client } from '@/lib/api/client';
import {
  ArrowLeft,
  CalendarDays,
  Clock3,
  ExternalLink,
  LoaderCircle,
  MapPin,
  Navigation,
  Route as RouteIcon,
} from 'lucide-react';
import Link from 'next/link';

const API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
const START_ADDRESS = 'W22F+89H, Juja, Kenya';
const START_POSITION = { lat: -1.1, lng: 37.014 };
const MAX_ROUTE_STOPS = 25;

type ScheduleEntry = {
  id: number;
  title: string;
  customer: string;
  phone: string;
  building: string;
  street: string;
  location: string;
  location_latitude: number | null;
  location_longitude: number | null;
  date: string;
  time: string;
  completed: boolean;
  assigned_staff: number[];
  assigned_teams: number[];
};

type ScheduleStaffOption = { id: number; name: string };
type ScheduleTeamOption = { id: number; name: string };
type AssignmentGroup = { key: string; label: string; color: string };

type RouteStop = ScheduleEntry & {
  waypoint: { location: Point | string };
};

type Point = { lat: number; lng: number };
type GoogleLatLng = {
  lat: (() => number) | number;
  lng: (() => number) | number;
};
type GoogleBounds = {
  extend: (point: Point) => void;
};
type GoogleMap = {
  fitBounds: (bounds: GoogleBounds, padding?: number) => void;
};
type GooglePolyline = {
  setMap: (map: GoogleMap | null) => void;
};
type GoogleMapsEventListener = { remove: () => void };
type GoogleGeocoder = {
  geocode: (request: { address: string; region?: string }) => Promise<{
    results: Array<{ geometry: { location: GoogleLatLng } }>;
  }>;
};
type GoogleMarker = {
  setMap: (map: GoogleMap | null) => void;
  addListener: (
    event: 'click' | 'mouseover' | 'mouseout',
    callback: () => void,
  ) => GoogleMapsEventListener;
};
type GoogleInfoWindow = {
  setContent: (content: HTMLElement) => void;
  open: (options: { map: GoogleMap; anchor: GoogleMarker }) => void;
  close: () => void;
};
type GoogleRouteStep = {
  instructions?: string;
  distanceMeters?: number;
};
type GoogleRouteLeg = {
  startLocation?: GoogleLatLng;
  endLocation?: GoogleLatLng;
  durationMillis?: number;
  distanceMeters?: number;
  steps?: GoogleRouteStep[];
  path?: GoogleLatLng[];
};
type GoogleRoute = {
  path?: GoogleLatLng[];
  durationMillis?: number;
  distanceMeters?: number;
  optimizedIntermediateWaypointIndices?: number[];
  legs?: GoogleRouteLeg[];
};
type GoogleRoutesLibrary = {
  Route: {
    computeRoutes: (request: {
      origin: string;
      destination: string;
      intermediates: Array<{ location: Point | string }>;
      travelMode: 'DRIVING';
      routingPreference: 'TRAFFIC_AWARE';
      optimizeWaypointOrder: true;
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
    icon?: {
      path: string | number;
      fillColor: string;
      fillOpacity: number;
      strokeColor: string;
      strokeWeight: number;
      scale: number;
    };
  }) => GoogleMarker;
  Geocoder: new () => GoogleGeocoder;
  InfoWindow: new () => GoogleInfoWindow;
  SymbolPath: { CIRCLE: string | number };
  LatLngBounds: new () => GoogleBounds;
  importLibrary: (library: 'maps' | 'routes') => Promise<unknown>;
};
type GoogleNamespace = { maps?: GoogleMapsApi };

const ASSIGNMENT_COLORS = [
  '#2563eb',
  '#059669',
  '#d97706',
  '#db2777',
  '#0891b2',
  '#7c3aed',
  '#65a30d',
  '#e11d48',
];
const UNASSIGNED_COLOR = '#64748b';

function getLocalDate() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function toPoint(value: GoogleLatLng): Point | null {
  const lat = typeof value.lat === 'function' ? value.lat() : value.lat;
  const lng = typeof value.lng === 'function' ? value.lng() : value.lng;
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

function isScheduleEntry(value: unknown): value is ScheduleEntry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.id === 'number' &&
    typeof entry.title === 'string' &&
    typeof entry.customer === 'string' &&
    typeof entry.phone === 'string' &&
    typeof entry.building === 'string' &&
    typeof entry.street === 'string' &&
    typeof entry.location === 'string' &&
    (typeof entry.location_latitude === 'number' || entry.location_latitude === null) &&
    (typeof entry.location_longitude === 'number' || entry.location_longitude === null) &&
    typeof entry.date === 'string' &&
    typeof entry.time === 'string' &&
    typeof entry.completed === 'boolean' &&
    Array.isArray(entry.assigned_staff) &&
    entry.assigned_staff.every((id) => typeof id === 'number') &&
    Array.isArray(entry.assigned_teams) &&
    entry.assigned_teams.every((id) => typeof id === 'number')
  );
}

function isScheduleStaffOption(value: unknown): value is ScheduleStaffOption {
  if (!value || typeof value !== 'object') return false;
  const staff = value as Record<string, unknown>;
  return typeof staff.id === 'number' && typeof staff.name === 'string';
}

function isScheduleTeamOption(value: unknown): value is ScheduleTeamOption {
  if (!value || typeof value !== 'object') return false;
  const team = value as Record<string, unknown>;
  return typeof team.id === 'number' && typeof team.name === 'string';
}

function getAssignmentKey(entry: ScheduleEntry): string {
  if (entry.assigned_teams.length) return `team:${[...entry.assigned_teams].sort((a, b) => a - b)[0]}`;
  if (entry.assigned_staff.length) return `staff:${[...entry.assigned_staff].sort((a, b) => a - b)[0]}`;
  return 'unassigned';
}

function getAssignmentGroupLabel(
  entry: ScheduleEntry,
  staffOptions: ScheduleStaffOption[],
  teams: ScheduleTeamOption[],
): string {
  if (entry.assigned_teams.length) {
    const teamId = [...entry.assigned_teams].sort((a, b) => a - b)[0];
    return teams.find((team) => team.id === teamId)?.name ?? `Team ${teamId}`;
  }
  if (entry.assigned_staff.length) {
    const staffId = [...entry.assigned_staff].sort((a, b) => a - b)[0];
    return staffOptions.find((staff) => staff.id === staffId)?.name ?? `Staff ${staffId}`;
  }
  return 'Unassigned';
}

function getAssignedNames(
  entry: ScheduleEntry,
  staffOptions: ScheduleStaffOption[],
  teams: ScheduleTeamOption[],
): string {
  const names = [
    ...entry.assigned_teams.map((id) => teams.find((team) => team.id === id)?.name ?? `Team ${id}`),
    ...entry.assigned_staff.map((id) => staffOptions.find((staff) => staff.id === id)?.name ?? `Staff ${id}`),
  ];
  return names.length ? names.join(', ') : 'Unassigned';
}

function createOrderInfoContent(
  entry: ScheduleEntry,
  assignmentLabel: string,
): HTMLElement {
  const content = document.createElement('div');
  content.style.maxWidth = '280px';
  content.style.padding = '4px';

  const title = document.createElement('strong');
  title.textContent = entry.title;
  title.style.display = 'block';
  title.style.marginBottom = '6px';
  content.append(title);

  const details = [
    entry.customer && `Customer: ${entry.customer}`,
    entry.phone && `Phone: ${entry.phone}`,
    `Scheduled: ${entry.time.slice(0, 5)}`,
    [entry.building, entry.street].filter(Boolean).join(', ') || entry.location,
    `Assigned to: ${assignmentLabel}`,
    entry.completed ? 'Status: Completed' : 'Status: Pending',
  ].filter(Boolean);
  details.forEach((detail) => {
    const line = document.createElement('div');
    line.textContent = detail;
    content.append(line);
  });
  return content;
}

function createOrderMarker(
  map: GoogleMap,
  mapsApi: GoogleMapsApi,
  infoWindow: GoogleInfoWindow,
  entry: ScheduleEntry,
  position: Point,
  label: string,
  color: string,
  assignmentLabel: string,
) {
  const marker = new mapsApi.Marker({
    map,
    position,
    title: `${entry.title} · ${entry.customer || 'Customer not named'} · ${assignmentLabel}`,
    label: entry.completed ? '✓' : label,
    icon: {
      path: mapsApi.SymbolPath.CIRCLE,
      fillColor: color,
      fillOpacity: entry.completed ? 0.65 : 1,
      strokeColor: '#ffffff',
      strokeWeight: 2,
      scale: 9,
    },
  });
  const content = createOrderInfoContent(entry, assignmentLabel);
  const openInfoWindow = () => {
    infoWindow.setContent(content);
    infoWindow.open({ map, anchor: marker });
  };
  const closeInfoWindow = () => infoWindow.close();
  return {
    marker,
    listeners: [
      marker.addListener('mouseover', openInfoWindow),
      marker.addListener('click', openInfoWindow),
      marker.addListener('mouseout', closeInfoWindow),
    ],
  };
}

function formatDuration(milliseconds?: number) {
  if (typeof milliseconds !== 'number' || !Number.isFinite(milliseconds)) return '—';
  const minutes = Math.round(milliseconds / 60000);
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours} hr ${minutes % 60} min` : `${minutes} min`;
}

function formatDistance(meters?: number) {
  if (typeof meters !== 'number' || !Number.isFinite(meters)) return '—';
  return meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${Math.round(meters)} m`;
}

function formatDay(date: string) {
  const [year, month, day] = date.split('-').map(Number);
  return new Intl.DateTimeFormat('en-KE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(year, month - 1, day));
}

function RouteMapPageContent() {
  const mapElement = useRef<HTMLDivElement>(null);
  const mapRef = useRef<GoogleMap | null>(null);
  const mapsApiRef = useRef<GoogleMapsApi | null>(null);
  const routeApiRef = useRef<GoogleRoutesLibrary['Route'] | null>(null);
  const markersRef = useRef<GoogleMarker[]>([]);
  const routePolylinesRef = useRef<GooglePolyline[]>([]);
  const routeMarkersRef = useRef<GoogleMarker[]>([]);
  const markerListenersRef = useRef<GoogleMapsEventListener[]>([]);
  const infoWindowRef = useRef<GoogleInfoWindow | null>(null);
  const [staffOptions, setStaffOptions] = useState<ScheduleStaffOption[]>([]);
  const [teams, setTeams] = useState<ScheduleTeamOption[]>([]);
  const [entries, setEntries] = useState<ScheduleEntry[]>([]);
  const [selectedDate, setSelectedDate] = useState(getLocalDate);
  const [loadingEntries, setLoadingEntries] = useState(true);
  const [mapReady, setMapReady] = useState(false);
  const [calculating, setCalculating] = useState(false);
  const [error, setError] = useState('');
  const [mapError, setMapError] = useState('');
  const [route, setRoute] = useState<GoogleRoute | null>(null);
  const [orderedStops, setOrderedStops] = useState<RouteStop[]>([]);
  const autoOptimizeStartedRef = useRef(false);

  const clearRouteDrawing = useCallback(() => {
    routePolylinesRef.current.forEach((polyline) => polyline.setMap(null));
    routePolylinesRef.current = [];
    routeMarkersRef.current.forEach((marker) => marker.setMap(null));
    routeMarkersRef.current = [];
    infoWindowRef.current?.close();
  }, []);

  useEffect(() => {
    const dateParam = new URLSearchParams(window.location.search).get('date');
    if (dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
      setSelectedDate(dateParam);
    }
  }, []);

  useEffect(() => {
    autoOptimizeStartedRef.current = false;
  }, [selectedDate]);

  useEffect(() => {
    let active = true;
    Promise.all([
      client.get('/orders/scheduled/'),
      client.get('/orders/scheduled/assignees/'),
      client.get('/orders/scheduled/teams/'),
    ])
      .then(([payload, staffPayload, teamPayload]: [unknown, unknown, unknown]) => {
        if (!Array.isArray(payload) || !payload.every(isScheduleEntry)) {
          throw new Error('The schedule API returned invalid entries.');
        }
        if (
          !Array.isArray(staffPayload)
          || !staffPayload.every(isScheduleStaffOption)
          || !Array.isArray(teamPayload)
          || !teamPayload.every(isScheduleTeamOption)
        ) {
          throw new Error('The schedule assignment API returned invalid entries.');
        }
        if (!active) return;
        setEntries(payload);
        setStaffOptions(staffPayload);
        setTeams(teamPayload);
      })
      .catch((loadError: unknown) => {
        console.error('Unable to load scheduled orders for route planning.', loadError);
        if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load scheduled orders.');
      })
      .finally(() => {
        if (active) setLoadingEntries(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!API_KEY || !mapElement.current) {
      if (!API_KEY) setMapError('Google Maps is not configured. Set NEXT_PUBLIC_GOOGLE_MAPS_API_KEY.');
      return;
    }

    let active = true;
    let script: HTMLScriptElement | null = null;
    const google = Reflect.get(window, 'google') as GoogleNamespace | undefined;
    const existingMaps = google?.maps;

    const initialize = async (mapsApi: GoogleMapsApi) => {
      const [mapsLibrary, routesLibrary] = await Promise.all([
        mapsApi.importLibrary('maps'),
        mapsApi.importLibrary('routes'),
      ]);
      if (!active || !mapElement.current) return;

      const { Map } = mapsLibrary as { Map: GoogleMapsApi['Map'] };
      const { Route } = routesLibrary as GoogleRoutesLibrary;
      const map = new Map(mapElement.current, {
        center: START_POSITION,
        zoom: 11,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: true,
      });
      mapRef.current = map;
      mapsApiRef.current = mapsApi;
      routeApiRef.current = Route;
      infoWindowRef.current = new mapsApi.InfoWindow();
      setMapReady(true);
    };

    const loadMap = () => {
      const loadedMaps = (Reflect.get(window, 'google') as GoogleNamespace | undefined)?.maps;
      if (loadedMaps) {
        void initialize(loadedMaps).catch((loadError: unknown) => {
          console.error('Unable to initialize route map libraries.', loadError);
          if (active) setMapError('Google Maps route planning could not be initialized.');
        });
        return;
      }

      const callbackName = '__wildwashScheduleMapReady';
      const callback = () => {
        Reflect.deleteProperty(window, callbackName);
        if (!active) return;
        const mapsApi = (Reflect.get(window, 'google') as GoogleNamespace | undefined)?.maps;
        if (!mapsApi) {
          if (active) setMapError('Google Maps loaded without the route planning library.');
          return;
        }
        void initialize(mapsApi).catch((loadError: unknown) => {
          console.error('Unable to initialize route map libraries.', loadError);
          if (active) setMapError('Google Maps route planning could not be initialized.');
        });
      };
      Reflect.set(window, callbackName, callback);
      script = document.createElement('script');
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(API_KEY)}&loading=async&callback=${callbackName}`;
      script.async = true;
      script.onerror = () => {
        Reflect.deleteProperty(window, callbackName);
        if (active) setMapError('Unable to load Google Maps. Check the API key and Maps Routes API settings.');
      };
      document.head.appendChild(script);
    };

    if (existingMaps) {
      void initialize(existingMaps).catch((loadError: unknown) => {
        console.error('Unable to initialize route map libraries.', loadError);
        if (active) setMapError('Google Maps route planning could not be initialized.');
      });
    } else {
      loadMap();
    }

    return () => {
      active = false;
      script?.remove();
      Reflect.deleteProperty(window, '__wildwashScheduleMapReady');
      clearRouteDrawing();
      markersRef.current.forEach((marker) => marker.setMap(null));
      markersRef.current = [];
      markerListenersRef.current.forEach((listener) => listener.remove());
      markerListenersRef.current = [];
      infoWindowRef.current?.close();
      infoWindowRef.current = null;
      mapRef.current = null;
    };
  }, [clearRouteDrawing]);

  const dayEntries = useMemo(
    () => entries.filter((entry) => entry.date === selectedDate),
    [entries, selectedDate],
  );
  const assignmentGroups = useMemo<AssignmentGroup[]>(() => {
    const groups = new Map<string, string>();
    dayEntries.forEach((entry) => {
      groups.set(
        getAssignmentKey(entry),
        getAssignmentGroupLabel(entry, staffOptions, teams),
      );
    });
    let colorIndex = 0;
    return [...groups.entries()]
      .sort((left, right) => left[1].localeCompare(right[1]))
      .map(([key, label]) => ({
        key,
        label,
        color: key === 'unassigned'
          ? UNASSIGNED_COLOR
          : ASSIGNMENT_COLORS[colorIndex++ % ASSIGNMENT_COLORS.length],
      }));
  }, [dayEntries, staffOptions, teams]);
  const assignmentColorMap = useMemo(
    () => new Map(assignmentGroups.map(({ key, color }) => [key, color])),
    [assignmentGroups],
  );
  useEffect(() => {
    const map = mapRef.current;
    const mapsApi = mapsApiRef.current;
    const infoWindow = infoWindowRef.current;
    if (!mapReady || !map || !mapsApi || !infoWindow) return;

    markersRef.current.forEach((marker) => marker.setMap(null));
    markersRef.current = [];
    markerListenersRef.current.forEach((listener) => listener.remove());
    markerListenersRef.current = [];
    infoWindow.close();

    const bounds = new mapsApi.LatLngBounds();
    let hasPinnedEntries = false;
    const addressOnlyEntries: Array<{ entry: ScheduleEntry; index: number }> = [];
    dayEntries.forEach((entry, index) => {
      if (entry.location_latitude === null || entry.location_longitude === null) {
        if (entry.location.trim()) addressOnlyEntries.push({ entry, index });
        return;
      }
      const position = { lat: entry.location_latitude, lng: entry.location_longitude };
      const assignmentKey = getAssignmentKey(entry);
      const assignmentLabel = getAssignedNames(entry, staffOptions, teams);
      const { marker, listeners } = createOrderMarker(
        map,
        mapsApi,
        infoWindow,
        entry,
        position,
        String(index + 1),
        assignmentColorMap.get(assignmentKey) ?? UNASSIGNED_COLOR,
        assignmentLabel,
      );
      markersRef.current.push(marker);
      markerListenersRef.current.push(...listeners);
      bounds.extend(position);
      hasPinnedEntries = true;
    });

    if (hasPinnedEntries) map.fitBounds(bounds, 48);

    let active = true;
    if (addressOnlyEntries.length) {
      const geocoder = new mapsApi.Geocoder();
      void Promise.all(addressOnlyEntries.map(async ({ entry, index }) => {
        try {
          const result = await geocoder.geocode({ address: entry.location, region: 'KE' });
          const position = result.results[0]?.geometry.location;
          const point = position ? toPoint(position) : null;
          return point ? { entry, index, point } : null;
        } catch {
          return null;
        }
      })).then((geocodedEntries) => {
        if (!active) return;
        let hasGeocodedEntries = false;
        geocodedEntries.forEach((geocoded) => {
          if (!geocoded) return;
          const assignmentKey = getAssignmentKey(geocoded.entry);
          const assignmentLabel = getAssignedNames(geocoded.entry, staffOptions, teams);
          const { marker, listeners } = createOrderMarker(
            map,
            mapsApi,
            infoWindow,
            geocoded.entry,
            geocoded.point,
            String(geocoded.index + 1),
            assignmentColorMap.get(assignmentKey) ?? UNASSIGNED_COLOR,
            assignmentLabel,
          );
          markersRef.current.push(marker);
          markerListenersRef.current.push(...listeners);
          bounds.extend(geocoded.point);
          hasGeocodedEntries = true;
        });
        if (hasGeocodedEntries) map.fitBounds(bounds, 48);
      });
    }

    return () => {
      active = false;
      markersRef.current.forEach((marker) => marker.setMap(null));
      markersRef.current = [];
      markerListenersRef.current.forEach((listener) => listener.remove());
      markerListenersRef.current = [];
      infoWindow.close();
    };
  }, [assignmentColorMap, dayEntries, mapReady, staffOptions, teams]);
  const pendingEntries = useMemo(
    () => dayEntries.filter((entry) => !entry.completed),
    [dayEntries],
  );
  const completedEntries = useMemo(
    () => dayEntries.filter((entry) => entry.completed),
    [dayEntries],
  );
  const completedCount = dayEntries.length - pendingEntries.length;
  const routableStops = useMemo<RouteStop[]>(
    () => pendingEntries.reduce<RouteStop[]>((stops, entry) => {
      if (entry.location_latitude !== null && entry.location_longitude !== null) {
        stops.push({
          ...entry,
          waypoint: {
            location: {
              lat: entry.location_latitude,
              lng: entry.location_longitude,
            },
          },
        });
        return stops;
      }
      if (entry.location.trim()) {
        stops.push({ ...entry, waypoint: { location: entry.location.trim() } });
      }
      return stops;
    }, []),
    [pendingEntries],
  );
  const missingLocationEntries = pendingEntries.filter((entry) => !entry.location.trim());

  const optimizeRoute = useCallback(async () => {
    if (!routeApiRef.current || !mapRef.current || calculating) return;
    if (routableStops.length === 0) {
      setError('There are no pending orders with a location to route for this day.');
      return;
    }
    if (routableStops.length > MAX_ROUTE_STOPS) {
      setError(`Google Maps can optimize up to ${MAX_ROUTE_STOPS} stops at a time. Split this day into smaller routes.`);
      return;
    }

    setCalculating(true);
    setError('');
    setRoute(null);
    setOrderedStops([]);
    clearRouteDrawing();

    try {
      const { routes } = await routeApiRef.current.computeRoutes({
        origin: START_ADDRESS,
        destination: START_ADDRESS,
        intermediates: routableStops.map(({ waypoint }) => waypoint),
        travelMode: 'DRIVING',
        routingPreference: 'TRAFFIC_AWARE',
        optimizeWaypointOrder: true,
        fields: [
          'path',
          'optimizedIntermediateWaypointIndices',
          'durationMillis',
          'distanceMeters',
          'legs',
        ],
      });
      const calculatedRoute = routes?.[0];
      const indices = calculatedRoute?.optimizedIntermediateWaypointIndices;
      if (!calculatedRoute?.path?.length || !indices || indices.length !== routableStops.length) {
        throw new Error('Google Maps did not return a complete optimized route.');
      }

      const stops = indices.map((index) => routableStops[index]);
      if (stops.some((stop) => !stop)) {
        throw new Error('Google Maps returned an invalid stop order. Please try again.');
      }

      const map = mapRef.current;
      const mapsApi = mapsApiRef.current;
      if (!map || !mapsApi) return;

      const path = calculatedRoute.path.flatMap((point) => {
        const normalizedPoint = toPoint(point);
        return normalizedPoint ? [normalizedPoint] : [];
      });
      if (path.length < 2) {
        throw new Error('Google Maps returned an invalid route path. Please try again.');
      }
      const bounds = new mapsApi.LatLngBounds();
      path.forEach((point) => bounds.extend(point));
      let hasLegPath = false;
      calculatedRoute.legs?.forEach((leg, index) => {
        const legPath = leg.path?.flatMap((point) => {
          const normalizedPoint = toPoint(point);
          return normalizedPoint ? [normalizedPoint] : [];
        });
        if (!legPath || legPath.length < 2) return;
        const assignedStop = index < stops.length ? stops[index] : null;
        const color = assignedStop
          ? assignmentColorMap.get(getAssignmentKey(assignedStop)) ?? UNASSIGNED_COLOR
          : '#475569';
        routePolylinesRef.current.push(new mapsApi.Polyline({
          map,
          path: legPath,
          strokeColor: color,
          strokeOpacity: 0.9,
          strokeWeight: 5,
        }));
        hasLegPath = true;
      });
      if (!hasLegPath) {
        routePolylinesRef.current.push(new mapsApi.Polyline({
          map,
          path,
          strokeColor: '#dc2626',
          strokeOpacity: 0.9,
          strokeWeight: 5,
        }));
      }

      const startMarker = new mapsApi.Marker({
        map,
        position: path[0],
        title: 'Start and return: W22F+89H, Juja',
        label: 'S',
        icon: {
          path: mapsApi.SymbolPath.CIRCLE,
          fillColor: '#334155',
          fillOpacity: 1,
          strokeColor: '#ffffff',
          strokeWeight: 2,
          scale: 9,
        },
      });
      routeMarkersRef.current.push(startMarker);
      map.fitBounds(bounds, 48);
      setRoute(calculatedRoute);
      setOrderedStops(stops);
    } catch (routeError) {
      console.error('Unable to optimize scheduled order route.', routeError);
      setError(routeError instanceof Error
        ? routeError.message
        : 'Unable to calculate this route. Check that Google Routes API is enabled.');
    } finally {
      setCalculating(false);
    }
  }, [assignmentColorMap, calculating, clearRouteDrawing, routableStops, staffOptions, teams]);

  useEffect(() => {
    if (
      !mapReady
      || loadingEntries
      || calculating
      || routableStops.length === 0
      || route
      || autoOptimizeStartedRef.current
    ) return;
    autoOptimizeStartedRef.current = true;
    void optimizeRoute();
  }, [calculating, loadingEntries, mapReady, optimizeRoute, route, routableStops.length]);

  const googleMapsDirectionsUrl = useMemo(() => {
    if (!orderedStops.length || orderedStops.length > 9) return null;
    const waypointValue = (stop: RouteStop) =>
      stop.location_latitude !== null && stop.location_longitude !== null
        ? `${stop.location_latitude},${stop.location_longitude}`
        : stop.location;
    const params = new URLSearchParams({
      api: '1',
      origin: START_ADDRESS,
      destination: START_ADDRESS,
      travelmode: 'driving',
      waypoints: orderedStops.map(waypointValue).join('|'),
    });
    return `https://www.google.com/maps/dir/?${params.toString()}`;
  }, [orderedStops]);

  const summaryLegs = route?.legs ?? [];
  const totalDuration = formatDuration(route?.durationMillis);
  const totalDistance = formatDistance(route?.distanceMeters);

  return (
    <div className="min-h-screen bg-slate-50 px-3 py-5 text-slate-900 dark:bg-slate-950 dark:text-slate-100 sm:px-6 sm:py-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link href="/schedule" className="inline-flex items-center gap-1 text-sm font-medium text-red-600 hover:underline">
              <ArrowLeft className="h-4 w-4" />
              Back to schedule
            </Link>
            <h1 className="mt-2 text-2xl font-bold sm:text-3xl">Daily route planner</h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Optimize driving order from and back to {START_ADDRESS}.
            </p>
          </div>
          <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <CalendarDays className="h-4 w-4 text-slate-500" />
            <span className="sr-only">Route date</span>
            <input
              type="date"
              value={selectedDate}
              onChange={(event) => {
                setSelectedDate(event.target.value);
                autoOptimizeStartedRef.current = false;
                setRoute(null);
                setOrderedStops([]);
                clearRouteDrawing();
              }}
              className="bg-transparent text-sm outline-none"
            />
          </label>
        </div>

        {error && (
          <p role="alert" className="mb-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </p>
        )}
        {mapError && (
          <p role="alert" className="mb-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {mapError}
          </p>
        )}

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(320px,0.8fr)]">
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
              <div>
                <h2 className="font-semibold">{formatDay(selectedDate)}</h2>
                <p className="text-xs text-slate-500">
                  {pendingEntries.length} pending · {completedCount} completed
                </p>
              </div>
              <button
                type="button"
                onClick={() => void optimizeRoute()}
                disabled={!mapReady || loadingEntries || calculating || routableStops.length === 0}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {calculating ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <RouteIcon className="h-4 w-4" />}
                {calculating ? 'Finding best route…' : route ? 'Recalculate route' : 'Optimize route'}
              </button>
            </div>
            {route && (
              <div className="flex gap-5 border-b border-slate-100 px-4 py-2 text-sm dark:border-slate-800">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <Clock3 className="h-4 w-4 text-red-600" /> {totalDuration}
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <Navigation className="h-4 w-4 text-red-600" /> {totalDistance}
                </span>
                <span className="text-slate-500">Traffic-aware driving estimate</span>
              </div>
            )}
            <div
              ref={mapElement}
              className="h-[55vh] min-h-[360px] w-full bg-slate-100 sm:h-[65vh] lg:h-[calc(100vh-250px)]"
              aria-label="Map showing the optimized scheduled order route"
              role="application"
            />
            {!route && mapReady && !loadingEntries && pendingEntries.length === 0 && (
              <p className="border-t border-slate-100 px-4 py-3 text-sm text-slate-600 dark:border-slate-800 dark:text-slate-300">
                No pending orders scheduled for this day.
              </p>
            )}
          </section>

          <aside className="space-y-4">
            {assignmentGroups.length > 0 && (
              <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <h2 className="font-semibold">Assignments for this day</h2>
                <ul className="mt-3 space-y-2">
                  {assignmentGroups.map((group) => {
                    const groupEntries = dayEntries.filter((entry) => getAssignmentKey(entry) === group.key);
                    const groupCompleted = groupEntries.filter((entry) => entry.completed).length;
                    return (
                      <li key={group.key} className="flex items-center justify-between gap-3 text-sm">
                        <span className="flex min-w-0 items-center gap-2">
                          <span
                            aria-hidden="true"
                            className="h-3 w-3 shrink-0 rounded-full"
                            style={{ backgroundColor: group.color }}
                          />
                          <span className="truncate font-medium">{group.label}</span>
                        </span>
                        <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">
                          {groupEntries.length} jobs · {groupCompleted} done
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h2 className="font-semibold">Route stops</h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Stops are reordered to reduce driving time. Orders are visited once, then the route returns to Juja.
              </p>
              {loadingEntries ? (
                <p className="mt-4 flex items-center gap-2 text-sm text-slate-500">
                  <LoaderCircle className="h-4 w-4 animate-spin" /> Loading scheduled orders…
                </p>
              ) : pendingEntries.length === 0 ? (
                <p className="mt-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  No pending orders for this day.
                </p>
              ) : routableStops.length === 0 ? (
                <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                  Add an address or customer map pin to the scheduled orders before routing.
                </p>
              ) : (
                <ol className="mt-3 space-y-2">
                  {route && (
                    <li className="flex items-start gap-3 rounded-lg bg-slate-50 p-2.5 text-sm dark:bg-slate-800">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-700 text-xs font-bold text-white">S</span>
                      <span>
                        <span className="block font-semibold">Start: W22F+89H, Juja</span>
                        <span className="text-xs text-slate-500">Starting point</span>
                      </span>
                    </li>
                  )}
                  {(route ? orderedStops : routableStops).map((stop, index) => {
                    const leg = summaryLegs[index];
                    const assignmentKey = getAssignmentKey(stop);
                    const assignmentLabel = getAssignedNames(stop, staffOptions, teams);
                    return (
                      <li key={stop.id} className="rounded-lg border border-slate-100 p-2.5 dark:border-slate-800">
                        <div className="flex items-start gap-3">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-red-600 text-xs font-bold text-white">
                            {index + 1}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold">{stop.title}</span>
                            <span className="block truncate text-xs text-slate-500">
                              {[stop.customer, stop.location].filter(Boolean).join(' · ') || 'Customer location pin'}
                            </span>
                            <span className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium">
                              <span
                                aria-hidden="true"
                                className="h-2.5 w-2.5 rounded-full"
                                style={{ backgroundColor: assignmentColorMap.get(assignmentKey) ?? UNASSIGNED_COLOR }}
                              />
                              {assignmentLabel}
                            </span>
                            <span className="mt-1 block text-xs text-slate-600 dark:text-slate-300">
                              Scheduled {stop.time.slice(0, 5)}
                              {route && leg ? ` · ${formatDuration(leg.durationMillis)} from previous stop` : ''}
                            </span>
                          </span>
                        </div>
                        {route && leg?.steps?.length ? (
                          <details className="ml-9 mt-2">
                            <summary className="cursor-pointer text-xs font-medium text-red-600">
                              Driving directions ({formatDistance(leg.distanceMeters)})
                            </summary>
                            <ol className="mt-2 list-inside list-decimal space-y-1 text-xs text-slate-600 dark:text-slate-300">
                              {leg.steps.map((step, stepIndex) => (
                                <li key={`${stop.id}-step-${stepIndex}`}>
                                  {step.instructions || 'Continue along the route'}
                                  {step.distanceMeters ? ` (${formatDistance(step.distanceMeters)})` : ''}
                                </li>
                              ))}
                            </ol>
                          </details>
                        ) : null}
                      </li>
                    );
                  })}
                  {route && (
                    <li className="flex items-start gap-3 rounded-lg bg-slate-50 p-2.5 text-sm dark:bg-slate-800">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-700 text-xs font-bold text-white">S</span>
                      <span>
                        <span className="block font-semibold">Return to W22F+89H, Juja</span>
                        {summaryLegs.length > orderedStops.length && (
                          <span className="text-xs text-slate-500">
                            {formatDuration(summaryLegs[summaryLegs.length - 1].durationMillis)} from final stop
                          </span>
                        )}
                      </span>
                    </li>
                  )}
                </ol>
              )}
              {route && googleMapsDirectionsUrl && (
                <a
                  href={googleMapsDirectionsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <ExternalLink className="h-4 w-4" />
                  Open route in Google Maps
                </a>
              )}
              {route && orderedStops.length > 9 && (
                <p className="mt-3 text-xs text-slate-500">
                  Google Maps links support up to 9 stops. Use the optimized route shown here for all {orderedStops.length} stops.
                </p>
              )}
            </section>

            {completedEntries.length > 0 && (
              <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <h2 className="font-semibold">Completed jobs</h2>
                <ul className="mt-3 space-y-2">
                  {completedEntries.map((entry) => {
                    const assignmentKey = getAssignmentKey(entry);
                    return (
                      <li key={entry.id} className="flex items-start gap-2 text-sm">
                        <span
                          aria-hidden="true"
                          className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: assignmentColorMap.get(assignmentKey) ?? UNASSIGNED_COLOR }}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{entry.title}</span>
                          <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                            {entry.time.slice(0, 5)} · {getAssignedNames(entry, staffOptions, teams)}
                          </span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            {missingLocationEntries.length > 0 && (
              <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950/20">
                <h2 className="font-semibold text-amber-950 dark:text-amber-100">
                  {missingLocationEntries.length} order{missingLocationEntries.length === 1 ? '' : 's'} need a location
                </h2>
                <p className="mt-1 text-xs text-amber-900 dark:text-amber-200">
                  Add an address or ask the customer to pin their location before optimizing.
                </p>
                <ul className="mt-2 space-y-1 text-sm text-amber-950 dark:text-amber-100">
                  {missingLocationEntries.map((entry) => (
                    <li key={entry.id} className="inline-flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5" /> {entry.title}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}

export default function ScheduleMapPage() {
  return (
    <RouteGuard requireAdmin>
      <RouteMapPageContent />
    </RouteGuard>
  );
}
