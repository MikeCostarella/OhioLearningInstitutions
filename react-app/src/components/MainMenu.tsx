import { useState, useEffect, useRef } from 'react';
import { BOUNDARY_LAYERS, type BoundaryLayerId } from '../data/boundaries';
import BaseMapPicker from '../vendor/basemaps/BaseMapPicker';
import type { BaseMapId } from '../vendor/basemaps/basemaps';
import { TABS, type AppView } from '../routes';

type SectionId = 'views' | 'layers' | 'education' | 'pages' | 'links';

const GITHUB_REPO_URL = 'https://github.com/MikeCostarella/OhioLearningInstitutions';

// Fleet standard (hub-links): every app links back to the hubs.
const HUB_LINKS: { label: string; url: string; hint: string }[] = [
  { label: 'Ohio Counties Hub', url: 'https://mikecostarella.github.io/OhioCounties/', hint: 'Open the Ohio Counties hub: every county and its apps (new tab)' },
  { label: 'MyWebSite', url: 'https://mikecostarella.github.io/MyWebSite/', hint: 'Open Mike Costarella\u2019s site, the index of all these apps (new tab)' },
  { label: 'GitHub Repository', url: GITHUB_REPO_URL, hint: 'Open this app\u2019s source code on GitHub (new tab)' },
  { label: 'GitHub Actions', url: `${GITHUB_REPO_URL}/actions`, hint: 'Open this app\u2019s build and deploy history on GitHub (new tab)' },
];

// The fleet's other education apps: the higher-education companions and the two
// K-12 apps. Not part of the fleet-wide My Ohio Pages list; it is the short list
// of apps that go with this one.
const EDUCATION_APPS: { label: string; url: string; hint: string }[] = [
  { label: 'College Majors', url: 'https://mikecostarella.github.io/OhioCollegeMajors/', hint: 'Open College Majors: which majors can be earned where, built on federal IPEDS completions (new tab)' },
  { label: 'IR Reporting Sandbox', url: 'https://mikecostarella.github.io/IR_ReportingSandbox/', hint: 'Open IR Reporting Sandbox: how college records become IPEDS and Ohio HEI files, on synthetic data (new tab)' },
  { label: 'School Districts', url: 'https://mikecostarella.github.io/OhioSchoolDistricts/', hint: 'Open School Districts: Ohio K-12 districts, with boundaries, report cards, spending and revenue (new tab)' },
  { label: 'Schools', url: 'https://mikecostarella.github.io/OhioSchools/', hint: 'Open Schools: every Ohio K-12 school, public and private, with enrollment and ratings (new tab)' },
];

// Statewide "State of Ohio" apps, the same list in every fleet app's My Ohio Pages section.
const OHIO_PAGES: { label: string; url: string }[] = [
  { label: 'Ambulance Services', url: 'https://mikecostarella.github.io/OhioAmbulanceServices/' },
  { label: 'Animal Facilities', url: 'https://mikecostarella.github.io/OhioAnimalFacilities/' },
  { label: 'Brownfields', url: 'https://mikecostarella.github.io/OhioBrownfields/' },
  { label: 'Cannabis Licenses', url: 'https://mikecostarella.github.io/OhioCannabisLicenses/' },
  { label: 'College Majors', url: 'https://mikecostarella.github.io/OhioCollegeMajors/' },
  { label: 'Corrections', url: 'https://mikecostarella.github.io/OhioCorrections/' },
  { label: 'Counties Hub', url: 'https://mikecostarella.github.io/OhioCounties/' },
  { label: 'Courts', url: 'https://mikecostarella.github.io/OhioCourts/' },
  { label: 'Data Centers', url: 'https://mikecostarella.github.io/OhioDataCenters/' },
  { label: 'Elections (ballots)', url: 'https://mikecostarella.github.io/OhioElections/' },
  { label: 'Farmland', url: 'https://mikecostarella.github.io/OhioFarmland/' },
  { label: 'Health Insurers', url: 'https://mikecostarella.github.io/OhioHealthInsurers/' },
  { label: 'Hospitals', url: 'https://mikecostarella.github.io/OhioHospitals/' },
  { label: 'Income Tax Map', url: 'https://mikecostarella.github.io/OhioIncomeTaxes/' },
  { label: 'Jurisdictions', url: 'https://mikecostarella.github.io/OhioJurisdictions/' },
  { label: 'Learning Institutions', url: 'https://mikecostarella.github.io/OhioLearningInstitutions/' },
  { label: 'Legislation', url: 'https://mikecostarella.github.io/OhioLegislation/' },
  { label: 'Liquor Permits', url: 'https://mikecostarella.github.io/OhioLiquorPermits/' },
  { label: 'Population', url: 'https://mikecostarella.github.io/OhioPopulation/' },
  { label: 'Property Taxes', url: 'https://mikecostarella.github.io/OhioPropertyTaxes/' },
  { label: 'Public Libraries', url: 'https://mikecostarella.github.io/OhioLibraries/' },
  { label: 'Public Water Systems', url: 'https://mikecostarella.github.io/OhioPublicWaterSystems/' },
  { label: 'School Districts', url: 'https://mikecostarella.github.io/OhioSchoolDistricts/' },
  { label: 'Schools', url: 'https://mikecostarella.github.io/OhioSchools/' },
  { label: 'Sports Venues', url: 'https://mikecostarella.github.io/OhioSportsVenues/' },
  { label: 'State Vendors', url: 'https://mikecostarella.github.io/OhioStateVendors/' },
  { label: 'Townships', url: 'https://mikecostarella.github.io/OhioTownships/' },
  { label: 'Vehicle Registrations', url: 'https://mikecostarella.github.io/OhioVehicleRegistrations/' },
];

interface MainMenuProps {
  open: boolean;
  onClose: () => void;
  view: AppView;
  onViewChange: (v: AppView) => void;
  /** Base map choice and its setter (useBaseMap in App). */
  baseMap: BaseMapId;
  onSetBaseMap: (id: BaseMapId) => void;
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
      {/* Statehouse Home is always the first menu item (FleetStandards: statehouse-home). */}
      <a className="menu-link" href="https://mikecostarella.github.io/StatehouseHome/" target="_blank" rel="noopener" title="Open Statehouse Home, the home page for all the Ohio apps (new tab)">
        Statehouse Home <span aria-hidden="true">&#8599;</span>
      </a>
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

      {/* ── EDUCATION APPS ── */}
      {sec('education', 'Education Apps')}
      {expanded.has('education') && (
        <div className="accordion-body">
          {EDUCATION_APPS.map((l) => (
            <a className="menu-link" key={l.url} href={l.url} target="_blank" rel="noopener" title={l.hint}>
              {l.label} <span aria-hidden="true">&#8599;</span>
            </a>
          ))}
        </div>
      )}

      {/* ── MY OHIO PAGES ── */}
      {sec('pages', 'My Ohio Pages')}
      {expanded.has('pages') && (
        <div className="accordion-body">
          {OHIO_PAGES.map((l) => (
            <a className="menu-link" key={l.url} href={l.url} target="_blank" rel="noopener" title={`Open ${l.label} (new tab)`}>
              {l.label} <span aria-hidden="true">&#8599;</span>
            </a>
          ))}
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
