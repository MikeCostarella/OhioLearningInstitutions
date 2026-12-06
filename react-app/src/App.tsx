import { useMemo, useState, useCallback, useEffect } from 'react';
import Header from './components/Header';
import MainMenu from './components/MainMenu';
import { useBaseMap } from './vendor/basemaps/useBaseMap';
import TotalsPanel from './components/TotalsPanel';
import Legend from './components/Legend';
import DetailModal from './components/DetailModal';
import MapView, { type UserLocation } from './components/MapView';
import ListView from './components/ListView';
import ReportsView from './components/ReportsView';
import FilterBar from './components/FilterBar';
import { TABS, parseHash, routeHash, type AppView, type ReportId, type Route } from './routes';
import Footer from './components/Footer';
import { institutions } from './data';
import { exportInstitutionsCSV } from './utils/csv';
import { findJurisdiction } from './utils/geo';
import { loadBoundary, BOUNDARY_LAYERS } from './data/boundaries';
import { ALL_TYPES, ALL_CONTROLS } from './types';
import type { Filters, Institution } from './types';
import type { BoundaryLayerId } from './data/boundaries';

function defaultFilters(): Filters {
  return {
    types: new Set(ALL_TYPES),
    controls: new Set(ALL_CONTROLS),
    county: null,
  };
}

export default function App() {
  const [filters, setFilters] = useState<Filters>(defaultFilters);
  // The tab and report live in the URL hash (#/view/list, #/report/counties) so
  // each can be linked to directly and the Back button moves between them.
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  const view = route.view;
  useEffect(() => {
    const onHash = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const navigate = useCallback((next: Route) => {
    setRoute(next);
    const hash = routeHash(next);
    if (window.location.hash !== hash) window.location.hash = hash;
  }, []);
  const setView = useCallback(
    (v: AppView) => navigate({ ...route, view: v }),
    [navigate, route]
  );
  const setReport = useCallback(
    (id: ReportId) => navigate({ view: 'reports', report: id }),
    [navigate]
  );
  const [baseMap, setBaseMap] = useBaseMap();
  const [menuOpen, setMenuOpen] = useState(false);
  const [selected, setSelected] = useState<Institution | null>(null);
  const [highlighted, setHighlighted] = useState<Institution | null>(null);
  const [flyTarget, setFlyTarget] = useState<Institution | null>(null);
  const [activeBoundaries, setActiveBoundaries] = useState<Set<BoundaryLayerId>>(
    () => new Set(BOUNDARY_LAYERS.map((l) => l.id))
  );
  const [locateRequest, setLocateRequest] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  // Mobile is treated as <=760px (matches the CSS breakpoint); used to start
  // the Legend/Totals panels collapsed on small screens.
  const isMobile =
    typeof window !== 'undefined' &&
    window.matchMedia('(max-width: 760px)').matches;

  const visible = useMemo(
    () =>
      institutions.filter(
        (i) =>
          filters.types.has(i.type) &&
          filters.controls.has(i.control) &&
          (filters.county === null || i.county === filters.county)
      ),
    [filters]
  );

  function handleGoToMap(inst: Institution) {
    setSelected(null);
    setView('map');
    setHighlighted(inst);
    setFlyTarget({ ...inst });
  }

  function toggleBoundary(id: BoundaryLayerId) {
    setActiveBoundaries((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  // A statewide app opens on the whole state. Location is asked for only when
  // Locate Me is pressed (as Near Me works in the other statewide apps).
  function handleLocate() {
    setView('map');
    setMenuOpen(false);
    setToast('Locating\u2026');
    setLocateRequest((n) => n + 1);
  }

  const handleLocated = useCallback((loc: UserLocation) => {
    if (!loc.inArea) {
      setToast('You appear to be outside Ohio \u2014 showing the whole state.');
      window.setTimeout(() => setToast(null), 4000);
      return;
    }
    loadBoundary('counties')
      .then((counties) => {
        const county = findJurisdiction(loc.lat, loc.lng, counties);
        setToast(county ? `You are here \u2014 ${county.name} County.` : 'You are here.');
      })
      .catch(() => setToast('You are here.'))
      .finally(() => window.setTimeout(() => setToast(null), 4000));
  }, []);

  const handleLocateError = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(null), 4000);
  }, []);

  return (
    <div id="app">
      <div id="header-wrap">
        <Header
          onToggleMenu={() => setMenuOpen((o) => !o)}
          menuOpen={menuOpen}
        />

        <MainMenu
          open={menuOpen}
          onClose={() => setMenuOpen(false)}
          view={view}
          onViewChange={(v) => {
            setView(v);
            setMenuOpen(false);
          }}
          baseMap={baseMap}
          onSetBaseMap={setBaseMap}
          filters={filters}
          onFiltersChange={setFilters}
          onResetFilters={() => setFilters(defaultFilters())}
          onExport={() => exportInstitutionsCSV(visible)}
          activeBoundaries={activeBoundaries}
          onToggleBoundary={toggleBoundary}
          onLocate={handleLocate}
        />
      </div>

      <nav className="tabs" role="tablist" aria-label="Views">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={view === t.id}
            className={view === t.id ? 'active' : ''}
            title={t.hint}
            onClick={() => setView(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>

      <FilterBar
        filters={filters}
        onChange={setFilters}
        onReset={() => setFilters(defaultFilters())}
        shown={visible.length}
        total={institutions.length}
      />

      <div id="content">
        {view === 'map' && (
          <MapView
            baseMap={baseMap}
            institutions={visible}
            highlighted={highlighted}
            flyTarget={flyTarget}
            activeBoundaries={activeBoundaries}
            locateRequest={locateRequest}
            onMarkerClick={setSelected}
            onLocated={handleLocated}
            onLocateError={handleLocateError}
          />
        )}
        {view === 'list' && <ListView institutions={visible} onSelect={setSelected} />}
        {view === 'reports' && (
          <ReportsView
            institutions={visible}
            totalCount={institutions.length}
            report={route.report}
            onReportChange={setReport}
            onSelect={setSelected}
          />
        )}

        {view === 'map' && (
          <div id="right-rail">
            <Legend defaultCollapsed={isMobile} />
            <TotalsPanel visible={visible} defaultCollapsed={isMobile} />
          </div>
        )}

        {toast && <div id="toast">{toast}</div>}
      </div>

      <Footer />

      <DetailModal
        institution={selected}
        onClose={() => setSelected(null)}
        onGoToMap={handleGoToMap}
      />
    </div>
  );
}
