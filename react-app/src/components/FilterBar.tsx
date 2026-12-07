import { useState } from 'react';
import { ALL_TYPES, ALL_CONTROLS } from '../types';
import type { Filters, InstitutionType, Control } from '../types';
import { TYPE_BADGE_COLOR, CONTROL_COLOR } from '../utils/icons';
import { COUNTIES, institutions } from '../data';
import { UNDERGRAD, levelName, type Programs } from '../data/programs';
import FieldPicker from './FieldPicker';
import { GRAD_RATE_CHOICES, NET_PRICE_CHOICES, money } from '../data/outcomes';

interface FilterBarProps {
  filters: Filters;
  onChange: (f: Filters) => void;
  onReset: () => void;
  shown: number;
  total: number;
  /** Fields of study by school; null until the file has loaded. */
  programs: Programs | null;
}

/**
 * The strip under the tabs, on every tab: a Filters button that opens the
 * filter choices, and a chip for each filter that is on. A chip's x turns that
 * one off; Clear all turns them all off. The Legend's check boxes on the Map
 * tab change the same filters.
 */
export default function FilterBar({ filters, onChange, onReset, shown, total, programs }: FilterBarProps) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null);
  // The address already carries the filters (utils/filterUrl.ts); this is for
  // phones and the installed app, where there is no address bar to copy from.
  function copyLink() {
    const done = (ok: boolean) => {
      setCopied(ok ? 'yes' : 'no');
      window.setTimeout(() => setCopied(null), 2500);
    };
    if (!navigator.clipboard) return done(false);
    navigator.clipboard.writeText(window.location.href).then(
      () => done(true),
      () => done(false)
    );
  }

  const typesOn = filters.types.size < ALL_TYPES.length;
  const controlsOn = filters.controls.size < ALL_CONTROLS.length;
  const countyOn = filters.county !== null;
  const fieldOn = filters.field !== null;
  const levelOn = filters.level !== null;
  const priceOn = filters.maxNetPrice !== null;
  const gradOn = filters.minGradRate !== null;
  const nearOn = filters.near !== null;
  const anyOn = typesOn || controlsOn || countyOn || fieldOn || levelOn || priceOn || gradOn || nearOn;

  function toggleType(t: InstitutionType) {
    const types = new Set(filters.types);
    types.has(t) ? types.delete(t) : types.add(t);
    onChange({ ...filters, types });
  }
  function toggleControl(c: Control) {
    const controls = new Set(filters.controls);
    controls.has(c) ? controls.delete(c) : controls.add(c);
    onChange({ ...filters, controls });
  }
  // Removing a chip drops that value; dropping the last one would show
  // nothing, so that clears the whole group instead.
  function removeType(t: InstitutionType) {
    const types = new Set(filters.types);
    types.delete(t);
    onChange({ ...filters, types: types.size ? types : new Set(ALL_TYPES) });
  }
  function removeControl(c: Control) {
    const controls = new Set(filters.controls);
    controls.delete(c);
    onChange({ ...filters, controls: controls.size ? controls : new Set(ALL_CONTROLS) });
  }

  const onCount =
    (typesOn ? 1 : 0) + (controlsOn ? 1 : 0) + (countyOn ? 1 : 0) + (fieldOn ? 1 : 0) + (levelOn ? 1 : 0) +
    (priceOn ? 1 : 0) + (gradOn ? 1 : 0) + (nearOn ? 1 : 0);

  return (
    <div className="filter-bar">
      <div className="filter-row">
        <button
          type="button"
          className={`filter-toggle ${open ? 'open' : ''}`}
          aria-expanded={open}
          aria-controls="filter-panel"
          title={open ? 'Hide the filter choices' : 'Show the filter choices: field of study, degree level, net price, graduation rate, county, institution type and control'}
          onClick={() => setOpen((o) => !o)}
        >
          <span className="filter-chevron" aria-hidden="true">&#9656;</span>
          Filters{onCount > 0 ? ` (${onCount})` : ''}
        </button>

        <div className="filter-chips" aria-label="Filters that are on">
          {!anyOn && <span className="filter-none">No filters on</span>}
          {typesOn && filters.types.size === 0 && <span className="filter-chip empty">No types selected</span>}
          {typesOn &&
            ALL_TYPES.filter((t) => filters.types.has(t)).map((t) => (
              <span className="filter-chip" key={t}>
                <span className="chip-dot" style={{ background: TYPE_BADGE_COLOR[t] }} />
                {t}
                <button type="button" aria-label={`Remove ${t}`} title={`Stop showing ${t} institutions`} onClick={() => removeType(t)}>
                  &#10005;
                </button>
              </span>
            ))}
          {controlsOn && filters.controls.size === 0 && (
            <span className="filter-chip empty">No control selected</span>
          )}
          {controlsOn &&
            ALL_CONTROLS.filter((c) => filters.controls.has(c)).map((c) => (
              <span className="filter-chip" key={c}>
                <span className="chip-dot" style={{ background: CONTROL_COLOR[c] }} />
                {c}
                <button type="button" aria-label={`Remove ${c}`} title={`Stop showing ${c.toLowerCase()} institutions`} onClick={() => removeControl(c)}>
                  &#10005;
                </button>
              </span>
            ))}
          {fieldOn && (
            <span className="filter-chip">
              Studying: {filters.field!.code.length === 2 ? `All ${filters.field!.label}` : filters.field!.label}
              <button
                type="button"
                aria-label="Remove the field of study"
                title="Show schools whatever they teach"
                onClick={() => onChange({ ...filters, field: null })}
              >
                &#10005;
              </button>
            </span>
          )}
          {levelOn && (
            <span className="filter-chip">
              Level: {levelName(programs, filters.level)}
              <button
                type="button"
                aria-label="Remove the degree level"
                title="Show every degree level"
                onClick={() => onChange({ ...filters, level: null })}
              >
                &#10005;
              </button>
            </span>
          )}
          {nearOn && (
            <span className="filter-chip">
              Within {filters.near!.miles} miles of {filters.near!.label}
              <button
                type="button"
                aria-label="Remove the distance limit"
                title="Show schools at any distance"
                onClick={() => onChange({ ...filters, near: null })}
              >
                &#10005;
              </button>
            </span>
          )}
          {priceOn && (
            <span className="filter-chip">
              Net price up to {money(filters.maxNetPrice!)}
              <button
                type="button"
                aria-label="Remove the net price limit"
                title="Show schools at any price"
                onClick={() => onChange({ ...filters, maxNetPrice: null })}
              >
                &#10005;
              </button>
            </span>
          )}
          {gradOn && (
            <span className="filter-chip">
              Graduation rate {filters.minGradRate}% or more
              <button
                type="button"
                aria-label="Remove the graduation rate minimum"
                title="Show schools with any graduation rate"
                onClick={() => onChange({ ...filters, minGradRate: null })}
              >
                &#10005;
              </button>
            </span>
          )}
          {countyOn && (
            <span className="filter-chip">
              {filters.county} County
              <button
                type="button"
                aria-label={`Remove ${filters.county} County`}
                title="Show every county again"
                onClick={() => onChange({ ...filters, county: null })}
              >
                &#10005;
              </button>
            </span>
          )}
          {anyOn && (
            <button type="button" className="filter-clear" title="Turn every filter off and show all institutions" onClick={onReset}>
              Clear all
            </button>
          )}
          {anyOn && (
            <button
              type="button"
              className="filter-clear filter-copy"
              title={
                filters.near?.label === 'your location'
                  ? 'Copy a link to this search to send to someone. The distance from your location is left out of the link'
                  : 'Copy a link to this search to send to someone or bookmark'
              }
              onClick={copyLink}
            >
              {copied === 'yes' ? 'Link copied' : copied === 'no' ? 'Copy it from the address bar' : 'Copy link'}
            </button>
          )}
        </div>

        <span className="filter-count" title="Institutions passing the filters, out of all institutions">
          {shown} of {total} shown
        </span>
      </div>

      {open && (
        <div className="filter-panel" id="filter-panel">
          <div className="filter-group filter-group-wide">
            <label className="filter-group-title" htmlFor="filter-field">
              Field of study
            </label>
            <FieldPicker
              programs={programs}
              institutions={institutions}
              level={filters.level}
              onPick={(choice) => onChange({ ...filters, field: { code: choice.code, label: choice.label } })}
            />
          </div>
          <div className="filter-group">
            <label className="filter-group-title" htmlFor="filter-level">
              Degree level
            </label>
            <select
              id="filter-level"
              className="filter-select"
              title="Show only schools that awarded this level of degree or certificate"
              disabled={!programs}
              value={filters.level ?? ''}
              onChange={(e) => onChange({ ...filters, level: e.target.value === '' ? null : Number(e.target.value) })}
            >
              <option value="">Any level</option>
              <option value={UNDERGRAD}>Undergraduate (any)</option>
              {(programs?.levels ?? []).map((name, i) => (
                <option key={name} value={i}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <div className="filter-group">
            <label className="filter-group-title" htmlFor="filter-price">
              Net price
            </label>
            <select
              id="filter-price"
              className="filter-select"
              title="Show only schools whose average yearly price after grants (living costs included) is at or under this. Schools with no federal figure are hidden"
              value={filters.maxNetPrice ?? ''}
              onChange={(e) => onChange({ ...filters, maxNetPrice: e.target.value === '' ? null : Number(e.target.value) })}
            >
              <option value="">Any price</option>
              {NET_PRICE_CHOICES.map((n) => (
                <option key={n} value={n}>
                  Up to {money(n)}
                </option>
              ))}
            </select>
          </div>
          <div className="filter-group">
            <label className="filter-group-title" htmlFor="filter-grad">
              Graduation rate
            </label>
            <select
              id="filter-grad"
              className="filter-select"
              title="Show only schools where at least this share of full-time first-time students graduate. Schools with no federal figure are hidden"
              value={filters.minGradRate ?? ''}
              onChange={(e) => onChange({ ...filters, minGradRate: e.target.value === '' ? null : Number(e.target.value) })}
            >
              <option value="">Any rate</option>
              {GRAD_RATE_CHOICES.map((n) => (
                <option key={n} value={n}>
                  {n}% or more
                </option>
              ))}
            </select>
          </div>
          <div className="filter-group">
            <label className="filter-group-title" htmlFor="filter-county">
              County
            </label>
            <select
              id="filter-county"
              className="filter-select"
              title="Show only the institutions in one county"
              value={filters.county ?? ''}
              onChange={(e) => onChange({ ...filters, county: e.target.value || null })}
            >
              <option value="">All counties</option>
              {COUNTIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="filter-group">
            <div className="filter-group-title">Institution type</div>
            {ALL_TYPES.map((t) => (
              <button
                type="button"
                key={t}
                className={`filter-pill ${filters.types.has(t) ? 'on' : ''}`}
                aria-pressed={filters.types.has(t)}
                title={filters.types.has(t) ? `Showing ${t} institutions. Click to hide them` : `Hiding ${t} institutions. Click to show them`}
                onClick={() => toggleType(t)}
              >
                <span className="chip-dot" style={{ background: TYPE_BADGE_COLOR[t] }} />
                {t}
              </button>
            ))}
          </div>
          <div className="filter-group">
            <div className="filter-group-title">Control</div>
            {ALL_CONTROLS.map((c) => (
              <button
                type="button"
                key={c}
                className={`filter-pill ${filters.controls.has(c) ? 'on' : ''}`}
                aria-pressed={filters.controls.has(c)}
                title={filters.controls.has(c) ? `Showing ${c.toLowerCase()} institutions. Click to hide them` : `Hiding ${c.toLowerCase()} institutions. Click to show them`}
                onClick={() => toggleControl(c)}
              >
                <span className="chip-dot" style={{ background: CONTROL_COLOR[c] }} />
                {c}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
