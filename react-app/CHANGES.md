# CHANGES

## Initial React PWA Port

Ported the `PrototypeHTML/Index.html` single-file Leaflet prototype into a
React + TypeScript + Vite PWA following the established civic-map portfolio
conventions.

### Added

- **Project scaffold:** React 18, TypeScript (project references), Vite 6,
  vite-plugin-pwa, GitHub Pages base path `/OhioLearningInstitutions/`.
- **Typed data:** merged `INSTITUTIONS` (94) + `BRANCHES` (21) and the `COORDS`
  lookup into a single typed `institutions.json` (115 records, all with
  lat/lng — no missing coordinates).
- **Components:** Header, collapsible Panel, FilterPanel, TotalsPanel, Legend,
  DetailModal, MapView, ListView.
- **Map:** react-leaflet markers with per-type SVG `divIcon`s colored by
  control; sticky tooltips; OSM tiles.
- **Filters:** Institution Type + Control checkboxes with live Totals
  (per-type counts, Public/Private, enrollment sum, shown count).
- **Detail modal:** institution website, Google Maps directions, city website,
  and **Go To on Map**.
- **Pulsing amber highlight ring** dropped on the selected institution via an
  imperative `MapController` (`useMap`).
- **Map / List view toggle**; list view has name/city search.
- **CSV export** of the filtered set with UTF-8 BOM.
- **PWA:** manifest, generated 192/512 icons, OSM tile runtime caching,
  precache ceiling raised to 5MB.
- **CI:** GitHub Actions build + deploy workflow (`tsc -b && vite build`).

### Notes

- Leaflet `divIcon`s are cached by `type|control` key to avoid rebuilding SVG
  markup on every render.
- The highlight ring is cleaned up on unmount / change to avoid stale markers.

## Boundaries, Jurisdiction Lookup & Geolocation

Added the statewide boundary/jurisdiction features to bring this map up to spec
with the rest of the civic-map portfolio.

### Added

- **Statewide boundary overlays** (US Census 500k cartographic files, 2018):
  state outline, 88 counties, 931 incorporated municipalities (247 cities + 684
  villages), 1,326 townships. Normalized to the portfolio's `name` / `type` /
  `labelLat` / `labelLon` property schema.
- **Layer toggle panel** ("LAYERS") to switch each overlay on/off independently.
- **Build-time static GeoJSON snapshots:** boundary files live in
  `public/boundaries/` and are fetched on demand (cached per layer), not bundled
  into the JS — keeps the main bundle ~359 KB and follows the Hydrants pattern
  of static snapshots over runtime GIS fetches.
- **Offline point-in-polygon jurisdiction lookup** (`utils/geo.ts`, ray-casting,
  Polygon + MultiPolygon, hole-aware). The detail dialog now shows the
  institution's County and City/Village (or Township). Verified 9/9 against
  known institution locations.
- **Geolocation ("Locate Me")** with a user-location dot, the `hasFlownToUser`
  guard so re-locates don't yank the map, and an out-of-area `flyToBounds`
  fallback that frames the whole state when the user is outside Ohio.
