import { useEffect, useMemo, useState } from 'react';
import type { Filters, NearFilter } from '../types';
import { institutions } from '../data';
import { loadBoundary } from '../data/boundaries';
import { UNDERGRAD, type Programs } from '../data/programs';
import { NET_PRICE_CHOICES, money } from '../data/outcomes';
import { passesFilters } from '../utils/filtering';
import FieldPicker from './FieldPicker';

interface FindCollegeProps {
  open: boolean;
  /** The filters now on: the three answers start from them. */
  filters: Filters;
  programs: Programs | null;
  /** Where Locate me last put the visitor, if it has. */
  here: { lat: number; lng: number } | null;
  onApply: (f: Filters) => void;
  onClose: () => void;
}

const MILES = [25, 50, 100];

interface CountySpot {
  name: string;
  lat: number;
  lng: number;
}

/**
 * "Find a college": three plain questions (what to study, how far from home,
 * what you can pay) that set the same filters the Filters row holds. Every
 * question can be skipped. The button says how many schools match before it
 * is pressed.
 */
export default function FindCollege({ open, filters, programs, here, onApply, onClose }: FindCollegeProps) {
  const [draft, setDraft] = useState<Filters>(filters);
  const [miles, setMiles] = useState(filters.near?.miles ?? 50);
  const [county, setCounty] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  // All 88 counties with the label point of each (from the county map layer),
  // so a senior in a county with no campus can still pick home.
  const [counties, setCounties] = useState<CountySpot[]>([]);
  useEffect(() => {
    if (!open || counties.length > 0) return;
    loadBoundary('counties')
      .then((fc) => {
        const spots = fc.features
          .map((f) => f.properties as Record<string, unknown> | null)
          .filter((p): p is Record<string, unknown> => !!p && typeof p.labelLat === 'number' && typeof p.labelLon === 'number')
          .map((p) => ({ name: String(p.name), lat: p.labelLat as number, lng: p.labelLon as number }))
          .sort((a, b) => a.name.localeCompare(b.name));
        setCounties(spots);
      })
      .catch(() => {
        /* offline with no cached copy: Use my location still works */
      });
  }, [open, counties.length]);

  // Start from the filters as they are each time the dialog opens.
  useEffect(() => {
    if (open) {
      // Built for high-school seniors: with nothing picked yet, start on
      // undergraduate programs so graduate-only results stay out.
      setDraft(filters.level === null && filters.field === null ? { ...filters, level: UNDERGRAD } : filters);
      setMiles(filters.near?.miles ?? 50);
      setCounty('');
      setMessage(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const count = useMemo(
    () => institutions.filter((i) => passesFilters(i, draft, programs)).length,
    [draft, programs]
  );

  if (!open) return null;

  const setNear = (near: NearFilter | null) => setDraft((d) => ({ ...d, near }));

  function useMyLocation() {
    setCounty('');
    if (here) {
      setNear({ ...here, label: 'your location', miles });
      return;
    }
    if (!navigator.geolocation) {
      setMessage('This browser cannot share a location. Choose your county instead.');
      return;
    }
    setMessage('Locating…');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setMessage(null);
        setNear({ lat: pos.coords.latitude, lng: pos.coords.longitude, label: 'your location', miles });
      },
      () => setMessage('Could not get your location. Choose your county instead.'),
      { timeout: 10000, maximumAge: 600000 }
    );
  }

  function chooseCounty(name: string) {
    setCounty(name);
    setMessage(null);
    if (!name) {
      setNear(null);
      return;
    }
    const c = counties.find((x) => x.name === name);
    if (c) setNear({ lat: c.lat, lng: c.lng, label: `the middle of ${name} County`, miles });
  }

  function chooseMiles(n: number) {
    setMiles(n);
    setDraft((d) => (d.near ? { ...d, near: { ...d.near, miles: n } } : d));
  }

  const otherFilters =
    draft.types.size < 4 || draft.controls.size < 2 || draft.county !== null || draft.minGradRate !== null;

  return (
    <div id="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div id="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" className="find">
        <div id="modal-header">
          <div id="modal-title">Find a college</div>
          <button id="modal-close" type="button" aria-label="Close" title="Close without changing anything" onClick={onClose}>
            &times;
          </button>
        </div>
        <div id="modal-body">
          <p className="find-intro">Answer any of these. Skip what does not matter to you.</p>

          <div className="find-q">
            <div className="find-q-title">1. What do you want to study?</div>
            {draft.field ? (
              <div className="find-picked">
                <strong>{draft.field.code.length === 2 ? `All ${draft.field.label}` : draft.field.label}</strong>
                <button
                  type="button"
                  className="report-inline-btn"
                  title="Pick a different field of study, or none"
                  onClick={() => setDraft((d) => ({ ...d, field: null }))}
                >
                  Change
                </button>
              </div>
            ) : (
              <FieldPicker
                inputId="find-field"
                programs={programs}
                institutions={institutions}
                level={draft.level}
                onPick={(choice) => setDraft((d) => ({ ...d, field: { code: choice.code, label: choice.label } }))}
              />
            )}
            <label className="find-inline" htmlFor="find-level">
              Degree
              <select
                id="find-level"
                className="filter-select"
                title="The kind of degree or certificate you are after"
                disabled={!programs}
                value={draft.level ?? ''}
                onChange={(e) => setDraft((d) => ({ ...d, level: e.target.value === '' ? null : Number(e.target.value) }))}
              >
                <option value={UNDERGRAD}>Undergraduate (any)</option>
                {(programs?.levels ?? []).map((name, i) => (
                  <option key={name} value={i}>
                    {name}
                  </option>
                ))}
                <option value="">Any, graduate included</option>
              </select>
            </label>
          </div>

          <div className="find-q">
            <div className="find-q-title">2. How far from home?</div>
            <div className="find-row">
              <button
                type="button"
                className={`filter-pill ${draft.near?.label === 'your location' ? 'on' : ''}`}
                title="Measure from where you are now (your browser will ask permission)"
                onClick={useMyLocation}
              >
                Use my location
              </button>
              <span className="find-or">or</span>
              <select
                className="filter-select"
                aria-label="Your county"
                title="Measure from the middle of your county"
                value={county}
                disabled={counties.length === 0}
                onChange={(e) => chooseCounty(e.target.value)}
              >
                <option value="">Choose your county</option>
                {counties.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="find-row">
              {MILES.map((n) => (
                <button
                  type="button"
                  key={n}
                  className={`filter-pill ${draft.near && miles === n ? 'on' : ''}`}
                  aria-pressed={draft.near !== null && miles === n}
                  disabled={!draft.near}
                  title={draft.near ? `Schools within ${n} miles in a straight line` : 'Pick your location or county first'}
                  onClick={() => chooseMiles(n)}
                >
                  {n} miles
                </button>
              ))}
              <button
                type="button"
                className={`filter-pill ${draft.near ? '' : 'on'}`}
                aria-pressed={draft.near === null}
                title="Do not limit by distance"
                onClick={() => {
                  setCounty('');
                  setNear(null);
                }}
              >
                Anywhere in Ohio
              </button>
            </div>
            {draft.near && (
              <div className="find-note">
                Within {draft.near.miles} miles of {draft.near.label}, in a straight line.
              </div>
            )}
            {message && <div className="find-note">{message}</div>}
          </div>

          <div className="find-q">
            <div className="find-q-title">3. What can you pay for a year?</div>
            <select
              className="filter-select"
              aria-label="Most you can pay for a year"
              title="Compared with each school's average net price: tuition, fees, books, housing and food, minus grants and scholarships"
              value={draft.maxNetPrice ?? ''}
              onChange={(e) => setDraft((d) => ({ ...d, maxNetPrice: e.target.value === '' ? null : Number(e.target.value) }))}
            >
              <option value="">Any price</option>
              {NET_PRICE_CHOICES.map((n) => (
                <option key={n} value={n}>
                  Up to {money(n)}
                </option>
              ))}
            </select>
            <div className="find-note">
              This uses each school&rsquo;s average price after grants, living costs included. Yours may be
              lower or higher.
            </div>
          </div>

          {otherFilters && (
            <div className="find-note">Other filters you already set (type, control, county or graduation rate) still apply.</div>
          )}

          <div className="find-actions">
            <button
              type="button"
              className="modal-link-btn btn-primary"
              title="Show these schools in the List, ranked, with cost and outcomes"
              disabled={count === 0}
              onClick={() => onApply(draft)}
            >
              {count === 0 ? 'No schools match' : `Show ${count} ${count === 1 ? 'school' : 'schools'}`}
            </button>
            <button
              type="button"
              className="modal-link-btn btn-city"
              title="Clear the three answers"
              onClick={() => {
                setCounty('');
                setDraft((d) => ({ ...d, field: null, level: UNDERGRAD, near: null, maxNetPrice: null }));
              }}
            >
              Start over
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
