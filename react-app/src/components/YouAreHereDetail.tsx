import { useEffect, useMemo, useState } from 'react';
import type { FeatureCollection } from 'geojson';
import type { Institution, Neighbor, InstitutionType, Control } from '../types';
import { institutions, neighbors } from '../data';
import { loadBoundary } from '../data/boundaries';
import { findJurisdiction, milesBetween, compassFrom, milesToBoundary } from '../utils/geo';
import { exportRowsCSV } from '../utils/csv';
import SortableTable, { type Column } from './SortableTable';
import CsvGate from "./CsvGate";

/** A spot to describe: the visitor's own fix, or a pin they dropped. */
export interface PlacePoint {
  lat: number;
  lng: number;
  /** Accuracy radius in meters; only a browser fix has one. */
  accuracy?: number;
}

interface YouAreHereDetailProps {
  /** 'here' = the You Are Here fix; 'pin' = a pin dropped on the map. */
  kind: 'here' | 'pin';
  location: PlacePoint | null;
  /** Dropped pin only: take the pin off the map. */
  onRemovePin?: () => void;
  onClose: () => void;
  onSelect: (inst: Institution) => void;
  onSelectNeighbor: (n: Neighbor) => void;
}

interface NearRow {
  key: string;
  name: string;
  type: InstitutionType;
  control: Control;
  city: string;
  state: string;
  miles: number;
  direction: string;
  ohio?: Institution;
  neighbor?: Neighbor;
}

const RADII = [10, 25, 50, 100];
const DEFAULT_RADIUS = 50;
const slug = (county: string) => county.toLowerCase().replace(/[^a-z]+/g, '-');

/**
 * Opened by clicking the You Are Here pin or a dropped pin: where that spot is
 * (coordinates, county, municipality or township, distance to the state line) and every
 * institution within a chosen straight-line distance, Ohio and out of state.
 * It ignores the map's filters: the question is "what is near me", not "what
 * is showing".
 */
