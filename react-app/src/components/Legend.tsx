import Panel from './Panel';
import { ALL_TYPES, ALL_CONTROLS } from '../types';
import type { Filters, InstitutionType, Control } from '../types';
import { makeIconSVG, CONTROL_COLOR, NEIGHBOR_COLOR } from '../utils/icons';

interface LegendProps {
  defaultCollapsed?: boolean;
  /** The same filters as the filter bar; the check boxes change them. */
  filters: Filters;
  onFiltersChange: (f: Filters) => void;
  /** The out-of-state layer and its switch. */
  showNeighbors: boolean;
  onToggleNeighbors: () => void;
}

/**
 * The map key, which is also a set of filters: each row has a check box that
 * shows or hides that kind of marker.
 */
export default function Legend({
  defaultCollapsed,
  filters,
  onFiltersChange,
  showNeighbors,
  onToggleNeighbors,
}: LegendProps) {
  function toggleType(t: InstitutionType) {
    const types = new Set(filters.types);
    types.has(t) ? types.delete(t) : types.add(t);
    onFiltersChange({ ...filters, types });
  }
  function toggleControl(c: Control) {
    const controls = new Set(filters.controls);
    controls.has(c) ? controls.delete(c) : controls.add(c);
    onFiltersChange({ ...filters, controls });
  }

  return (
    <Panel id="legend" title="&#128506; LEGEND" defaultCollapsed={defaultCollapsed}>
      <div className="legend-section">
        <div className="legend-section-title">Institution Type</div>
        {ALL_TYPES.map((t) => {
          const on = filters.types.has(t);
          return (
            <label
              className={`legend-item legend-check ${on ? '' : 'off'}`}
              key={t}
              title={on ? `Showing ${t} institutions. Untick to hide them` : `Hiding ${t} institutions. Tick to show them`}
            >
              <input type="checkbox" checked={on} onChange={() => toggleType(t)} />
              <div
                className="legend-icon"
                dangerouslySetInnerHTML={{ __html: makeIconSVG(t, '#002868') }}
              />
              <span>{t}</span>
            </label>
          );
        })}
      </div>
      <div className="legend-section">
        <div className="legend-section-title">Control</div>
        {ALL_CONTROLS.map((c) => {
          const on = filters.controls.has(c);
          return (
            <label
              className={`legend-item legend-check ${on ? '' : 'off'}`}
              key={c}
              title={
                on
                  ? `Showing ${c.toLowerCase()} institutions. Untick to hide them`
                  : `Hiding ${c.toLowerCase()} institutions. Tick to show them`
              }
            >
              <input type="checkbox" checked={on} onChange={() => toggleControl(c)} />
              <div className="color-swatch" style={{ background: CONTROL_COLOR[c] }} />
              <span>{c}</span>
            </label>
          );
        })}
      </div>
      <div className="legend-section">
        <div className="legend-section-title">Out of state</div>
        <label
          className={`legend-item legend-check ${showNeighbors ? '' : 'off'}`}
          title={
            showNeighbors
              ? 'Showing out-of-state schools within 25 miles of Ohio. Untick to hide them'
              : 'Hiding out-of-state schools within 25 miles of Ohio. Tick to show them'
          }
        >
          <input type="checkbox" checked={showNeighbors} onChange={onToggleNeighbors} />
          <div
            className="legend-icon"
            dangerouslySetInnerHTML={{ __html: makeIconSVG('University', NEIGHBOR_COLOR) }}
          />
          <span>Gray: within 25 miles of Ohio</span>
        </label>
      </div>
      <div className="legend-section" style={{ marginBottom: 0 }}>
        <div className="legend-section-title">Tick to show or hide. Click any marker for details</div>
      </div>
    </Panel>
  );
}