- **Toast notifications** for locate results (resolves the user's county) and
  errors (permission denied, unsupported, etc.).
- **Mobile menu strip** so all four panels (Filters, Totals, Layers, Legend) are
  reachable on small screens, replacing the filters-only hamburger.

### Notes

- Census Designated Places (unincorporated CDPs) were excluded from the
  municipalities layer so point-in-polygon won't report a false "in municipality
  X" for unincorporated locations.
- Total precached payload ~2.8 MB, within the 5 MB service-worker ceiling.

## "You Are Here" Marker & Auto-Locate

- Replaced the plain location dot with a **"You Are Here" pin** carrying a
  permanent label (blue pin + caret + soft pulse at the base).
- **Auto-locate on first load** in addition to the Locate Me button. The
  auto-prompt is silent on denial (no error toast); explicit Locate Me clicks
  still surface errors.
- Locate toast reworded to "You are here — <County> County."

## Locate Zoom & Build Timestamp

- Lowered the auto-locate fly-to zoom (12 → 9) so more institutions stay in
  view when the map centers on the user.
- Added a **"Last updated"** control to the title bar, populated from a
  build-time timestamp injected via Vite `define` (`__BUILD_TIME__`). Refreshes
  on every `vite build` / deploy; full ISO time shown on hover.

## Menu & Panel UX Fixes

- The accordion menu now **closes after a terminal selection** (switching to
  Map/List, or clicking Locate Me) so it no longer covers the content. Filter
  and layer toggles keep it open for multi-select convenience.
- **Legend and Totals render only in Map view** — they're hidden in List view
  where they aren't meaningful.
- On **mobile (≤760px) the Legend and Totals start collapsed** by default
  (compact header bars, tap to expand), keeping the map unobstructed.

## Fleet Standards Batch (Dec 6 2026)

Brought the app up to the required checks in `FleetStandards/STANDARDS.md`.

- **Links menu section** with the hubs (Ohio Counties Hub, MyWebSite, Statehouse
  Home) and this repo's GitHub pages (`main-menu`, `hub-links`).
- **Footer strip:** data year, "© 2026 Costarella Innovations, LLC. All rights
  reserved." and the build timestamp (`footer`). The map, list, menu, right rail
  and toast leave room for it.
- **Link-preview tags** in `index.html` and a 1200x630 `public/og-image.png`
  drawn by `tools/make-og-image.py` (`og-tags`, `og-url-self`, `og-image-file`).
- **Pinch-zoom re-enabled:** removed `maximum-scale=1.0, user-scalable=no` from
  the viewport tag (accessibility).
- **`src/config/contact.ts`** and a **Suggest a Correction** button in the
  institution dialog that emails that address.
- **`CLAUDE.md`** agent instructions at the repo root.
- **No auto-locate on load:** the app now opens on the whole state and asks for
  location only when **Locate Me** is pressed, as Near Me works in the other
  statewide apps. (Reverses the June "auto-locate on first load".)
- **Opening view fits the window:** the map opens fitted to Ohio's bounds (in
  quarter zoom steps) instead of a fixed zoom 7, so the state fills a large
  desktop monitor as well as a phone.

## Map / List / Reports Tabs (Dec 6 2026)

- **Tab bar** under the header: Map, List, Reports (the fleet view-tabs
  pattern). The menu's Views section lists the same three.
- **Reports tab** with three reports, each sortable by any column and with its
  own CSV export. They follow the menu's filters and say so when filters are on.
  - *By county*: campuses, public/private split, enrollment and largest campus
    for all 88 counties, including the counties with none.
  - *By type and control*: institutions and enrollment by type, with each
    type's share of enrollment.
  - *Largest by enrollment*: every institution ranked; a row opens its dialog.
- **URL routes** (`src/routes.ts`): `#/view/map`, `#/view/list`,
  `#/view/reports`, `#/report/counties`, `#/report/types`, `#/report/largest`.
  Browser Back moves between them.
- **Layout** is now a column (header, tabs, content, footer) instead of
  absolutely positioned layers, so the map, list and reports each fill the
  space between the tabs and the footer at any header height.
- **Menu button** now closes the menu as well as opening it.
- **List tab is a table on desktop:** above 760px the list shows sortable
  columns (Institution, City, ZIP, Type, Control, Sector, Enrollment) and a row
  opens the dialog; phones keep the cards.
- **Filter bar** under the tabs on every tab: a collapsible **Filters** panel
  (institution type, control) and a **chip row** showing each filter that is
  on, with an x per chip, **Clear all**, and an "N of 115 shown" count. Same
  filters as the menu's Filters section.

## Hover Text (Dec 6 2026)