export default function YouAreHereDetail({
  kind,
  location,
  onRemovePin,
  onClose,
  onSelect,
  onSelectNeighbor,
}: YouAreHereDetailProps) {
  const isPin = kind === 'pin';
  const [radius, setRadius] = useState(DEFAULT_RADIUS);
  const [layers, setLayers] = useState<{
    state: FeatureCollection;
    counties: FeatureCollection;
    municipalities: FeatureCollection;
    townships: FeatureCollection;
  } | null>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (!location || layers) return;
    let alive = true;
    Promise.all([
      loadBoundary('state'),
      loadBoundary('counties'),
      loadBoundary('municipalities'),
      loadBoundary('townships'),
    ])
      .then(([state, counties, municipalities, townships]) => {
        if (alive) setLayers({ state, counties, municipalities, townships });
      })
      .catch(() => {
        /* offline: the jurisdiction rows just stay blank */
      });
    return () => {
      alive = false;
    };
  }, [location, layers]);

  const place = useMemo(() => {
    if (!location || !layers) return null;
    const { lat, lng } = location;
    const county = findJurisdiction(lat, lng, layers.counties);
    const muni = findJurisdiction(lat, lng, layers.municipalities);
    const twp = findJurisdiction(lat, lng, layers.townships);
    return {
      inOhio: !!county,
      county: county?.name ?? null,
      muni: muni?.name ?? null,
      muniType: muni?.type ?? null,
      township: twp?.name ?? null,
      milesToLine: milesToBoundary(lat, lng, layers.state),
    };
  }, [location, layers]);

  // Every institution with its distance from here, nearest first.
  const all = useMemo<NearRow[]>(() => {
    if (!location) return [];
    const { lat, lng } = location;
    const rows: NearRow[] = [
      ...institutions.map((i) => ({
        key: `oh-${i.name}`,
        name: i.name,
        type: i.type,
        control: i.control,
        city: i.city,
        state: 'OH',
        miles: milesBetween(lat, lng, i.lat, i.lng),
        direction: compassFrom(lat, lng, i.lat, i.lng),
        ohio: i,
      })),
      ...neighbors.map((n) => ({
        key: `out-${n.unitid}`,
        name: n.name,
        type: n.type,
        control: n.control,
        city: n.city,
        state: n.state,
        miles: milesBetween(lat, lng, n.lat, n.lng),
        direction: compassFrom(lat, lng, n.lat, n.lng),
        neighbor: n,
      })),
    ];
    return rows.sort((a, b) => a.miles - b.miles);
  }, [location]);

  const within = useMemo(() => all.filter((r) => r.miles <= radius), [all, radius]);

  if (!location) return null;
  const { lat, lng, accuracy } = location;

  const count = (miles: number) => all.filter((r) => r.miles <= miles).length;
  const nearest = (test: (r: NearRow) => boolean) => all.find(test);
  const nearestAny = all[0];
  const nearestPublicUniv = nearest((r) => r.control === 'Public' && (r.type === 'University' || r.type === 'University Branch'));
  const nearestCC = nearest((r) => r.type === 'Community College');
  const describe = (r?: NearRow) => (r ? `${r.name} (${r.miles.toFixed(1)} mi ${r.direction})` : 'None found');

  const feet = (accuracy ?? 0) * 3.28084;
  const accuracyText =
    accuracy === undefined
      ? 'Placed by hand'
      : feet < 1000
        ? `within about ${Math.round(feet / 10) * 10} feet`
        : `within about ${(feet / 5280).toFixed(1)} miles`;

  const columns: Column<NearRow>[] = [
    { key: 'name', label: 'Institution', value: (r) => r.name, render: (r) => <span className="list-name">{r.name}</span> },
    { key: 'type', label: 'Type', value: (r) => r.type },
    { key: 'control', label: 'Control', value: (r) => r.control },
    { key: 'city', label: 'City', value: (r) => r.city },
    { key: 'state', label: 'State', value: (r) => r.state },
    { key: 'miles', label: 'Miles', value: (r) => r.miles, format: (r) => r.miles.toFixed(1), numeric: true },
    { key: 'direction', label: 'Direction', value: (r) => r.direction },
  ];

  function open(r: NearRow) {
    onClose();
    if (r.ohio) onSelect(r.ohio);
    else if (r.neighbor) onSelectNeighbor(r.neighbor);
  }

  return (
    <div id="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div id="modal" className="modal-wide">
        <div id="modal-header">
          <div id="modal-title">{isPin ? 'Dropped Pin' : 'You Are Here'}</div>
          <span id="modal-type-badge" style={{ background: isPin ? '#c2410c' : '#2563eb' }}>
            {place ? (place.county ? `${place.county} County` : 'Outside Ohio') : 'Locating'}
          </span>
          <button id="modal-close" onClick={onClose} aria-label="Close" title="Close this dialog (Esc)">
            &times;
          </button>
        </div>
        <div id="modal-body">
          <div className="modal-row">
            <div className="modal-field">
              <div className="modal-field-label">Latitude, longitude</div>
              <div className="modal-field-value">
                {lat.toFixed(5)}, {lng.toFixed(5)}
              </div>
            </div>
            <div className="modal-field">
              <div className="modal-field-label">{isPin ? 'How it was set' : 'Accuracy of this fix'}</div>
              <div className="modal-field-value">{accuracyText}</div>
            </div>
            <div className="modal-field">
              <div className="modal-field-label">Distance to the Ohio line</div>
              <div className="modal-field-value">
                {place ? `${place.milesToLine.toFixed(1)} miles${place.inOhio ? '' : ' (outside Ohio)'}` : '…'}
              </div>
            </div>
          </div>
          <div className="modal-row">
            <div className="modal-field">
              <div className="modal-field-label">County</div>
              <div className="modal-field-value">{place ? place.county ?? 'Not in Ohio' : '…'}</div>
            </div>
            <div className="modal-field">
              <div className="modal-field-label">{place?.muniType || 'City or village'}</div>
              <div className="modal-field-value">{place ? place.muni ?? 'Unincorporated' : '…'}</div>
            </div>
            <div className="modal-field">
              <div className="modal-field-label">Township</div>
              <div className="modal-field-value">{place ? place.township ?? 'None' : '…'}</div>
            </div>
          </div>

          <div className="modal-actions">
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`}
              target="_blank"
              rel="noopener"
              className="modal-link-btn btn-gmaps"
              title="Open this spot in Google Maps (new tab)"
            >
              &#128205; Open in Google Maps
            </a>
            {place?.county && (
              <a
                href={`https://mikecostarella.github.io/OhioCounties/?county=${slug(place.county)}`}
                target="_blank"
                rel="noopener"
                className="modal-link-btn btn-primary"
                title={`Open ${place.county} County in the Ohio Counties hub: its other apps and data (new tab)`}
              >
                &#127963; {place.county} County in Ohio Counties
              </a>
            )}
            {isPin && onRemovePin && (
              <button
                type="button"
                className="modal-link-btn btn-city"
                title="Take this pin off the map and close this dialog"
                onClick={onRemovePin}
              >
                &#10005; Remove pin
              </button>
            )}
          </div>

          <hr className="modal-divider" />

          <div className="modal-row">
            <div className="modal-field">
              <div className="modal-field-label">Schools within 10 / 25 / 50 miles</div>
              <div className="modal-field-value">
                {count(10)} / {count(25)} / {count(50)}
              </div>
            </div>
            <div className="modal-field">
              <div className="modal-field-label">Nearest school</div>
              <div className="modal-field-value">{describe(nearestAny)}</div>
            </div>
          </div>
          <div className="modal-row">
            <div className="modal-field">
              <div className="modal-field-label">Nearest public university or branch</div>
              <div className="modal-field-value">{describe(nearestPublicUniv)}</div>
            </div>
            <div className="modal-field">
              <div className="modal-field-label">Nearest community college</div>
              <div className="modal-field-value">{describe(nearestCC)}</div>
            </div>
          </div>

          <div className="near-head">
            <h3>
              {within.length} {within.length === 1 ? 'school' : 'schools'} within
              <select
                className="filter-select"
                aria-label="Distance in miles"
                title="Change how far out to look"
                value={radius}
                onChange={(e) => setRadius(Number(e.target.value))}
              >
                {RADII.map((r) => (
                  <option key={r} value={r}>
                    {r} miles
                  </option>
                ))}
              </select>
            </h3>
            <CsvGate>
              <button
                type="button"
                className="report-export"
                title="Download this list as a CSV file that opens in Excel"
                disabled={within.length === 0}
                onClick={() =>
                  exportRowsCSV(
                    `schools-within-${radius}-miles.csv`,
                    columns.map((c) => c.label),
                    within.map((r) => columns.map((c) => (c.key === 'miles' ? r.miles.toFixed(1) : c.value(r))))
                  )
                }
              >
                &#11015; Export CSV
              </button>
            </CsvGate>
          </div>
          {within.length > 0 ? (
            <SortableTable
              caption={`Institutions within ${radius} miles of ${isPin ? 'the dropped pin' : 'your location'}`}
              columns={columns}
              rows={within}
              rowKey={(r) => r.key}
              initialSort={{ key: 'miles', dir: 'asc' }}
              onRowClick={open}
              rowHint={(r) => `Open details for ${r.name}`}
            />
          ) : (
            <p className="report-note">No listed school is within {radius} miles. Try a larger distance.</p>
          )}
          <p className="neighbor-note near-foot">
            Miles are straight lines, not driving distance; open a school and use Get Directions for the
            drive.{isPin ? ' Drag the pin on the map to try another spot.' : ''} The list ignores the map&rsquo;s filters. Out-of-state schools are listed only if they
            are within 25 miles of the Ohio line.
          </p>
        </div>
      </div>
    </div>
  );
}
