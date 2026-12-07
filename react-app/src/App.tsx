import { useMemo, useState, useCallback, useEffect, useRef } from 'react';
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
import YouAreHereDetail from './components/YouAreHereDetail';
import { TABS, parseHash, routeHash, type AppView, type ReportId, type Route } from './routes';
import Footer from './components/Footer';
import { institutions, neighbors } from './data';
import { loadPrograms, type Programs } from './data/programs';
import { passesFilters } from './utils/filtering';
import FindCollege from './components/FindCollege';
import { filtersToQuery, queryOf, queryToFilters } from './utils/filterUrl';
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
    field: null,
    level: null,
    maxNetPrice: null,
    minGradRate: null,
    near: null,
  };
}

export default function App() {
  // The filters ride in the URL after the route (see utils/filterUrl.ts), so a
  // search can be bookmarked or sent to someone.
  const [filters, setFilters] = useState<Filters>(() => queryToFilters(queryOf(window.location.hash)).filters);
  // The tab and report live in the URL hash (#/view/list, #/report/counties) so
  // each can be linked to directly and the Back button moves between them.
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  const view = route.view;
  useEffect(() => {
    const onHash = () => {
      const hash = window.location.hash;
      if (/^#\/?find\b/.test(hash)) return;
      setRoute(parseHash(hash));
      // A link with different filters was opened in this tab (or Back was pressed).
      const next = queryToFilters(queryOf(hash));
      // Not when the app wrote this address itself (a tab change).
      if (hash !== ownHash.current && queryOf(hash) !== urlQuery.current) {
        urlQuery.current = queryOf(hash);
        setFilters(next.filters);
        setListColumns(next.cols);
      }
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const navigate = useCallback((next: Route) => {
    setRoute(next);
    const hash = routeHash(next) + urlQuery.current;
    ownHash.current = hash;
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
  // Where the visitor is (after Locate me), and whether its dialog is open.
  const [userLocation, setUserLocation] = useState<UserLocation | null>(null);
  // Which spot's dialog is open: the visitor's fix, or a pin they dropped to
  // see what living somewhere else would put within reach.
  const [placeOpen, setPlaceOpen] = useState<'here' | 'pin' | null>(null);
  const openHere = useCallback(() => setPlaceOpen('here'), []);
  const [pin, setPin] = useState<MapPoint | null>(null);
  const [placingPin, setPlacingPin] = useState(false);
  const openPin = useCallback(() => setPlaceOpen('pin'), []);
  const handlePinSet = useCallback((lat: number, lng: number, placed: boolean) => {
    setPin({ lat, lng });
    setPlacingPin(false);
    setToast(null);
    // A fresh pin opens its details at once; a dragged one waits for a click.
    if (placed) setPlaceOpen('pin');
  }, []);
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

  // Fields of study by school: a large file, fetched once after first paint.
  const [programs, setPrograms] = useState<Programs | null>(null);
  useEffect(() => {
    let alive = true;
    loadPrograms()
      .then((p) => {
        if (alive) setPrograms(p);
      })
      .catch(() => {
        /* offline with no cached copy: the field-of-study filter stays disabled */
      });
    return () => {
      alive = false;
    };
  }, []);

  const visible = useMemo(
    () => institutions.filter((i) => passesFilters(i, filters, programs)),
    [filters, programs]
  );
  // The same schools before the field-of-study filter: what the Fields of
  // study report ranks, so picking a field there does not empty the report.
  const visibleAnyField = useMemo(
    () => institutions.filter((i) => passesFilters(i, filters, programs, true)),
    [filters, programs]
  );

  // "Find a college": three questions that set the filters. #/find opens it,
  // so a link can drop a visitor straight into the questions.
  const [findOpen, setFindOpen] = useState(() => /^#\/?find\b/.test(window.location.hash));
  useEffect(() => {
    const onHash = () => {
      if (/^#\/?find\b/.test(window.location.hash)) setFindOpen(true);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const closeFind = useCallback(() => {
    setFindOpen(false);
    if (/^#\/?find\b/.test(window.location.hash)) {
      ownHash.current = routeHash(route) + urlQuery.current;
      window.location.hash = ownHash.current;
    }
  }, [route]);
  // Which columns the List shows; Find a college switches it to cost.
  const [listColumns, setListColumns] = useState<'basics' | 'cost'>(
    () => queryToFilters(queryOf(window.location.hash)).cols
  );
  // Keep the address in step with the filters. replaceState, so changing a
  // filter does not add a Back step and does not fire hashchange.
  const urlQuery = useRef(queryOf(window.location.hash));
  // The last address the app set itself, so its own tab changes are not
  // mistaken for a pasted link.
  const ownHash = useRef('');
  useEffect(() => {
    const query = filtersToQuery(filters, listColumns);
    urlQuery.current = query;
    const hash = routeHash(route) + query;
    if (window.location.hash !== hash && !/^#\/?find\b/.test(window.location.hash)) {
      window.history.replaceState(null, '', hash);
    }
  }, [filters, listColumns, route]);
  // A field that came from the URL has only its code: name it once the
  // programs file is in.
  useEffect(() => {
    if (!programs || !filters.field || filters.field.label !== filters.field.code) return;
    const code = filters.field.code;
    const label = code.length === 2 ? programs.families[code] : programs.fields[code];
    setFilters((f) => ({ ...f, field: label ? { code, label } : null }));
  }, [programs, filters.field]);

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
    setUserLocation(loc);
    if (!loc.inArea) {
      setToast('You appear to be outside Ohio \u2014 showing the whole state.');
      window.setTimeout(() => setToast(null), 4000);
      return;
    }
    loadBoundary('counties')
      .then((counties) => {
        const county = findJurisdiction(loc.lat, loc.lng, counties);
        setToast(
          county
            ? `You are here \u2014 ${county.name} County. Click the pin for what is near you.`
            : 'You are here. Click the pin for what is near you.'
        );
      })
      .catch(() => setToast('You are here.'))
      .finally(() => window.setTimeout(() => setToast(null), 6000));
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
        <button
          type="button"
          className="find-button"
          title="Answer three questions (what to study, how far from home, what you can pay) and see the schools that fit"
          onClick={() => setFindOpen(true)}
        >
          Find a college
        </button>
      </nav>

      <FilterBar
        filters={filters}
        onChange={setFilters}
        onReset={() => setFilters(defaultFilters())}
        shown={visible.length}
        total={institutions.length}
        programs={programs}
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
            userLocation={userLocation}
            onUserClick={openHere}
            pin={pin}
            placingPin={placingPin}
            onPinSet={handlePinSet}
            onPinClick={openPin}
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
            programs={programs}
            field={filters.field}
            level={filters.level}
            near={filters.near}
            columnSet={listColumns}
            onColumnSet={setListColumns}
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
            programs={programs}
            fieldInstitutions={visibleAnyField}
            level={filters.level}
            onPickField={(choice) => {
              setFilters({ ...filters, field: choice });
              setView('list');
            }}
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
          <button
            type="button"
            id="pin-button"
            className={placingPin ? 'active' : ''}
            aria-pressed={placingPin}
            title={
              placingPin
                ? 'Now click the map where you want the pin. Click here again to cancel'
                : pin
                  ? 'Move the pin: click here, then click the map. See what is near any spot, for example a place you might live'
                  : 'Drop a pin: click here, then click the map. See what is near any spot, for example a place you might live'
            }
            onClick={() => {
              const next = !placingPin;
              setPlacingPin(next);
              setToast(next ? 'Click the map where you want the pin.' : null);
            }}
          >
            <svg viewBox="0 0 32 42" width="13" height="17" aria-hidden="true">
              <path
                d="M16 0C7.16 0 0 7.16 0 16c0 11 16 26 16 26s16-15 16-26C32 7.16 24.84 0 16 0z"
                fill="currentColor"
              />
              <circle cx="16" cy="16" r="6" fill="#ffffff" />
            </svg>
            <span>{placingPin ? 'Click the map...' : pin ? 'Move pin' : 'Drop a pin'}</span>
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
        programs={programs}
        field={filters.field}
        level={filters.level}
      />

      <FindCollege
        open={findOpen}
        filters={filters}
        programs={programs}
        here={userLocation && userLocation.inArea ? { lat: userLocation.lat, lng: userLocation.lng } : null}
        onApply={(f) => {
          setFilters(f);
          setListColumns('cost');
          setFindOpen(false);
          navigate({ ...route, view: 'list' });
        }}
        onClose={closeFind}
      />

      <YouAreHereDetail
        kind={placeOpen === 'pin' ? 'pin' : 'here'}
        location={placeOpen === 'pin' ? pin : placeOpen === 'here' ? userLocation : null}
        onRemovePin={() => {
          setPin(null);
          setPlaceOpen(null);
        }}
        onClose={() => setPlaceOpen(null)}
        onSelect={setSelected}
        onSelectNeighbor={setSelectedNeighbor}
      />

      <NeighborDetail
        neighbor={selectedNeighbor}
        onClose={() => setSelectedNeighbor(null)}
        onGoToMap={handleNeighborGoToMap}
      />
    </div>
  );
}
