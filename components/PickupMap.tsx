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
  displayName?: string;
  formattedAddress?: string;
  location?: GoogleLatLng | null;
  fetchFields: (options: { fields: string[] }) => Promise<void>;
};
type GooglePlacePrediction = {
  toPlace: () => GooglePlace;
};
type GooglePlaceSelectionEvent = Event & {
  placePrediction?: GooglePlacePrediction;
};
type GooglePlaceAutocompleteElement = HTMLElement & {
  includedRegionCodes: string[];
  placeholder: string;
};
type GooglePlacesLibrary = {
  PlaceAutocompleteElement: new () => GooglePlaceAutocompleteElement;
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
  overlayPlaceSearch?: boolean;
  currentLocationControl?: 'button' | 'checkbox';
  className?: string;
  mapClassName?: string;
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
  overlayPlaceSearch = false,
  currentLocationControl = 'button',
  className = '',
  mapClassName,
  onPlaceSelected,
  onCurrentLocationSelected,
}: PickupMapProps) {
  const mapElement = useRef<HTMLDivElement>(null);
  const searchContainer = useRef<HTMLDivElement>(null);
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
  const [usingCurrentLocation, setUsingCurrentLocation] = useState(false);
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
          if (event.latLng) {
            setUsingCurrentLocation(false);
            onChangeRef.current([event.latLng.lat(), event.latLng.lng()]);
          }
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
    if (!mapReady || !showPlaceSearch || !searchContainer.current) return;
    const importLibrary = window.google?.maps?.importLibrary;
    if (!importLibrary) {
      setLocationError('Google Places search is unavailable. You can still use your location or move the map pin.');
      return;
    }

    let active = true;
    let placeAutocomplete: GooglePlaceAutocompleteElement | undefined;
    const handlePlaceSelect: EventListener = async (event) => {
      const prediction = (event as GooglePlaceSelectionEvent).placePrediction;
      if (!prediction) {
        setLocationError('Unable to read that place. Please select a search result.');
        return;
      }

      try {
        const place = prediction.toPlace();
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location'],
        });
        if (!active) return;
        if (!place.location) {
          setLocationError('That place has no map location. Try another search result.');
          return;
        }
        setLocationError('');
        setUsingCurrentLocation(false);
        onPlaceSelectedRef.current?.(
          place.formattedAddress || place.displayName || '',
          [place.location.lat(), place.location.lng()],
        );
      } catch (error) {
        console.error('Unable to load the selected place details.', error);
        if (active) setLocationError('Unable to load that place. Please try another search result.');
      }
    };

    importLibrary('places')
      .then(({ PlaceAutocompleteElement }) => {
        if (!active || !searchContainer.current) return;
        placeAutocomplete = new PlaceAutocompleteElement();
        placeAutocomplete.includedRegionCodes = ['ke'];
        placeAutocomplete.placeholder = 'Search shops, streets, buildings…';
        placeAutocomplete.style.width = '100%';
        placeAutocomplete.addEventListener('gmp-select', handlePlaceSelect);
        searchContainer.current.replaceChildren(placeAutocomplete);
      })
      .catch((error: unknown) => {
        console.error('Unable to initialize Google Places search.', error);
        if (active) {
          setLocationError('Google Places search could not be initialized. You can still use your location or move the map pin.');
        }
      });

    return () => {
      active = false;
      placeAutocomplete?.removeEventListener('gmp-select', handlePlaceSelect);
      placeAutocomplete?.remove();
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
          if (markerPosition) {
            setUsingCurrentLocation(false);
            onChangeRef.current([markerPosition.lat(), markerPosition.lng()]);
          }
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
        setUsingCurrentLocation(true);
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

  const currentLocationControlElement = showCurrentLocation && (
    currentLocationControl === 'checkbox' ? (
      <button
        type="button"
        aria-pressed={usingCurrentLocation}
        onClick={useCurrentLocation}
        disabled={loadingLocation}
        className="flex min-h-14 w-full items-center gap-3 rounded-xl border-2 border-slate-300 bg-white px-4 py-2 text-left text-slate-800 shadow-sm transition hover:border-red-400 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-red-100 disabled:cursor-wait disabled:opacity-70"
      >
        <span
          aria-hidden="true"
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 ${
            usingCurrentLocation ? 'border-red-600 bg-red-600 text-white' : 'border-slate-400 bg-white'
          }`}
        >
          {usingCurrentLocation && <span className="text-lg font-bold leading-none">✓</span>}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold">Use my current location</span>
          <span className="block text-xs text-slate-500">Tap to place the pin where you are</span>
        </span>
        {loadingLocation && <LoaderCircle className="h-5 w-5 shrink-0 animate-spin text-red-600" />}
      </button>
    ) : (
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
    )
  );

  const placeSearchElement = showPlaceSearch && (
    <label className={overlayPlaceSearch
      ? 'absolute inset-x-3 top-3 z-10 block sm:inset-x-5 sm:top-5'
      : 'mb-3 block'}
    >
      <span className={overlayPlaceSearch
        ? 'sr-only'
        : 'mb-1.5 block text-sm font-medium text-slate-700'}
      >
        Search for a place or address
      </span>
      <div
        ref={searchContainer}
        className="min-h-14 w-full rounded-xl border-2 border-slate-200 bg-white text-base text-slate-900 shadow-lg focus-within:border-red-500 focus-within:ring-4 focus-within:ring-red-100"
      />
    </label>
  );

  return (
    <div className={`flex flex-col ${className}`}>
      {currentLocationControl === 'button' && currentLocationControlElement}
      {currentLocationControl === 'button' && showCurrentLocation && locationError ? (
        <p role="alert" className="mb-2 text-xs text-red-600">{locationError}</p>
      ) : null}
      <div className={overlayPlaceSearch ? 'relative min-h-0 flex-1' : undefined}>
        {overlayPlaceSearch && placeSearchElement}
        {loadError ? (
          <div className={`flex items-center justify-center bg-slate-100 p-4 text-center text-sm text-red-600 ${mapClassName || (compact ? 'h-40 md:h-48 w-full' : 'h-64 w-full')}`}>
            {loadError}
          </div>
        ) : (
          <div
            ref={mapElement}
            className={`${mapClassName || (compact ? 'h-40 md:h-48 w-full' : 'h-64 w-full')} bg-slate-100`}
            role="application"
            aria-label="Pickup location map"
          />
        )}
      </div>
      {!overlayPlaceSearch && placeSearchElement}
      {currentLocationControl === 'checkbox' && currentLocationControlElement}
      {currentLocationControl === 'checkbox' && showCurrentLocation && locationError ? (
        <p role="alert" className="mt-1 text-xs text-red-700">{locationError}</p>
      ) : null}
    </div>
  );
}
