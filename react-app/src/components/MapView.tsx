import { useEffect, useRef, useState } from 'react';
import {
  MapContainer,
  Marker,
  Tooltip,
  GeoJSON,
  useMap,
} from 'react-leaflet';
import BaseMapLayers from '../vendor/basemaps/BaseMapLayers';
import type { BaseMapId, TileSpec } from '../vendor/basemaps/basemaps';
import L from 'leaflet';
import type { FeatureCollection } from 'geojson';
import type { Institution, Neighbor } from '../types';
import { makeLeafletIcon, makeNeighborIcon } from '../utils/icons';
import { OHIO_BOUNDS } from '../data';
import {
  BOUNDARY_LAYERS,
  loadBoundary,
  type BoundaryLayerId,
} from '../data/boundaries';

// Streets stays the OpenStreetMap tiles the app has always used; the aerial
// choices come from vendor/basemaps.
const OSM_STREETS: TileSpec = {
  url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
  attribution:
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  maxNativeZoom: 19,
};

export interface UserLocation {
  lat: number;
  lng: number;
  /** The browser's accuracy radius, in meters. */
  accuracy: number;
  inArea: boolean;
}

/** Anything the map can fly to or ring: an Ohio institution or a neighbor. */
export interface MapPoint {
  lat: number;
  lng: number;
}

interface MapViewProps {
  /** Base map choice (streets / aerial / hybrid) from useBaseMap(). */
  baseMap?: BaseMapId;
  institutions: Institution[];
  /** Out-of-state schools to draw as gray context markers (empty when the layer is off). */
  neighbors: Neighbor[];
  highlighted: MapPoint | null;
  flyTarget: MapPoint | null;
  activeBoundaries: Set<BoundaryLayerId>;
  locateRequest: number;
  /** Where the visitor is, once Locate me has found them (kept by App). */
  userLocation: UserLocation | null;
  /** The You Are Here pin was clicked. */
  onUserClick: () => void;
  /** A pin the visitor dropped to look at another spot, if any. */
  pin: MapPoint | null;
  /** True while the next click on the map places the pin. */
  placingPin: boolean;
  /** The pin was placed or dragged to a new spot. */
  onPinSet: (lat: number, lng: number, placed: boolean) => void;
  onPinClick: () => void;
  onMarkerClick: (inst: Institution) => void;
  onNeighborClick: (n: Neighbor) => void;
  onLocated: (loc: UserLocation) => void;
  onLocateError: (message: string) => void;
}

function inOhio(lat: number, lng: number): boolean {
  const [[s, w], [n, e]] = OHIO_BOUNDS;
  return lat >= s && lat <= n && lng >= w && lng <= e;
}

