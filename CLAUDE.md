# OhioLearningInstitutions: agent instructions

Read this before changing anything in this repo. It applies to every coding agent and every
machine (lvp-01, lvp-02).

## What this is

A statewide map and list of Ohio's 117 universities, colleges, community colleges and university
branch campuses, public and private, with Fall 2024 enrollment. The list is hand-kept; coordinates, county and
the federal ID come from the IPEDS directory (`tools/build-data.py`).

- Live: https://mikecostarella.github.io/OhioLearningInstitutions/
- Category (Statehouse manifest): statewide-topic
- Detailed working notes: `react-app/PLAYBOOK-data-sources.md` (data provenance, boundary layers,
  jurisdiction lookup). Read it next.
- Strategy of record: none yet.

## Fleet standards

This app is held to `C:\projects\FleetStandards\STANDARDS.md`. Before handing work back, run:

```powershell
cd C:\projects\FleetStandards; python tools\fleet_check.py OhioLearningInstitutions
cd C:\projects\OhioLearningInstitutions\react-app; npx tsc --noEmit
cd C:\projects\OhioLearningInstitutions\react-app; npm run build
```

All three run in **PowerShell**. A required check that fails is a blocker, not a note.

## How Mike works (do these by default)

- Every command gets its `cd` and says whether it runs in **PowerShell** or **cmd**. He uses
  Windows PowerShell 5, so chain commands with `;`, never `&&`.
- Put changes straight into `C:\projects\OhioLearningInstitutions`. No zip deliveries.
- Hand back commit instructions **per repo**: which repo to select in Statehouse UI, the files changed
  and why, then a summary and a description, each in its own fenced code block.
- Leave Statehouse UI clean: 0 dirty, 0 flagged. Resolve stray changes and drop a Discard's stash.
- A new repo also needs: `git init -b main`, the Pages deploy workflow, link-preview tags, Pages
  switched on, and registration in the Statehouse manifest and MyWebSite.

## Fleet rules learned the hard way

From `C:\projects\Statehouse\design\how-this-fleet-goes-wrong.md`:

- **Values copied from another repo** (county name, base path, og:url, map center) compile and deploy
  green while describing the wrong place. After scaffolding from another app, grep for the source
  app's name.
- **Report before apply.** Sweeps print what they would change and only write with `--apply`.
- **Suspect the counter before believing the count.** Add the columns up and spot-check one repo per bucket.
- Scripts are pure ASCII. Write files UTF-8 without a BOM.
- Use `git --no-optional-locks status` from the device bridge.
- The bridge shell cannot delete. Move files to `_to_delete/` and say so.
- **After `device_commit_files` on a file that already existed, verify the device copy** (grep for a
  string only the new version has). A stale copy can be delivered and reported as written.
- **Desktop or taskbar icon:** use `C:\projects\FleetStandards\templates\desktop-launcher` and its
  three-step setup. Never improvise a launcher or tell him to pin the Desktop shortcut.
- **When a step he ran "did nothing", get facts with one reporting command** before giving another
  step. You cannot test PowerShell from the session; say so, and never call a script fixed until
  his output shows it.

## This repo's specifics

- `react-app/src/data/institutions.json` is hand-kept for **which** institutions exist and their
  name, type, control, sector, address and website. `tools/build-data.py` owns `lat`, `lng`,
  `unitid`, `county`, `countyFips`, `hbcu`, `applyUrl`, `admissionsUrl`, `aidUrl`, `netPriceUrl` (newest IPEDS directory file) and `enrollment`, `enrYear`
  (newest IPEDS fall enrollment file). Never hand-edit those; change `tools/ipeds-crosswalk.csv` (institution -> UNITID) and re-run.
- Data refresh: `python tools\fetch-ipeds.py` (downloads to the git-ignored
  `SourceData/ipeds/raw/`; run it on lvp-01, the session shell may not reach nces.ed.gov), then
  `python tools\build-data.py` (report), then `--apply`. To add an institution: add its row to
  `institutions.json` and to the crosswalk, then run the build.
