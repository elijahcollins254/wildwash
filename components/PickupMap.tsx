'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { LocateFixed, LoaderCircle, MapPin, Search } from 'lucide-react';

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
type GoogleFormattableText = { toString: () => string };
type GooglePlacePrediction = {
  placeId: string;
  mainText?: GoogleFormattableText;
  secondaryText?: GoogleFormattableText;
  text: GoogleFormattableText;
  toPlace: () => GooglePlace;
};
type GoogleAutocompleteSuggestion = {
  placePrediction?: GooglePlacePrediction;
};
type GoogleAutocompleteSessionToken = object;
type GooglePlacesLibrary = {
  AutocompleteSessionToken: new () => GoogleAutocompleteSessionToken;
  AutocompleteSuggestion: {
    fetchAutocompleteSuggestions: (request: {
      input: string;
      includedRegionCodes: string[];
      language: string;
      region: string;
      sessionToken: GoogleAutocompleteSessionToken;
    }) => Promise<{ suggestions: GoogleAutocompleteSuggestion[] }>;
  };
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
  const map = useRef<GoogleMap | null>(null);
  const marker = useRef<GoogleMarker | null>(null);
  const markerListener = useRef<MapsEventListener | null>(null);
  const sessionToken = useRef<GoogleAutocompleteSessionToken | null>(null);
  const searchInputId = useId();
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
  const [placesLibrary, setPlacesLibrary] = useState<GooglePlacesLibrary | null>(null);
  const [searchText, setSearchText] = useState('');
  const [searchActive, setSearchActive] = useState(false);
  const [suggestions, setSuggestions] = useState<GooglePlacePrediction[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectingPlace, setSelectingPlace] = useState(false);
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
            setSearchActive(false);
            setSuggestions([]);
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
    if (!mapReady || !showPlaceSearch) return;
    const importLibrary = window.google?.maps?.importLibrary;
    if (!importLibrary) {
      setLocationError('Google Places search is unavailable. You can still use your location or move the map pin.');
      return;
    }

    let active = true;
    importLibrary('places')
      .then((library) => {
        if (!active) return;
        sessionToken.current = new library.AutocompleteSessionToken();
        setPlacesLibrary(library);
      })
      .catch((error: unknown) => {
        console.error('Unable to initialize Google Places search.', error);
        if (active) {
          setLocationError('Google Places search could not be initialized. You can still use your location or move the map pin.');
        }
      });

    return () => {
      active = false;
    };
  }, [mapReady, showPlaceSearch]);

  useEffect(() => {
    const input = searchText.trim();
    if (!mapReady || !showPlaceSearch || !placesLibrary || !searchActive || input.length < 2) {
      setSuggestions([]);
      setSearching(false);
      return;
    }

    let active = true;
    const timer = window.setTimeout(() => {
      const currentToken = sessionToken.current;
      if (!currentToken) return;
      setSearching(true);
      placesLibrary.AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input,
        includedRegionCodes: ['ke'],
        language: 'en',
        region: 'ke',
        sessionToken: currentToken,
      })
        .then(({ suggestions: results }) => {
          if (!active) return;
          setSuggestions(results.flatMap((result) => result.placePrediction ? [result.placePrediction] : []));
          setLocationError('');
        })
        .catch((error: unknown) => {
          console.error('Unable to fetch Google Places suggestions.', error);
          if (active) {
            setSuggestions([]);
            setLocationError('Place search is unavailable right now. Please try again.');
          }
        })
        .finally(() => {
          if (active) setSearching(false);
        });
    }, 250);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [mapReady, placesLibrary, searchActive, searchText, showPlaceSearch]);

  const selectPlace = async (prediction: GooglePlacePrediction) => {
    setSelectingPlace(true);
    setLocationError('');
    setSearchActive(false);
    setSuggestions([]);
    try {
      const place = prediction.toPlace();
      await place.fetchFields({
        fields: ['displayName', 'formattedAddress', 'location'],
      });
      sessionToken.current = placesLibrary
        ? new placesLibrary.AutocompleteSessionToken()
        : null;
      if (!place.location) {
        setLocationError('That place has no map location. Try another search result.');
        return;
      }
      const placeAddress = place.formattedAddress || place.displayName || prediction.text.toString();
      setSearchText(placeAddress);
      setSearchActive(false);
      setSuggestions([]);
      setUsingCurrentLocation(false);
      onPlaceSelectedRef.current?.(
        placeAddress,
        [place.location.lat(), place.location.lng()],
      );
    } catch (error) {
      console.error('Unable to load the selected place details.', error);
      setLocationError('Unable to load that place. Please try another search result.');
    } finally {
      setSelectingPlace(false);
    }
  };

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
    setSearchActive(false);
    setSuggestions([]);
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
        className="flex min-h-12 w-full items-center gap-3 rounded-xl border-2 border-slate-300 bg-white px-3 py-1.5 text-left text-slate-800 shadow-sm transition hover:border-red-400 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-red-100 disabled:cursor-wait disabled:opacity-70"
      >
        <span
          aria-hidden="true"
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 ${
            usingCurrentLocation ? 'border-red-600 bg-red-600 text-white' : 'border-slate-400 bg-white'
          }`}
        >
          {usingCurrentLocation && <span className="text-lg font-bold leading-none">✓</span>}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">Use my current location</span>
          <span className="block text-[11px] text-slate-500">Tap to place the pin where you are</span>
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
    <div className={overlayPlaceSearch
      ? 'absolute inset-x-3 top-3 z-10 block sm:inset-x-5 sm:top-5'
      : 'mb-3 block'}
    >
      <label htmlFor={searchInputId} className={overlayPlaceSearch ? 'sr-only' : 'mb-1.5 block text-sm font-medium text-slate-700'}>
        Search for a place or address
      </label>
      <div className="relative">
        <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-slate-500" />
        <input
          id={searchInputId}
          type="search"
          value={searchText}
          autoComplete="off"
          placeholder="Search places or addresses"
          aria-autocomplete="list"
          aria-expanded={searchActive && (searching || suggestions.length > 0)}
          aria-controls={`${searchInputId}-suggestions`}
          aria-busy={searching || selectingPlace}
          disabled={!placesLibrary}
          onFocus={() => setSearchActive(true)}
          onChange={(event) => {
            const nextSearch = event.target.value;
            if (!searchText.trim() && nextSearch.trim() && placesLibrary) {
              sessionToken.current = new placesLibrary.AutocompleteSessionToken();
            }
            setSuggestions([]);
            setSearching(false);
            setSearchText(nextSearch);
            setSearchActive(true);
            setLocationError('');
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              setSearchActive(false);
              setSuggestions([]);
            } else if (event.key === 'Enter' && searchActive) {
              event.preventDefault();
              if (suggestions[0]) void selectPlace(suggestions[0]);
            }
          }}
          className="h-12 w-full rounded-xl border-2 border-slate-200 bg-white pl-10 pr-10 text-base text-slate-900 shadow-lg outline-none focus:border-red-500 focus:ring-4 focus:ring-red-100 disabled:opacity-70"
        />
        {selectingPlace && (
          <LoaderCircle aria-label="Loading selected place" className="absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 animate-spin text-red-600" />
        )}
        {searchActive && (searching || suggestions.length > 0) && (
          <div
            id={`${searchInputId}-suggestions`}
            role="listbox"
            className="absolute left-0 right-0 top-full z-30 mt-1 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl"
          >
            {searching && suggestions.length === 0 && (
              <p className="px-3 py-3 text-sm text-slate-600">Searching places…</p>
            )}
            {suggestions.map((prediction) => (
              <button
                key={prediction.placeId}
                type="button"
                role="option"
                aria-selected="false"
                disabled={selectingPlace}
                onClick={() => void selectPlace(prediction)}
                className="flex min-h-12 w-full items-start gap-3 rounded-lg px-3 py-2 text-left hover:bg-slate-100 focus-visible:bg-slate-100 focus-visible:outline-none disabled:opacity-60"
              >
                <MapPin aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-slate-900">
                    {prediction.mainText?.toString() || prediction.text.toString()}
                  </span>
                  {prediction.secondaryText && (
                    <span className="block truncate text-xs text-slate-600">
                      {prediction.secondaryText.toString()}
                    </span>
                  )}
                </span>
              </button>
            ))}
            <p className="px-3 py-1 text-right text-[10px] text-slate-500">Powered by Google</p>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className={`flex flex-col ${className}`}>
      {currentLocationControl === 'button' && currentLocationControlElement}
      {currentLocationControl === 'button' && showCurrentLocation && locationError ? (
        <p role="alert" className="mb-2 text-xs text-red-600">{locationError}</p>
      ) : null}
      <div className={overlayPlaceSearch ? 'relative' : undefined}>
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
