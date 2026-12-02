'use client';

import { useEffect, useRef, useState } from 'react';
import { LocateFixed, LoaderCircle } from 'lucide-react';

type Coordinate = { lat: number; lng: number };
type GoogleLatLng = { lat: () => number; lng: () => number };
type MapsEventListener = { remove: () => void };
type GoogleMarker = {
  addListener: (event: 'dragend', callback: () => void) => MapsEventListener;
  getPosition: () => GoogleLatLng | null;
  setMap: (map: GoogleMap | null) => void;
  setPosition: (position: Coordinate) => void;
};
type GoogleMap = {
  addListener: (event: 'click', callback: (event: { latLng: GoogleLatLng | null }) => void) => MapsEventListener;
  setCenter: (position: Coordinate) => void;
  setZoom: (zoom: number) => void;
};
type GooglePlace = {
  formatted_address?: string;
  name?: string;
  geometry?: { location?: GoogleLatLng | null };
};
type GoogleAutocomplete = {
  addListener: (event: 'place_changed', callback: () => void) => MapsEventListener;
  getPlace: () => GooglePlace;
};
type GooglePlacesLibrary = {
  Autocomplete: new (
    input: HTMLInputElement,
    options: { fields: string[]; componentRestrictions: { country: string } },
  ) => GoogleAutocomplete;
};
type GoogleMapsApi = {
  Map: new (element: HTMLElement, options: {
    center: Coordinate;
    zoom: number;
    mapTypeControl: boolean;
    streetViewControl: boolean;
    fullscreenControl: boolean;
  }) => GoogleMap;
  Marker: new (options: { map: GoogleMap; position: Coordinate; draggable: boolean; title: string }) => GoogleMarker;
  importLibrary?: (library: 'places') => Promise<GooglePlacesLibrary>;
};

declare global {
  interface Window {
    google?: { maps?: GoogleMapsApi };
    __wildwashGoogleMapsReady?: () => void;
  }
}

type PickupMapProps = {
  position: [number, number];
  hasPin: boolean;
  onChange: (position: [number, number]) => void;
  interactive?: boolean;
  showCurrentLocation?: boolean;
  prominentCurrentLocation?: boolean;
  markerTitle?: string;
  compact?: boolean;
  showPlaceSearch?: boolean;
  onPlaceSelected?: (address: string, position: [number, number]) => void;
  onCurrentLocationSelected?: (position: [number, number]) => void;
};

const GOOGLE_MAPS_API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
let googleMapsLoadPromise: Promise<void> | null = null;