- Every control now has instructional hover text (`title`): the menu button,
  tabs, filter button, filter pills and chips, Clear all, search box, column
  headers (which also say the current sort), clickable rows and cards, report
  buttons, Export CSV, every menu item and link, panel headers, and the
  dialog's buttons. The vendored base-map picker gets one hint for the whole
  group, from a wrapper in the menu.

## Federal IPEDS Directory (Dec 6 2026)

- **Exact pins, county and federal ID** for 116 of 117 institutions, from the
  IPEDS HD2024 directory file: `lat`/`lng` replaced (61 pins moved more than a
  mile), `unitid`, `county`, `countyFips`, `hbcu` added, blank sectors filled.
- **Two campuses added:** University of Cincinnati - Blue Ash and - Clermont
  (117 institutions, 25 branches). No enrollment figure for them yet.
- **County everywhere:** a County filter in the filter bar (with its chip), a
  County column in the List table, County / County FIPS / IPEDS UNITID columns
  in the CSV export, and the By county report now uses the IPEDS county, so no
  campus is unplaced.
- **Pipeline:** `tools/fetch-ipeds.py` (download), `tools/ipeds-crosswalk.csv`
  (hand-kept institution -> UNITID), `tools/build-data.py` (report, then
  `--apply`). Raw downloads are git-ignored.

## Out-of-State Schools Near Ohio (Dec 6 2026)

- **New context layer:** the 39 public and private nonprofit degree-granting
  institutions in Indiana, Kentucky, Michigan, Pennsylvania and West Virginia
  within 25 straight-line miles of the Ohio boundary, drawn with the same
  building icons as Ohio's schools, in gray.
  On by default; switch it off under menu > Layers > Context > "Nearby
  out-of-state schools".
- **Not counted** in Totals, the filter bar's count, the Ohio reports or the
  enrollment total, and not affected by the Ohio filters.
- **Their own dialog:** address, control, sector, distance to Ohio, nearest
  Ohio county, website, directions, Go To on Map.
- **New report** "Near Ohio (out of state)" (`#/report/neighbors`), sortable,
  with CSV export and a switch to show the schools on the map.
- **Data:** `tools/build-data.py` now also writes `src/data/neighbors.json`
  from the IPEDS directory; `tools/neighbors-exclude.csv` is the hand-kept
  list of federal records to leave out (two duplicate campus records so far).
- **Locate me button on the map**, under the zoom buttons, so "You are here"
  no longer needs the menu (menu > Layers > Locate Me still works).
- **Legend check boxes:** every Legend row (the four institution types, public
  / private, and the out-of-state layer) has a check box that shows or hides
  those markers. They are the same filters as the filter bar, so the two stay
  in step.
- **Menu's Filters section removed.** It duplicated the filter bar (and now the
  Legend). The menu is Views / Layers / Links. **Export CSV** moved to the List
  tab's toolbar and now exports exactly the rows listed, search included.

## You Are Here Dialog (Dec 6 2026)

- **The You Are Here pin is clickable.** Its dialog shows the fix (latitude,
  longitude, accuracy), the county, city or village and township it falls in,
  the distance to the Ohio line, and links to Google Maps and to that county in
  the Ohio Counties hub.
- **Schools near you:** counts within 10 / 25 / 50 miles, the nearest school,
  nearest public university or branch and nearest community college, and a
  sortable table of every institution within 50 miles (10, 25 or 100 on
  request) with miles and compass direction, Ohio and out of state together.
  A row opens that school's dialog; the list exports to CSV.
- Distances are straight lines. The list ignores the map's filters.
- **The pin now survives a tab switch:** the location is kept by the app
  instead of by the map, so returning to the Map tab redraws it.
- **Drop a pin:** a button under Locate me. Click it, then click the map, and
  an orange pin lands there and opens the same dialog for that spot (county,
  city or township, distance to the Ohio line, schools within 50 miles), to
  see what living somewhere would put within reach. The pin can be dragged,
  clicked again for its details, moved with the button, or removed from its
  dialog.

