import { useState, useEffect, useRef } from 'react';
import { ALL_TYPES, ALL_CONTROLS } from '../types';
import type { Filters, InstitutionType, Control } from '../types';
import { BOUNDARY_LAYERS, type BoundaryLayerId } from '../data/boundaries';
import BaseMapPicker from '../vendor/basemaps/BaseMapPicker';
import type { BaseMapId } from '../vendor/basemaps/basemaps';
import { TABS, type AppView } from '../routes';

type SectionId = 'views' | 'filters' | 'layers' | 'links';

const GITHUB_REPO_URL = 'https://github.com/MikeCostarella/OhioLearningInstitutions';

// Fleet standard (hub-links): every app links back to the hubs.
const HUB_LINKS: { label: string; url: string; hint: string }[] = [
  { label: 'Ohio Counties Hub', url: 'https://mikecostarella.github.io/OhioCounties/', hint: 'Open the Ohio Counties hub: every county and its apps (new tab)' },
  { label: 'MyWebSite', url: 'https://mikecostarella.github.io/MyWebSite/', hint: 'Open Mike Costarella\u2019s site, the index of all these apps (new tab)' },
  { label: 'Statehouse Home', url: 'https://mikecostarella.github.io/StatehouseHome/', hint: 'Open Statehouse Home (new tab)' },
  { label: 'GitHub Repository', url: GITHUB_REPO_URL, hint: 'Open this app\u2019s source code on GitHub (new tab)' },
  { label: 'GitHub Actions', url: `${GITHUB_REPO_URL}/actions`, hint: 'Open this app\u2019s build and deploy history on GitHub (new tab)' },
];

interface MainMenuProps {
  open: boolean;
  onClose: () => void;
  view: AppView;
  onViewChange: (v: AppView) => void;
  /** Base map choice and its setter (useBaseMap in App). */
  baseMap: BaseMapId;
  onSetBaseMap: (id: BaseMapId) => void;
  filters: Filters;
  onFiltersChange: (f: Filters) => void;
  onResetFilters: () => void;
  onExport: () => void;
  activeBoundaries: Set<BoundaryLayerId>;
  onToggleBoundary: (id: BoundaryLayerId) => void;
  showNeighbors: boolean;
  onToggleNeighbors: () => void;
  neighborCount: number;
  onLocate: () => void;
}

export default function MainMenu({
  open,
  onClose,
  view,
  onViewChange,
  baseMap,
  onSetBaseMap,
  filters,
  onFiltersChange,
  onResetFilters,
  onExport,
  activeBoundaries,
  onToggleBoundary,
  showNeighbors,
  onToggleNeighbors,
  neighborCount,
  onLocate,
}: MainMenuProps) {
  // Which accordion sections are expanded. Views open by default.
  const [expanded, setExpanded] = useState<Set<SectionId>>(new Set(['views']));
  const menuRef = useRef<HTMLDivElement | null>(null);

  // Close on Escape and on outside click.
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    function onDown(e: MouseEvent) {
      const target = e.target as Element;
      // The menu button toggles the menu itself; closing here as well would
      // make its click reopen it.
      if (target.closest('.menu-button')) return;
      if (menuRef.current && !menuRef.current.contains(target)) {
        onClose();
      }
    }
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
    };
  }, [open, onClose]);

  function toggleSection(id: SectionId) {
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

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

  if (!open) return null;

  const sec = (id: SectionId, label: string) => (
    <button
      className={`accordion-head ${expanded.has(id) ? 'open' : ''}`}
      onClick={() => toggleSection(id)}
      title={expanded.has(id) ? `Collapse the ${label} section` : `Expand the ${label} section`}
      aria-expanded={expanded.has(id)}
    >
      <span>{label}</span>
      <span className="accordion-chevron">&#9656;</span>
    </button>
  );

  return (
    <div id="main-menu" ref={menuRef} role="menu">
      {/* ── VIEWS ── */}
      {sec('views', 'Views')}
      {expanded.has('views') && (
        <div className="accordion-body">
          {TABS.map((t) => (
            <button
              key={t.id}
              className={`menu-option ${view === t.id ? 'selected' : ''}`}
              title={t.hint}
              onClick={() => onViewChange(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      {/* ── FILTERS ── */}
      {sec('filters', 'Filters')}
      {expanded.has('filters') && (
        <div className="accordion-body">
          <div className="menu-group-title">Institution Type</div>
          {ALL_TYPES.map((t) => (
            <label className="menu-check" key={t} title={`Show or hide ${t} institutions`}>
              <input
                type="checkbox"
                checked={filters.types.has(t)}
                onChange={() => toggleType(t)}
              />
              {t}
            </label>
          ))}
          <div className="menu-group-title">Control</div>
          {ALL_CONTROLS.map((c) => (
            <label className="menu-check" key={c} title={`Show or hide ${c.toLowerCase()} institutions`}>
              <input
                type="checkbox"
                checked={filters.controls.has(c)}
                onChange={() => toggleControl(c)}
              />
              {c}
            </label>
          ))}
          <button className="menu-btn" title="Turn every filter off and show all institutions" onClick={onResetFilters}>
            Reset All
          </button>
          <button className="menu-btn secondary" title="Download the institutions now showing as a CSV file that opens in Excel" onClick={onExport}>
            &#11015; Export CSV
          </button>
        </div>
      )}

      {/* ── LAYERS ── */}
      {sec('layers', 'Layers')}
      {expanded.has('layers') && (
        <div className="accordion-body">
          <div title="Choose the map background: streets, aerial photo, or aerial photo with labels">
            <BaseMapPicker
              value={baseMap}
              onChange={onSetBaseMap}
              optionClassName="menu-check"
              titleClassName="menu-group-title"
              hints={false}
            />
          </div>
          <div className="menu-group-title">Boundary Overlays</div>
          {BOUNDARY_LAYERS.map((layer) => (
            <label className="menu-check" key={layer.id} title={`Draw or hide the ${layer.label.toLowerCase()} boundary lines on the map`}>
              <input
                type="checkbox"
                checked={activeBoundaries.has(layer.id)}
                onChange={() => onToggleBoundary(layer.id)}
              />
              <span className="boundary-swatch" style={{ background: layer.color }} />
              {layer.label}
            </label>
          ))}
          <div className="menu-group-title">Context</div>
          <label
            className="menu-check"
            title="Draw the out-of-state colleges within 25 miles of Ohio as gray markers. They are not counted in the Ohio totals"
          >
            <input type="checkbox" checked={showNeighbors} onChange={onToggleNeighbors} />
            <span className="neighbor-swatch" />
            Nearby out-of-state schools ({neighborCount})
          </label>
          <button className="menu-btn" title="Show where you are on the map (your browser will ask permission)" onClick={onLocate}>
            &#128205; Locate Me
          </button>
        </div>
      )}

      {/* ── LINKS ── */}
      {sec('links', 'Links')}
      {expanded.has('links') && (
        <div className="accordion-body">
          {HUB_LINKS.map((l) => (
            <a
              className="menu-link"
              key={l.url}
              href={l.url}
              target="_blank"
              rel="noopener"
              title={l.hint}
            >
              {l.label} <span aria-hidden="true">&#8599;</span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
