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
const HUB_LINKS: { label: string; url: string }[] = [
  { label: 'Ohio Counties Hub', url: 'https://mikecostarella.github.io/OhioCounties/' },
  { label: 'MyWebSite', url: 'https://mikecostarella.github.io/MyWebSite/' },
  { label: 'Statehouse Home', url: 'https://mikecostarella.github.io/StatehouseHome/' },
  { label: 'GitHub Repository', url: GITHUB_REPO_URL },
  { label: 'GitHub Actions', url: `${GITHUB_REPO_URL}/actions` },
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
            <label className="menu-check" key={t}>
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
            <label className="menu-check" key={c}>
              <input
                type="checkbox"
                checked={filters.controls.has(c)}
                onChange={() => toggleControl(c)}
              />
              {c}
            </label>
          ))}
          <button className="menu-btn" onClick={onResetFilters}>
            Reset All
          </button>
          <button className="menu-btn secondary" onClick={onExport}>
            &#11015; Export CSV
          </button>
        </div>
      )}

      {/* ── LAYERS ── */}
      {sec('layers', 'Layers')}
      {expanded.has('layers') && (
        <div className="accordion-body">
          <BaseMapPicker
            value={baseMap}
            onChange={onSetBaseMap}
            optionClassName="menu-check"
            titleClassName="menu-group-title"
            hints={false}
          />
          <div className="menu-group-title">Boundary Overlays</div>
          {BOUNDARY_LAYERS.map((layer) => (
            <label className="menu-check" key={layer.id}>
              <input
                type="checkbox"
                checked={activeBoundaries.has(layer.id)}
                onChange={() => onToggleBoundary(layer.id)}
              />
              <span className="boundary-swatch" style={{ background: layer.color }} />
              {layer.label}
            </label>
          ))}
          <button className="menu-btn" onClick={onLocate}>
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
            >
              {l.label} <span aria-hidden="true">&#8599;</span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
