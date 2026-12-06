import { useMemo, useState, useCallback, useEffect } from 'react';
import Header from './components/Header';
import MainMenu from './components/MainMenu';
import { useBaseMap } from './vendor/basemaps/useBaseMap';
import TotalsPanel from './components/TotalsPanel';
import Legend from './components/Legend';
import DetailModal from './components/DetailModal';
import MapView, { type UserLocation, type MapPoint } from './components/MapView';
import ListView from './components/ListView';
import ReportsView from './components/ReportsView';
import FilterBar from './components/FilterBar';
import NeighborDetail from './components/NeighborDetail';
import { TABS, parseHash, routeHash, type AppView, type ReportId, type Route } from './routes';
import Footer from './components/Footer';
import { institutions, neighbors } from './data';
import { exportInstitutionsCSV } from './utils/csv';
import { findJurisdiction } from './utils/geo';
import { loadBoundary, BOUNDARY_LAYERS } from './data/boundaries';
import { ALL_TYPES, ALL_CONTROLS } from './types';
import type { Filters, Institution, Neighbor } from './types';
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
  const [highlighted, setHighlighted] = useState<MapPoint | null>(null);
  const [flyTarget, setFlyTarget] = useState<MapPoint | null>(null);
  // Out-of-state schools near Ohio: a context layer, on when the app opens.
  const [showNeighbors, setShowNeighbors] = useState(true);
  const [selectedNeighbor, setSelectedNeighbor] = useState<Neighbor | null>(null);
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

  function handleNeighborGoToMap(n: Neighbor) {
    setSelectedNeighbor(null);
    setShowNeighbors(true);
    setView('map');
    setHighlighted(n);
    setFlyTarget({ lat: n.lat, lng: n.lng });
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
          activeBoundaries={activeBoundaries}
          onToggleBoundary={toggleBoundary}
          showNeighbors={showNeighbors}
          onToggleNeighbors={() => setShowNeighbors((s) => !s)}
          neighborCount={neighbors.length}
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
            neighbors={showNeighbors ? neighbors : []}
            onNeighborClick={setSelectedNeighbor}
            highlighted={highlighted}
            flyTarget={flyTarget}
            activeBoundaries={activeBoundaries}
            locateRequest={locateRequest}
            onMarkerClick={setSelected}
            onLocated={handleLocated}
            onLocateError={handleLocateError}
          />
        )}
        {view === 'list' && (
          <ListView
            institutions={visible}
            onSelect={setSelected}
            onExport={exportInstitutionsCSV}
          />
        )}
        {view === 'reports' && (
          <ReportsView
            institutions={visible}
            totalCount={institutions.length}
            report={route.report}
            onReportChange={setReport}
            onSelect={setSelected}
            onSelectNeighbor={setSelectedNeighbor}
            showNeighbors={showNeighbors}
            onToggleNeighbors={() => setShowNeighbors((s) => !s)}
          />
        )}

        {view === 'map' && (
          <button
            type="button"
            id="locate-button"
            title="You are here: show where you are on the map (your browser will ask permission)"
            aria-label="Locate me"
            onClick={handleLocate}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <circle cx="12" cy="12" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" />
              <circle cx="12" cy="12" r="2.5" fill="currentColor" />
              <path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <span>Locate me</span>
          </button>
        )}

        {view === 'map' && (
          <div id="right-rail">
            <Legend
              defaultCollapsed={isMobile}
              filters={filters}
              onFiltersChange={setFilters}
              showNeighbors={showNeighbors}
              onToggleNeighbors={() => setShowNeighbors((s) => !s)}
            />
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

      <NeighborDetail
        neighbor={selectedNeighbor}
        onClose={() => setSelectedNeighbor(null)}
        onGoToMap={handleNeighborGoToMap}
      />
    </div>
  );
}
