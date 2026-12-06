# OhioLearningInstitutions: agent instructions

Read this before changing anything in this repo. It applies to every coding agent and every
machine (lvp-01, lvp-02).

## What this is

A statewide map and list of Ohio's 115 universities, colleges, community colleges and university
branch campuses, public and private, with Fall 2024 enrollment. The institution list was ported by
hand from the original single-file prototype (`PrototypeHTML/Index.html`); there is no data pipeline.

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

- `react-app/src/data/institutions.json` is **hand-kept**. Nothing regenerates it; edit it directly.
  Its coordinates are approximate. `SourceData/ohio_colleges_geocoordinates.csv` holds a geocoded
  set that has not been merged in.
- The header and footer say "Fall 2024". Change both (and the og tags' count) when the data changes.
- `react-app/public/og-image.png` is drawn by `tools/make-og-image.py` (needs Pillow) from the
  institutions and the county boundary file. Re-run it after a data change and commit the PNG.
- Boundary files in `react-app/public/boundaries/` are fetched on demand, not bundled. Keep their
  `name` / `type` / `labelLat` / `labelLon` properties or the jurisdiction lookup breaks.
- Tabs and reports are routed by URL hash in `react-app/src/routes.ts` (`#/view/<tab>`,
  `#/report/<id>`). Add a tab or report there first; the tab bar, menu and Reports picker read it.
- Still open on the manual list: `#/county/<slug>` county views (and with them the OhioCounties
  Apps tab / `county-apps.json` wiring), a help pane, and the shared `a11y` library.
