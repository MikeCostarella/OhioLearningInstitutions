# PLAYBOOK — Data Sources

Provenance and processing notes for the data behind OhioLearningInstitutions.

## Institutions (`src/data/institutions.json`)

117 records: 92 main institutions and 25 university branch campuses.

**Hand-kept** (edit the JSON directly): which institutions are listed, and each
one's name, type (University / University Branch / College / Community
College), control (Public / Private), sector, address,
ZIP, institution website, city-government website and parent university.
These came from the `PrototypeHTML/Index.html` prototype. University of
Cincinnati - Blue Ash and - Clermont were added on Dec 6 2026 from the IPEDS
directory.

**From IPEDS** (never edit by hand; `tools/build-data.py` rewrites them):
`lat`, `lng`, `unitid`, `county`, `countyFips`, `hbcu`, `sector` where it
was blank, and `enrollment` with `enrYear`.

- **Source:** the institution directory file (`HD<year>`) of IPEDS, the U.S.
  Department of Education's Integrated Postsecondary Education Data System.
  Public domain. Currently HD2025.
- **Enrollment:** the fall enrollment file (`EF<year>A`), the "All students
  total" row (EFALEVEL 1, EFTOTLT): everyone enrolled at that campus that
  fall, undergraduate and graduate. Currently EF2024A (Fall 2024). It is a
  per-campus count: a main campus's figure does not include its regional
  campuses, which are listed (and counted) on their own. The prototype's
  figures for five main campuses were whole-university totals and counted
  those students twice; that was corrected on Dec 6 2026.
- **Where NCES keeps the files:** releases from 2026 on are under
  `nces.ed.gov/ipeds/complete-data-files/`, older years under
  `nces.ed.gov/ipeds/datacenter/data/`. The fetch script tries both.
- **Fetch:** `python tools\fetch-ipeds.py` downloads the directory (HD), fall
  enrollment (EF) and completions (C) files with their dictionaries into
  `SourceData/ipeds/raw/` (git-ignored) and writes `SourceData/ipeds/manifest.json`.
- **Crosswalk:** `tools/ipeds-crosswalk.csv` is the hand-kept decision of which
  federal record (UNITID) each institution is. 96 matched by exact name, 18 by
  name and city, 3 set by hand. One row has no UNITID: Miami University - West
  Chester (VOA) has no federal record of its own, so its county is typed by hand.
- **Build:** `python tools\build-data.py` reports what would change;
  `--apply` writes `institutions.json`. It stops if the crosswalk and the list
  disagree or a UNITID is used twice.
- **Deliberate differences from IPEDS:** 14 community and technical colleges
  keep the app's 2-Year label although IPEDS lists them as 4-Year (they award
  at least one bachelor's degree). IPEDS also has about 46 more active
  degree-granting Ohio schools (seminaries, nursing colleges, for-profit and
  career schools) that this app does not list.

## Enrollment history (`src/data/enrollment-history.json`)

Fall headcount per institution for each year with an `EF<year>A` file in
`SourceData/ipeds/raw/` (currently 2019 to 2024), keyed by UNITID. Written
entirely by `tools/build-data.py`; the revised (`_rv`) file inside a zip is used
when there is one. Same measure as `enrollment`: all students at that campus.

- **Hand-kept exceptions:** `tools/enrollment-history-notes.csv` (UNITID, name,
  first_year, note) blanks the years before `first_year` and shows the note
  under the chart. Use it when a record's early years are not comparable.
- **Reading it:** a sharp change can be a change in what a school reports
  (dual-enrolled high-school students, an online program, a campus split out)
  as much as real growth or loss. The Enrollment change report says so.
- The report compares only institutions with a figure in both the first and
  the latest year, and names the ones it leaves out.

## Out-of-state neighbors (`src/data/neighbors.json`)

39 institutions, written entirely by `tools/build-data.py` from the same IPEDS
directory file. Never edit the JSON by hand.

- **Rule:** in IN, KY, MI, PA or WV; marked active and degree-granting; public
  or private nonprofit, 4-year or 2-year (IPEDS sector 1, 2, 4 or 5); and within
  25 miles of the Ohio boundary.
- **Distance** is the straight line from the school's IPEDS coordinates to the
  nearest edge of `public/boundaries/ohio-boundary.json` (a simplified outline,
  so it is good to about a mile). `nearestOhioCounty` is the county whose
  outline is closest.
