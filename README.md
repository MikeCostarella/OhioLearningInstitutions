# OhioLearningInstitutions

Interactive map and directory of **Ohio's colleges and universities** — 117
institutions (public and private universities, colleges, community colleges, and
university branch campuses) plotted across the state, filterable by type and
control. Built as a React + TypeScript + Vite app and deployed to GitHub Pages.

**Live site:** https://mikecostarella.github.io/OhioLearningInstitutions/

Part of the family of Ohio civic-data apps by Mike Costarella, Costarella
Innovations, LLC. Linked from the
[Ohio Counties](https://mikecostarella.github.io/OhioCounties/) hub.

## What it does

- Plots every institution on a Leaflet map, color-coded by type (University,
  College, Community College, University Branch).
- **Map**, **List** and **Reports** tabs over the same filtered set. Reports: by county, by type
  and control, and largest by enrollment, each sortable with CSV export.
- Every tab and report has its own URL (`#/view/list`, `#/report/counties`, ...).
- **Filters** by institution type and control (public / private).
- **Detail** modal per institution: address, control, sector (4-year / 2-year),
  enrollment, and links to the institution's and its city's websites.
- Optional boundary overlays and a totals panel summarizing the current view.
- Responsive layout with a hamburger menu.

## Data

`src/data/institutions.json` holds the 117 institutions — name, address,
city/ZIP, type, control, sector, enrollment (with year), website, and
latitude/longitude, plus the federal IPEDS ID and county. Coordinates, county and the ID come
from the U.S. Department of Education's IPEDS directory (`tools/fetch-ipeds.py`, then
`tools/build-data.py`; `tools/ipeds-crosswalk.csv` ties each institution to its federal record).
The current mix:

- University — 47
- College — 32
- University Branch — 25
- Community College — 13

## Develop

```
cd react-app
npm install
npm run dev        # local dev server
npm run build      # type-check + production build to dist/
npm run preview    # preview the production build
npm run deploy     # build + publish dist/ to GitHub Pages
```

The Vite `base` is `/OhioLearningInstitutions/` to match the GitHub Pages URL.