function loadGoogleMaps(): Promise<void> {
  if (typeof window.google?.maps?.Map === 'function') return Promise.resolve();
  if (googleMapsLoadPromise) return googleMapsLoadPromise;

  googleMapsLoadPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    window.__wildwashGoogleMapsReady = () => {
      delete window.__wildwashGoogleMapsReady;
      if (typeof window.google?.maps?.Map === 'function') resolve();
      else reject(new Error('Google Maps loaded without the Maps JavaScript API.'));
    };
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(GOOGLE_MAPS_API_KEY || '')}&loading=async&callback=__wildwashGoogleMapsReady`;
    script.async = true;
    script.onerror = () => {
      delete window.__wildwashGoogleMapsReady;
      reject(new Error('Unable to load Google Maps. Check the API key and Maps JavaScript API settings.'));
    };
    document.head.appendChild(script);
  }).catch((error: unknown) => {
    googleMapsLoadPromise = null;
    throw error;
  });

  return googleMapsLoadPromise;
}

export default function PickupMap({
  position,
  hasPin,
  onChange,
  interactive = true,
  showCurrentLocation = true,
  prominentCurrentLocation = false,
  markerTitle = 'Pickup location',
  compact = false,
  showPlaceSearch = false,
  onPlaceSelected,
  onCurrentLocationSelected,
}: PickupMapProps) {
  const mapElement = useRef<HTMLDivElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const map = useRef<GoogleMap | null>(null);
  const marker = useRef<GoogleMarker | null>(null);
  const markerListener = useRef<MapsEventListener | null>(null);
  const onChangeRef = useRef(onChange);
  const positionRef = useRef(position);
  const hasPinRef = useRef(hasPin);
  const interactiveRef = useRef(interactive);
  const onPlaceSelectedRef = useRef(onPlaceSelected);
  const onCurrentLocationSelectedRef = useRef(onCurrentLocationSelected);
  const [mapReady, setMapReady] = useState(false);
  const [loadingLocation, setLoadingLocation] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [loadError, setLoadError] = useState(
    GOOGLE_MAPS_API_KEY ? '' : 'Google Maps is not configured. Set NEXT_PUBLIC_GOOGLE_MAPS_API_KEY.',
  );

  useEffect(() => {
    onChangeRef.current = onChange;
    positionRef.current = position;
    hasPinRef.current = hasPin;
    interactiveRef.current = interactive;
    onPlaceSelectedRef.current = onPlaceSelected;
    onCurrentLocationSelectedRef.current = onCurrentLocationSelected;
  }, [onChange, position, hasPin, interactive, onPlaceSelected, onCurrentLocationSelected]);

  useEffect(() => {
    if (!GOOGLE_MAPS_API_KEY) return;
    let active = true;
    let clickListener: MapsEventListener | undefined;

    loadGoogleMaps().then(() => {
      if (!active || !mapElement.current || !window.google?.maps) return;
      map.current = new window.google.maps.Map(mapElement.current, {
        center: { lat: positionRef.current[0], lng: positionRef.current[1] },
        zoom: hasPinRef.current ? 16 : 12,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: false,
      });
      if (interactiveRef.current) {
        clickListener = map.current.addListener('click', (event) => {
          if (event.latLng) onChangeRef.current([event.latLng.lat(), event.latLng.lng()]);
        });
      }
      setMapReady(true);
    }).catch((error: unknown) => {
      if (active) setLoadError(error instanceof Error ? error.message : 'Unable to load Google Maps.');
    });

    return () => {
      active = false;
      clickListener?.remove();
      markerListener.current?.remove();
      markerListener.current = null;
      marker.current?.setMap(null);
      marker.current = null;
      map.current = null;
    };
  }, []);

  useEffect(() => {
    if (!mapReady || !showPlaceSearch || !searchInput.current) return;
    const importLibrary = window.google?.maps?.importLibrary;
    if (!importLibrary) {
      setLocationError('Google Places search is unavailable. You can still use your location or move the map pin.');
      return;
    }

    let active = true;
    let listener: MapsEventListener | undefined;
    importLibrary('places')
      .then(({ Autocomplete }) => {
        if (!active || !searchInput.current) return;
        const autocomplete = new Autocomplete(searchInput.current, {
          fields: ['formatted_address', 'geometry', 'name'],
          componentRestrictions: { country: 'ke' },
        });
        listener = autocomplete.addListener('place_changed', () => {
          const place = autocomplete.getPlace();
          const location = place.geometry?.location;
          if (!location) {
            setLocationError('That place has no map location. Try another search result.');
            return;
          }
          setLocationError('');
          onPlaceSelectedRef.current?.(
            place.formatted_address || place.name || '',
            [location.lat(), location.lng()],
          );
        });
      })
      .catch((error: unknown) => {
        console.error('Unable to initialize Google Places search.', error);
        if (active) {
          setLocationError('Google Places search could not be initialized. You can still use your location or move the map pin.');
        }
      });

    return () => {
      active = false;
      listener?.remove();
    };
  }, [mapReady, showPlaceSearch]);

  useEffect(() => {
    if (!mapReady || !map.current || !window.google?.maps?.Marker) return;
    const location = { lat: position[0], lng: position[1] };
    map.current.setCenter(location);
    map.current.setZoom(hasPin ? 16 : 12);

    if (!hasPin) {
      markerListener.current?.remove();
      markerListener.current = null;
      marker.current?.setMap(null);
      marker.current = null;
      return;
    }

    if (!marker.current) {
      marker.current = new window.google.maps.Marker({
        map: map.current,
        position: location,
        title: markerTitle,
        draggable: interactive,
      });
      if (interactive) {
        markerListener.current = marker.current.addListener('dragend', () => {
          const markerPosition = marker.current?.getPosition();
          if (markerPosition) onChangeRef.current([markerPosition.lat(), markerPosition.lng()]);
        });
      }
    } else {
      marker.current.setPosition(location);
    }
  }, [position, hasPin, mapReady, interactive, markerTitle]);

  const useCurrentLocation = () => {
    setLocationError('');
    if (!navigator.geolocation) {
      setLocationError('Location services are not available in this browser.');
      return;
    }

    setLoadingLocation(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const currentPosition: [number, number] = [coords.latitude, coords.longitude];
        onChange(currentPosition);
        onCurrentLocationSelectedRef.current?.(currentPosition);
        setLoadingLocation(false);
      },
      (error) => {
        const message = error.code === error.PERMISSION_DENIED
          ? "Location access is blocked for this site. Allow it in your browser's site settings, reload the page, and try again. Check your device's location settings too."
          : error.code === error.TIMEOUT
            ? 'Finding your location timed out. Please try again or tap the map to set the pin.'
            : 'Unable to access your location. You can tap the map to set the pin.';
        setLocationError(message);
        setLoadingLocation(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  };

  return (
    <div>
      {showCurrentLocation ? (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={useCurrentLocation}
            disabled={loadingLocation}
            className={prominentCurrentLocation
              ? 'flex w-full items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-3 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-wait disabled:opacity-70'
              : 'text-xs font-medium text-red-600 hover:text-red-500 disabled:cursor-wait disabled:opacity-60'}
          >
            {prominentCurrentLocation && (loadingLocation
              ? <LoaderCircle className="h-4 w-4 animate-spin" />
              : <LocateFixed className="h-4 w-4" />)}
            {loadingLocation ? 'Finding your location…' : 'Use my current location'}
          </button>
          {!prominentCurrentLocation && hasPin ? (
            <span className="text-xs text-slate-500">
              {position[0].toFixed(6)}, {position[1].toFixed(6)}
            </span>
          ) : null}
        </div>
      ) : null}
      {showCurrentLocation && locationError ? <p role="alert" className="mb-2 text-xs text-red-600">{locationError}</p> : null}
      {showPlaceSearch && (
        <label className="mb-3 block">
          <span className="mb-1.5 block text-sm font-medium text-slate-700">Or search for a place</span>
          <input
            ref={searchInput}
            type="search"
            autoComplete="off"
            placeholder="Search shops, streets, buildings…"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm text-slate-900 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100"
          />
        </label>
      )}
      {loadError ? (
        <div className={`flex ${compact ? "h-40 md:h-48" : "h-64"} w-full items-center justify-center bg-slate-100 p-4 text-center text-sm text-red-600`}>
          {loadError}
        </div>
      ) : (
        <div ref={mapElement} className={`${compact ? "h-40 md:h-48" : "h-64"} w-full bg-slate-100`} role="application" aria-label="Pickup location map" />
      )}
    </div>
  );
}