- `react-app/src/data/enrollment-history.json` (fall headcount by year, for the dialog's trend
  chart and the Enrollment change report) is written entirely by `tools/build-data.py` from every
  `EF<year>A.zip` on disk. To start a school's series later than the first year, add a row to
  `tools/enrollment-history-notes.csv` with the reason; never edit the JSON.
- `react-app/src/data/programs.json` (awards by field of study and level, for the Field of study
  filter, the dialog's programs section and the Fields of study report) is written entirely by
  `tools/build-data.py` from the newest IPEDS Completions file (`C<year>_A.zip`, first majors only,
  CIP 99 totals left out); field names come from that file's dictionary. Never edit the JSON. It is
  loaded with a dynamic import (`src/data/programs.ts`), so it stays out of the first bundle. A count
  is awards made that year, not proof a program exists or not: say "awards", never "offers".
- The filters are part of the URL (`src/utils/filterUrl.ts`, format documented at the top of that
  file). A new filter must be added there too, in both directions, or shared links will drop it.
  Never write a distance from "your location" into the URL: links get passed on.
- A level filter is an index into the programs file's `levels`, or `UNDERGRAD` (-1) for
  certificate + associate + bachelor's (`src/data/programs.ts`). Always go through `levelMatches`
  and `levelName`; never index `levels` with a filter value directly. Note -1 is also what
  `indexOf` returns for "not found".
- Find a college (`components/FindCollege.tsx`, button in the tab row, URL `#/find`) only sets
  filters; it has no data of its own. Every filter test goes through `passesFilters` in
  `src/utils/filtering.ts`: add a new filter there, not in a component. Distance is straight-line
  miles from the visitor's location or a county's label point (`labelLat`/`labelLon` in the county
  layer).
- `react-app/src/data/outcomes.json` (tuition, net price, admissions, graduation rate; for the
  dialog's cost section, the List's Cost and outcomes columns, the two filters and the Cost and
  outcomes report) is written entirely by `tools/build-data.py` from the newest `COST1_`, `COST2_`,
  `ADM`, `DRVGR` and `IC` files. Never edit the JSON. A figure IPEDS lacks is left out, never zero.
  "Open admission" is derived: the school enrolls first-time undergraduates (`FT_FTUG` in IC) and has
  no row in the admissions file, which IPEDS collects only from selective schools (IC2025's own
  `OPENADMP` column is blank). Net price at public schools is for Ohio residents.
- `react-app/src/data/neighbors.json` (out-of-state schools within 25 miles of Ohio) is written
  entirely by `tools/build-data.py`; never edit it. To drop a school, add its UNITID to
  `tools/neighbors-exclude.csv`. Neighbors are context only: keep them out of every Ohio count.
- Miami University - West Chester (VOA) has no IPEDS record; its row, county and enrollment
  included, is all by hand.
- The 14 schools IPEDS calls 4-Year but the app labels 2-Year are deliberate (decided Dec 6 2026).
- Enrollment is the federal per-campus fall headcount. Do not swap in a university's own
  system-wide total: the branch campuses are listed separately and would be counted twice.
  The C (completions) files and five years of EF files are already downloaded for the planned
  trend and completions steps.
- NCES serves 2026-and-later releases from `/ipeds/complete-data-files/` and older years from
  `/ipeds/datacenter/data/`; `fetch-ipeds.py` tries both. A MISS is "not at either address",
  not proof the file is unpublished: check the IPEDS data release schedule.
- The header and footer say "Fall 2024". Change both (and the og tags' count) when the data changes.
- `react-app/public/og-image.png` is drawn by `tools/make-og-image.py` (needs Pillow) from the
  institutions and the county boundary file. Re-run it after a data change and commit the PNG.
- Boundary files in `react-app/public/boundaries/` are fetched on demand, not bundled. Keep their
  `name` / `type` / `labelLat` / `labelLon` properties or the jurisdiction lookup breaks.
- Tabs and reports are routed by URL hash in `react-app/src/routes.ts` (`#/view/<tab>`,
  `#/report/<id>`). Add a tab or report there first; the tab bar, menu and Reports picker read it.
- Still open on the manual list: `#/county/<slug>` county views (and with them the OhioCounties
  Apps tab / `county-apps.json` wiring), a help pane, and the shared `a11y` library.