## 2025 Directory and Federal Fall 2024 Enrollment (Dec 6 2026)

- **Download fixed:** NCES serves files released from 2026 on (HD2025,
  EF2024A, C2025_A) from `/ipeds/complete-data-files/`; older years are only in
  `/ipeds/datacenter/data/`. `tools/fetch-ipeds.py` now tries both, reports the
  HTTP status instead of guessing "not published", and has a `--check` mode.
- **Directory moved from HD2024 to HD2025.** No change to any of the 117; one
  out-of-state school was renamed (Huntington Junior College is now Ameritas
  College).
- **Enrollment now comes from IPEDS** (EF2024A, Fall 2024, all students at
  that campus) for the 116 matched institutions; `tools/build-data.py` owns
  `enrollment` and `enrYear`. 28 figures changed. The hand-typed figures for
  five main campuses (Cincinnati, Kent State, Ohio University, Ohio State,
  Miami) were whole-university totals that also counted the branch campuses
  listed separately, so the listed total drops from 630,318 to 595,180. The two
  University of Cincinnati regional campuses now have figures.

## Enrollment Trend (Dec 6 2026)

- **Trend chart in each institution's dialog:** fall enrollment for 2019 to
  2024 as a small bar chart, first and latest values labeled, any year's value
  on hover, and a one-line summary of the change.
- **New report "Enrollment change"** (`#/report/change`): fall 2019 and fall
  2024 for each institution with the change in students and percent, sortable,
  CSV export; a row opens the dialog. 115 institutions: 613,661 to 594,344
  (-3.1%), 39 grew and 76 shrank.
- **Data:** `tools/build-data.py` writes `src/data/enrollment-history.json`
  from every `EF<year>A` file on disk. `tools/enrollment-history-notes.csv` is
  the hand-kept list of series that must start late (Antioch University: IPEDS
  shows 14 students in 2019 and no 2020 row, so its series starts in 2021).

## Fields of Study (Dec 6 2026)

- **Field of study filter:** a search box at the top of Filters ("nursing",
  "welding", "comput") lists matching fields with how many schools award them
  and how many awards; a whole area ("All Computer and Information Sciences")
  can be picked too. Picking one filters the Map, List and Reports to the
  schools that awarded in it. A **Degree level** select narrows to
  Certificate, Associate, Bachelor's, Master's, Doctoral or Graduate
  certificate. Both show as chips.
- **List:** with a field or level picked, an "Awards 2024-25" column appears
  and the table opens sorted by it, largest first.
- **Institution dialog:** total awards for the year, the answer for the picked
  field (by level), the six largest fields, and "Show all".
- **New report "Fields of study"** (`#/report/fields`): every field with its
  area, number of schools and awards; sortable, CSV export; a row filters the
  List to that field.
- **Data:** `tools/build-data.py` writes `src/data/programs.json` from the
  IPEDS Completions file (`C2025_A`, awards July 2024 to June 2025, first
  majors only). 116 institutions, 933 fields, 7,402 field-and-level rows,
  148,344 awards. The file is loaded on demand, not in the first bundle.

## Cost and Outcomes (Dec 6 2026)

- **Institution dialog:** published tuition and fees (in district, Ohio
  residents, out of state), on-campus housing and food, books; average net
  price after grants with a "By family income" table; share of applicants
  admitted with ACT and SAT middle ranges, or "Open admission"; graduation
  rate and transfer-out rate.
- **List:** a Basics / Cost and outcomes switch. The second set shows tuition,
  out-of-state tuition, net price, admitted and graduated, all sortable; rows
  with no figure stay at the bottom either way.
- **Filters:** Net price (up to $10,000 to $30,000) and Graduation rate (30% to
  70% or more), with chips. A school with no federal figure is hidden while
  one of these is on.
- **New report "Cost and outcomes"** (`#/report/cost`): the same columns for
  every institution with figures, median net price for public and private
  schools, CSV export; a row opens the dialog.