- **Left out by hand:** `tools/neighbors-exclude.csv` (UNITID, name, reason).
  Currently the second federal records for Trine University and Indiana Tech.
- **Context only:** the app never adds these to an Ohio count or total.

## Boundary layers (`public/boundaries/`)

Statewide jurisdiction boundaries, served as static assets and fetched on
demand (cached per layer).

| File | Layer | Features |
|---|---|---|
| `ohio-boundary.json` | State outline (dissolved from counties) | 1 |
| `ohio-counties-layer.json` | Counties | 88 |
| `ohio-municipalities-layer.json` | Incorporated cities + villages | 931 |
| `ohio-townships-layer.json` | Townships | 1,326 |

- **Source:** U.S. Census Bureau cartographic boundary files, 2018 vintage,
  500k resolution (`cb_2018_39_*`). Counties from the national county file
  filtered to STATE FIPS 39; places and county-subdivisions from the Ohio
  state-level files. Public domain (Census requests attribution).
- **Processing:** geometry simplified (Shapely, ~0.0008° tolerance for
  places/townships, 0.002° for counties) to keep payload reasonable;
  `representative_point()` used to compute a `labelLat`/`labelLon` for each
  feature; properties normalized to `name` / `type` (+ `geoid`/`fips`).
- **Municipalities exclude CDPs.** Census place LSAD codes: 25 = City,
  47 = Village, 57 = Census Designated Place (unincorporated). Only 25 and 47
  are kept — CDPs are dropped so jurisdiction lookup doesn't falsely report a
  location as inside an unincorporated community.
- **Townships** are county-subdivisions with LSAD 44, suffixed `" Township"`.

## Jurisdiction resolution

`src/utils/geo.ts` performs offline point-in-polygon (ray-casting, handles
Polygon + MultiPolygon and interior holes). Given an institution's lat/lng it
resolves the containing county, municipality, and township (the dialog uses this;
the county filter, list column and By county report use the IPEDS county). Spot-checked 9/9
against known institution locations (OSU→Franklin, UC→Hamilton, YSU→Mahoning,
Kent State→Portage, etc.).

## Refresh notes

To update to a newer Census vintage, re-fetch the `cb_YYYY_39_*` files, re-run
the same simplify + normalize steps, and replace the files in
`public/boundaries/`. The property schema must stay `name` / `type` /
`labelLat` / `labelLon` for the app and jurisdiction lookup to keep working.

## Fields of study (IPEDS Completions)

- **Source:** NCES IPEDS Completions, file `C2025_A` (awards conferred July 1 2024 to June 30 2025),
  with `C2025_A_Dict` for the field (CIP) names. Fetched by `tools/fetch-ipeds.py`.
- **Built by:** `tools/build-data.py` into `react-app/src/data/programs.json`.
- **Rules:** first majors only (`MAJORNUM` 1); the CIP 99 grand-total rows are left out; award
  levels are grouped into six (Certificate, Associate, Bachelor's, Master's, Doctoral, Graduate
  certificate).
- **Limits:** a count is awards made, not enrollment and not a list of programs offered. A new or
  small program can show none. Miami University - West Chester has no IPEDS record, so no programs.
- **Refresh:** yearly, when NCES posts the next Completions file (fall).

## Cost, admissions and graduation (IPEDS)

- **Sources:** `COST1_2024` (published tuition, fees, housing and food, books, 2024-25),
  `COST2_2024` (average net price, 2023-24, overall and by family income), `ADM2024` (Fall 2024
  applicants, admitted, ACT/SAT ranges), `DRVGR2024` (graduation and transfer-out rates),
  `IC2025` (who enrolls first-time undergraduates). Fetched by `tools/fetch-ipeds.py`.
- **Built by:** `tools/build-data.py` into `react-app/src/data/outcomes.json`.
- **Rules:** all figures are for full-time, first-time undergraduates. Net price uses the
  grant-aid figure: in-state students at public schools (`NPIST2`), all students at private schools
  (`NPGRN2`). Open admission is derived (see CLAUDE.md). Blank, withheld and negative codes are
  left out.
- **Limits:** graduate-only schools have none of these. Graduation rate counts only students who
  started full-time and for the first time at that school, so it understates schools with many
  transfer or part-time students.
- **Refresh:** yearly; the files come out months apart, so check the IPEDS release schedule.