function MapController({
  flyTarget,
  highlighted,
  locateRequest,
  userLocation,
  onUserClick,
  pin,
  placingPin,
  onPinSet,
  onPinClick,
  onLocated,
  onLocateError,
}: {
  flyTarget: MapPoint | null;
  highlighted: MapPoint | null;
  locateRequest: number;
  userLocation: UserLocation | null;
  onUserClick: () => void;
  pin: MapPoint | null;
  placingPin: boolean;
  onPinSet: (lat: number, lng: number, placed: boolean) => void;
  onPinClick: () => void;
  onLocated: (loc: UserLocation) => void;
  onLocateError: (message: string) => void;
}) {
  const map = useMap();
  const ringRef = useRef<L.Marker | null>(null);
  const userRef = useRef<L.Marker | null>(null);
  const hasFlownToUser = useRef(false);

  useEffect(() => {
    if (flyTarget) {
      map.flyTo([flyTarget.lat, flyTarget.lng], 14, { duration: 1.1 });
    }
  }, [flyTarget, map]);

  useEffect(() => {
    if (ringRef.current) {
      ringRef.current.remove();
      ringRef.current = null;
    }
    if (highlighted) {
      const ringIcon = L.divIcon({
        className: '',
        html: '<div class="highlight-ring" style="width:46px;height:46px"></div>',
        iconSize: [46, 46],
        iconAnchor: [23, 23],
      });
      ringRef.current = L.marker([highlighted.lat, highlighted.lng], {
        icon: ringIcon,
        interactive: false,
        zIndexOffset: -1000,
      }).addTo(map);
    }
    return () => {
      if (ringRef.current) {
        ringRef.current.remove();
        ringRef.current = null;
      }
    };
  }, [highlighted, map]);

  // The You Are Here pin. It is drawn from App's stored location, so it comes
  // back when the Map tab is reopened, and a click opens the what-is-near-me
  // dialog.
  useEffect(() => {
    if (userRef.current) {
      userRef.current.remove();
      userRef.current = null;
    }
    if (!userLocation) return;
    const userIcon = L.divIcon({
      className: '',
      html: `
        <div class="you-are-here">
          <div class="yah-label">You Are Here</div>
          <svg class="yah-pin" width="32" height="42" viewBox="0 0 32 42" xmlns="http://www.w3.org/2000/svg">
            <path d="M16 0C7.16 0 0 7.16 0 16c0 11 16 26 16 26s16-15 16-26C32 7.16 24.84 0 16 0z"
                  fill="#2563eb" stroke="#ffffff" stroke-width="2.5"/>
            <circle cx="16" cy="16" r="6" fill="#ffffff"/>
          </svg>
          <div class="yah-pulse"></div>
        </div>`,
      iconSize: [32, 54],
      iconAnchor: [16, 42],
    });
    const marker = L.marker([userLocation.lat, userLocation.lng], {
      icon: userIcon,
      interactive: true,
      keyboard: true,
      title: 'You are here. Click for your location details and the schools near you',
      alt: 'You are here',
      zIndexOffset: 2000,
    }).addTo(map);
    marker.on('click', onUserClick);
    userRef.current = marker;
    return () => {
      marker.remove();
      if (userRef.current === marker) userRef.current = null;
    };
  }, [userLocation, map, onUserClick]);

  // Placing mode: the next click on the map drops the pin there.
  useEffect(() => {
    if (!placingPin) return;
    const el = map.getContainer();
    el.classList.add('placing-pin');
    const onClick = (e: L.LeafletMouseEvent) => onPinSet(e.latlng.lat, e.latlng.lng, true);
    map.on('click', onClick);
    return () => {
      el.classList.remove('placing-pin');
      map.off('click', onClick);
    };
  }, [placingPin, map, onPinSet]);

  // The dropped pin: orange, draggable, and a click opens the same dialog as
  // the You Are Here pin.
  const pinRef = useRef<L.Marker | null>(null);
  useEffect(() => {
    if (!pin) return;
    const icon = L.divIcon({
      className: '',
      html: `
        <div class="you-are-here dropped-pin">
          <div class="yah-label">Dropped pin</div>
          <svg class="yah-pin" width="32" height="42" viewBox="0 0 32 42" xmlns="http://www.w3.org/2000/svg">
            <path d="M16 0C7.16 0 0 7.16 0 16c0 11 16 26 16 26s16-15 16-26C32 7.16 24.84 0 16 0z"
                  fill="#c2410c" stroke="#ffffff" stroke-width="2.5"/>
            <circle cx="16" cy="16" r="6" fill="#ffffff"/>
          </svg>
        </div>`,
      iconSize: [32, 54],
      iconAnchor: [16, 42],
    });
    const marker = L.marker([pin.lat, pin.lng], {
      icon,
      draggable: true,
      keyboard: true,
      title: 'Dropped pin. Click for the details of this spot and the schools near it; drag to move it',
      alt: 'Dropped pin',
      zIndexOffset: 1900,
    }).addTo(map);
    marker.on('click', onPinClick);
    marker.on('dragend', () => {
      const p = marker.getLatLng();
      onPinSet(p.lat, p.lng, false);
    });
    pinRef.current = marker;
    return () => {
      marker.remove();
      if (pinRef.current === marker) pinRef.current = null;
    };
  }, [pin, map, onPinClick, onPinSet]);

  useEffect(() => {
    if (locateRequest === 0) return;
    if (!('geolocation' in navigator)) {
      onLocateError('Geolocation is not supported by this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude: lat, longitude: lng, accuracy } = pos.coords;
        const area = inOhio(lat, lng);

        if (area) {
          if (!hasFlownToUser.current) {
            map.flyTo([lat, lng], 9, { duration: 1.1 });
            hasFlownToUser.current = true;
          }
        } else {
          map.flyToBounds(OHIO_BOUNDS, { duration: 1.1, padding: [40, 40] });
        }
        onLocated({ lat, lng, accuracy, inArea: area });
      },
      (err) => {
        onLocateError(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission denied.'
            : 'Could not determine your location.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }, [locateRequest, map, onLocated, onLocateError]);

  return null;
}

// Lazy-loads a single boundary layer's GeoJSON the first time it's shown.
function BoundaryLayer({ id }: { id: BoundaryLayerId }) {
  const [data, setData] = useState<FeatureCollection | null>(null);
  const meta = BOUNDARY_LAYERS.find((l) => l.id === id)!;

  useEffect(() => {
    let alive = true;
    loadBoundary(id)
      .then((fc) => {
        if (alive) setData(fc);
      })
      .catch(() => {
        /* network error — silently skip rendering this layer */
      });
    return () => {
      alive = false;
    };
  }, [id]);

  if (!data) return null;
  return (
    <GeoJSON
      data={data}
      style={{ color: meta.color, weight: meta.weight, fill: false, opacity: 0.85 }}
      interactive={false}
    />
  );
}

// The map's box changes when the filter panel above it opens or closes.
// Leaflet only watches the window, so tell it when its own container resizes.
function ResizeWatcher() {
  const map = useMap();
  useEffect(() => {
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(map.getContainer());
    return () => ro.disconnect();
  }, [map]);
  return null;
}

export default function MapView({
  baseMap = 'streets',
  institutions,
  neighbors,
  highlighted,
  flyTarget,
  activeBoundaries,
  locateRequest,
  userLocation,
  onUserClick,
  pin,
  placingPin,
  onPinSet,
  onPinClick,
  onMarkerClick,
  onNeighborClick,
  onLocated,
  onLocateError,
}: MapViewProps) {
  return (
    // Open with the whole state fitted to the window, whatever its size: a fixed
    // zoom left Ohio small on a large desktop monitor. Quarter-step zoom lets
    // the fit use the space instead of rounding down a whole level.
    <MapContainer
      id="map"
      bounds={OHIO_BOUNDS}
      boundsOptions={{ padding: [20, 20] }}
      zoomSnap={0.25}
      zoomControl={true}
    >
      {/* OSM streets, or OSIP aerial (+ CARTO labels for hybrid); see
          vendor/basemaps. Moves maxZoom with the choice (aerial to 21). */}
      <BaseMapLayers baseMap={baseMap} streets={OSM_STREETS} streetsLabels={null} />
      <ResizeWatcher />

      {BOUNDARY_LAYERS.filter((l) => activeBoundaries.has(l.id)).map((layer) => (
        <BoundaryLayer key={layer.id} id={layer.id} />
      ))}

      <MapController
        flyTarget={flyTarget}
        highlighted={highlighted}
        locateRequest={locateRequest}
        userLocation={userLocation}
        onUserClick={onUserClick}
        pin={pin}
        placingPin={placingPin}
        onPinSet={onPinSet}
        onPinClick={onPinClick}
        onLocated={onLocated}
        onLocateError={onLocateError}
      />

      {neighbors.map((n) => (
        <Marker
          key={n.unitid}
          position={[n.lat, n.lng]}
          icon={makeNeighborIcon(n.type)}
          zIndexOffset={-500}
          eventHandlers={{ click: () => onNeighborClick(n) }}
        >
          <Tooltip className="inst-tip" sticky offset={[10, 0]}>
            <b>{n.name}</b>
            <br />
            {n.type} &middot; {n.city}, {n.stateName} &middot; {n.milesToOhio} mi from Ohio
          </Tooltip>
        </Marker>
      ))}

      {institutions.map((inst) => (
        <Marker
          key={inst.name}
          position={[inst.lat, inst.lng]}
          icon={makeLeafletIcon(inst.type, inst.control)}
          eventHandlers={{ click: () => onMarkerClick(inst) }}
        >
          <Tooltip className="inst-tip" sticky offset={[10, 0]}>
            <b>{inst.name}</b>
            <br />
            {inst.address}, {inst.city}, {inst.state} {inst.zip}
          </Tooltip>
        </Marker>
      ))}
    </MapContainer>
  );
}