- **Data:** `tools/build-data.py` writes `src/data/outcomes.json` from IPEDS
  COST1_2024 (prices 2024-25), COST2_2024 (net price 2023-24), ADM2024 (Fall
  2024 admissions), DRVGR2024 (graduation rates) and IC2025. Coverage of the
  117: tuition 111, net price 111, graduation rate 112, admissions 62
  selective and 50 open admission. No figures: the four graduate-only schools
  and Miami University - West Chester.
- `tools/fetch-ipeds.py` also fetches those files, for the newest year each is
  posted.

## Find a College (Dec 6 2026)

- **"Find a college" button** in the tab row (and the link `#/find`) opens
  three questions: what do you want to study (field and degree), how far from
  home (your location or your county, then 25, 50 or 100 miles), and what can
  you pay for a year (average net price). Each can be skipped. The button
  shows the number of matching schools before it is pressed, then opens the
  List with the Cost and outcomes columns.
- **Distance filter:** a chip "Within 50 miles of ..." and a Miles column in
  the List. With no field picked the list opens nearest first.
- The filter test moved to `src/utils/filtering.ts` (one function for the app
  and the dialog's live count).

## Filters in the URL (Dec 6 2026)

- **A search is now a link.** The filters that are on ride after the route,
  for example `#/view/list?field=51.3801&price=15000&cols=cost`, and stay
  there as the tab changes. Opening such a link sets the same filters.
- **Copy link** button beside Clear all, for phones and the installed app.
- A distance measured from "your location" is left out of the link, so a
  shared link never carries where the sender lives. A distance from a county
  is included.
- Unknown or malformed values in a link are ignored.

## Next Steps Links (Dec 6 2026)

- **Institution dialog:** a "Next steps" row with the school's own Apply,
  Admissions, Financial aid and net price calculator ("Your price estimate")
  pages. The addresses are what each school reported to IPEDS (directory file
  HD2025): 114 to 116 of the 117 have each one. `tools/build-data.py` owns the
  four fields (`applyUrl`, `admissionsUrl`, `aidUrl`, `netPriceUrl`).

## Reads for a High School Senior (Dec 6 2026)

- **Institution dialog reordered:** Next steps (Apply, Admissions, Financial
  aid, Your price estimate) now sits right under the address block, then cost
  and outcomes, programs, and the enrollment chart last.
- **Undergraduate first:** the dialog's programs table opens on certificate,
  associate and bachelor's programs, with an Undergraduate / All levels
  switch (a graduate-only school, or a graduate level filter, opens on all).
  A new level choice "Undergraduate (any)" is in the Filters row, and Find a
  college starts on it. In a link it is `level=undergrad`.
- **Link preview and page title** now say "Find an Ohio College": new
  `og:title`, description and `og-image.png` (`tools/make-og-image.py`). The
  app's name in the header and on the hub is unchanged.

## Phone Pass (Dec 6 2026)

Found by driving the app as an iPhone 13 (390 wide) through Find a college,
the results, a school's dialog, Filters, the map and two reports.

- **Filter chips** take one line that scrolls sideways on a phone; four chips
  used to take four lines and left room for only two results.
- **Open filter choices** are capped at 42% of the screen height and scroll.
- **Dialog header stays put** while a long dialog scrolls (all screen sizes),
  so Close is always in reach.
- **Finger-sized targets:** chip remove buttons, Clear all, Copy link, Find a
  college, filter pills and selects, the column switch and dialog Close were
  18 to 28 pixels tall; all are now 30 or more.
- **Search boxes use 16px type on a phone** so iOS does not zoom the page.
- **Field search results** put the school and award counts under the name.
- **Report tables** keep their first column in view while scrolling sideways.
- **Legend and Totals follow the window:** they collapse when it is narrowed
  past the phone width and open again when widened (they used to keep
  whatever state the page loaded with).
