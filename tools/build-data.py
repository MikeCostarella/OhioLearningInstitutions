"""Bring the federal IPEDS directory into react-app/src/data/institutions.json.

The institution list stays hand-kept (which schools, their display names, type,
control, enrollment). This script adds, for every institution that has an IPEDS
record, the facts the federal directory (HD file) is the better source for:

    unitid       the federal institution ID (the join key for every IPEDS file)
    lat, lng     the directory's coordinates (replaces the approximate pins)
    county       county name, and countyFips (5-digit)
    sector       filled in only where it is blank (4-Year / 2-Year)
    hbcu         true for the historically Black institutions
    enrollment   fall headcount of all students at that campus, and enrYear,
                 from the newest fall enrollment file (EF<year>A)

Which federal record belongs to which institution is decided in
tools/ipeds-crosswalk.csv, a hand-kept file: one row per institution, with the
UNITID. A blank UNITID means "no federal record; leave this one as it is" (its county,
if any, is typed by hand in institutions.json).

Run from the repo root, in PowerShell or cmd:

    python tools\\build-data.py            # report only: prints what would change
    python tools\\build-data.py --apply    # write institutions.json

It also writes react-app/src/data/neighbors.json: the active, degree-granting
public and private nonprofit institutions in the five neighboring states that
sit within 25 miles of the Ohio line (context markers on the map; they are not
part of the Ohio list or its totals). tools/neighbors-exclude.csv is the
hand-kept list of federal records to leave out of that file.

And it writes react-app/src/data/enrollment-history.json: each institution's
fall headcount for every EF<year>A file on disk (the trend chart and the
Enrollment change report). tools/enrollment-history-notes.csv is the hand-kept
list of series to start later than the first year, with the reason.

It reads the newest HD<year>.zip in SourceData\\ipeds\\raw\\ (fetch it first with
tools\\fetch-ipeds.py). Standard library only.
"""
from __future__ import annotations

import csv
import io
import json
import math
import re
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "SourceData" / "ipeds" / "raw"
CROSSWALK = ROOT / "tools" / "ipeds-crosswalk.csv"
INSTITUTIONS = ROOT / "react-app" / "src" / "data" / "institutions.json"
NEIGHBORS = ROOT / "react-app" / "src" / "data" / "neighbors.json"
NEIGHBORS_EXCLUDE = ROOT / "tools" / "neighbors-exclude.csv"
HISTORY = ROOT / "react-app" / "src" / "data" / "enrollment-history.json"
HISTORY_NOTES = ROOT / "tools" / "enrollment-history-notes.csv"
BOUNDARIES = ROOT / "react-app" / "public" / "boundaries"

NEIGHBOR_STATES = {"MI": "Michigan", "IN": "Indiana", "KY": "Kentucky", "WV": "West Virginia", "PA": "Pennsylvania"}
NEIGHBOR_MILES = 25.0
# Public and private nonprofit, 4-year and 2-year (SECTOR). For-profit and
# less-than-2-year schools are left out, as they are from the Ohio list.
NEIGHBOR_SECTORS = {"1", "2", "4", "5"}

STATE = "OH"
LEVEL = {"1": "4-Year", "2": "2-Year", "3": "Less than 2-Year"}   # ICLEVEL
CONTROL = {"1": "Public", "2": "Private", "3": "Private"}          # CONTROL (3 = for-profit)
# Fields this script owns; they go right after lng, in this order.
ADDED = ["unitid", "county", "countyFips", "hbcu"]


def newest_hd() -> tuple[int, Path]:
    found = []
    for p in RAW.glob("HD*.zip"):
        m = re.fullmatch(r"HD(\d{4})\.zip", p.name)
        if m:
            found.append((int(m.group(1)), p))
    if not found:
        raise SystemExit(f"No HD<year>.zip in {RAW}. Run: python tools\\fetch-ipeds.py")
    return max(found)


def read_zip_csv(path: Path) -> list[dict]:
    """The rows of the CSV in an IPEDS zip; the revised (_rv) file when there is one."""
    with zipfile.ZipFile(path) as z:
        names = [n for n in z.namelist() if n.lower().endswith(".csv")]
        name = next((n for n in names if n.lower().endswith("_rv.csv")), names[0])
        raw = z.read(name)
    text = raw.decode("utf-8-sig") if raw[:3] == b"\xef\xbb\xbf" else raw.decode("latin-1")
    return list(csv.DictReader(io.StringIO(text)))


def read_hd_all(path: Path) -> list[dict]:
    return read_zip_csv(path)


def newest_fall_enrollment() -> tuple[int, dict[str, int]]:
    """(year, UNITID -> all-students fall headcount) from the newest EF<year>A.zip.

    EFALEVEL 1 is the "All students total" row; EFTOTLT is its grand total.
    Returns (0, {}) when no enrollment file has been fetched.
    """
    found = []
    for p in RAW.glob("EF*A.zip"):
        m = re.fullmatch(r"EF(\d{4})A\.zip", p.name)
        if m:
            found.append((int(m.group(1)), p))
    if not found:
        return 0, {}
    year, path = max(found)
    totals: dict[str, int] = {}
    for r in read_zip_csv(path):
        if r["EFALEVEL"].strip() == "1" and r["EFTOTLT"].strip():
            totals[r["UNITID"].strip()] = int(r["EFTOTLT"])
    return year, totals


def fall_enrollment_history(unitids: list[str]) -> dict:
    """Fall headcount per institution for every EF<year>A.zip on disk."""
    files = []
    for p in RAW.glob("EF*A.zip"):
        m = re.fullmatch(r"EF(\d{4})A\.zip", p.name)
        if m:
            files.append((int(m.group(1)), p))
    files.sort()
    years = [y for y, _ in files]
    wanted = set(unitids)
    series: dict[str, list] = {u: [None] * len(years) for u in unitids}
    for idx, (_, path) in enumerate(files):
        for r in read_zip_csv(path):
            u = r["UNITID"].strip()
            if u in wanted and r["EFALEVEL"].strip() == "1" and r["EFTOTLT"].strip():
                series[u][idx] = int(r["EFTOTLT"])

    # Hand-kept: series that must not start at the first year.
    notes: dict[str, str] = {}
    if HISTORY_NOTES.exists():
        with HISTORY_NOTES.open(encoding="utf-8", newline="") as f:
            for r in csv.DictReader(f):
                u = r["unitid"].strip()
                if u in series:
                    first = int(r["first_year"])
                    series[u] = [v if y >= first else None for y, v in zip(years, series[u])]
                    notes[u] = r["note"].strip()
    return {
        "source": "IPEDS fall enrollment (EF<year>A), all students at that campus",
        "years": years,
        "byUnitid": series,
        "notes": notes,
    }


def history_json(h: dict) -> str:
    """One line per institution, so a yearly refresh is a readable diff."""
    lines = ["{", f'  "source": {json.dumps(h["source"])},', f'  "years": {json.dumps(h["years"])},', '  "byUnitid": {']
    ids = sorted(h["byUnitid"], key=int)
    for k, u in enumerate(ids):
        lines.append(f'    "{u}": {json.dumps(h["byUnitid"][u])}' + ("," if k < len(ids) - 1 else ""))
    lines += ["  },", f'  "notes": {json.dumps(h["notes"], indent=4).replace(chr(10), chr(10) + "  ")}', "}"]
    return "\n".join(lines) + "\n"


def outer_rings(geom: dict) -> list[list]:
    polys = [geom["coordinates"]] if geom["type"] == "Polygon" else geom["coordinates"]
    return [p[0] for p in polys]


def miles_to_rings(lat: float, lng: float, rings: list[list]) -> float:
    """Distance from a point to the nearest edge of any ring (flat-earth miles)."""
    best = 1e9
    for ring in rings:
        for a, b in zip(ring, ring[1:]):
            ax, ay = (a[0] - lng) * 53.0, (a[1] - lat) * 69.0
            bx, by = (b[0] - lng) * 53.0, (b[1] - lat) * 69.0
            dx, dy = bx - ax, by - ay
            length = dx * dx + dy * dy
            t = 0.0 if length == 0 else max(0.0, min(1.0, -(ax * dx + ay * dy) / length))
            best = min(best, math.hypot(ax + t * dx, ay + t * dy))
    return best


def web(addr: str) -> str:
    addr = addr.strip().rstrip("/")
    if not addr:
        return ""
    return addr if addr.lower().startswith("http") else "https://" + addr


def neighbor_type(name: str, sector: str) -> str:
    """The app's four institution types, so a neighbor gets the matching map icon."""
    if sector == "4":                                   # public 2-year
        return "Community College"
    if re.search(r"University\s*(-|at\b)", name):        # "Indiana University-East", "... University at Parkersburg"
        return "University Branch"
    if "University" in name:
        return "University"
    return "College"


def build_neighbors(rows: list[dict]) -> tuple[list[dict], list[str]]:
    """Out-of-state institutions within NEIGHBOR_MILES of the Ohio line."""
    state = json.loads((BOUNDARIES / "ohio-boundary.json").read_text(encoding="utf-8"))
    state_rings = outer_rings(state["geometry"])
    counties = json.loads((BOUNDARIES / "ohio-counties-layer.json").read_text(encoding="utf-8"))["features"]
    county_rings = [(f["properties"]["name"], outer_rings(f["geometry"])) for f in counties]

    exclude: dict[str, str] = {}
    if NEIGHBORS_EXCLUDE.exists():
        with NEIGHBORS_EXCLUDE.open(encoding="utf-8", newline="") as f:
            exclude = {r["unitid"].strip(): r["name"] for r in csv.DictReader(f)}

    out, skipped = [], []
    for r in rows:
        st = r["STABBR"]
        if st not in NEIGHBOR_STATES or r["CYACTIVE"].strip() != "1" or r["DEGGRANT"].strip() != "1":
            continue
        if r["SECTOR"].strip() not in NEIGHBOR_SECTORS:
            continue
        try:
            lat, lng = float(r["LATITUDE"]), float(r["LONGITUD"])
        except ValueError:
            continue
        # Cheap box first: nothing outside it can be within 25 miles.
        if not (37.9 < lat < 42.5 and -85.4 < lng < -79.9):
            continue
        dist = miles_to_rings(lat, lng, state_rings)
        if dist > NEIGHBOR_MILES:
            continue
        u = r["UNITID"].strip()
        if u in exclude:
            skipped.append(r["INSTNM"].strip())
            continue
        nearest = min(county_rings, key=lambda c: miles_to_rings(lat, lng, c[1]))[0]
        out.append({
            "unitid": int(u),
            "name": r["INSTNM"].strip(),
            "address": r["ADDR"].strip(),
            "city": r["CITY"].strip(),
            "state": st,
            "stateName": NEIGHBOR_STATES[st],
            "zip": r["ZIP"].strip()[:5],
            "type": neighbor_type(r["INSTNM"].strip(), r["SECTOR"].strip()),
            "control": CONTROL[r["CONTROL"].strip()],
            "sector": LEVEL.get(r["ICLEVEL"].strip(), ""),
            "website": web(r["WEBADDR"]),
            "lat": round(lat, 6),
            "lng": round(lng, 6),
            "milesToOhio": round(dist, 1),
            "nearestOhioCounty": nearest,
        })
    out.sort(key=lambda n: (n["milesToOhio"], n["name"]))
    return out, skipped


def miles(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    # Flat-earth distance; fine for "how far did this pin move" inside Ohio.
    return math.hypot((lat1 - lat2) * 69.0, (lng1 - lng2) * 53.0)


def main() -> None:
    apply = "--apply" in sys.argv
    year, hd_path = newest_hd()
    hd_rows = read_hd_all(hd_path)
    hd = {r["UNITID"].strip(): r for r in hd_rows if r["STABBR"] == STATE}
    ef_year, ef = newest_fall_enrollment()
    insts = json.loads(INSTITUTIONS.read_text(encoding="utf-8"))
    with CROSSWALK.open(encoding="utf-8", newline="") as f:
        xw = {r["name"]: r for r in csv.DictReader(f)}

    problems: list[str] = []
    names = [i["name"] for i in insts]
    for n in names:
        if n not in xw:
            problems.append(f"not in the crosswalk: {n}")
    for n in xw:
        if n not in names:
            problems.append(f"crosswalk row matches no institution: {n}")
    seen: dict[str, str] = {}
    for n, r in xw.items():
        u = r["unitid"].strip()
        if not u:
            continue
        if u not in hd:
            problems.append(f"UNITID {u} ({n}) is not an {STATE} record in HD{year}")
        if u in seen:
            problems.append(f"UNITID {u} is used twice: {seen[u]} and {n}")
        seen[u] = n
    if problems:
        print("STOPPED. Fix tools\\ipeds-crosswalk.csv first:")
        for p in problems:
            print("  -", p)
        raise SystemExit(1)

    out, moves, notes = [], [], []
    no_record, filled_sector, counties = [], 0, set()
    enr_changes, enr_missing = [], []
    for i in insts:
        u = xw[i["name"]]["unitid"].strip()
        rec = hd.get(u)
        if rec is None:
            # No federal record: the whole row is hand-kept, county included.
            no_record.append(i["name"])
            out.append(i)
            continue
        new = {k: v for k, v in i.items() if k not in ADDED}
        lat, lng = round(float(rec["LATITUDE"]), 6), round(float(rec["LONGITUD"]), 6)
        moves.append((miles(i["lat"], i["lng"], lat, lng), i["name"]))
        new["lat"], new["lng"] = lat, lng
        new["unitid"] = int(u)
        new["county"] = re.sub(r"\s+County$", "", rec["COUNTYNM"].strip())
        new["countyFips"] = rec["COUNTYCD"].strip()
        counties.add(new["countyFips"])
        if rec["HBCU"].strip() == "1":
            new["hbcu"] = True
        level = LEVEL.get(rec["ICLEVEL"].strip(), "")
        if not new.get("sector") and level:
            new["sector"] = level
            filled_sector += 1
        elif new.get("sector") and level and new["sector"] != level:
            notes.append(f"sector kept as {new['sector']} (IPEDS level: {level}): {i['name']}")
        if u in ef:
            old = i.get("enrollment")
            if old != ef[u] or i.get("enrYear") != ef_year:
                enr_changes.append((abs((old or 0) - ef[u]), i["name"], old, ef[u]))
            new["enrollment"], new["enrYear"] = ef[u], ef_year
        elif ef:
            enr_missing.append(i["name"])
        if CONTROL.get(rec["CONTROL"].strip()) != i["control"]:
            notes.append(f"control differs (IPEDS {rec['CONTROL']}): {i['name']}")
        if rec["CYACTIVE"].strip() != "1":
            notes.append(f"IPEDS marks this institution not active: {i['name']}")
        out.append(new)

    matched = len(insts) - len(no_record)
    moves.sort(reverse=True)
    print(f"IPEDS directory HD{year}: {len(hd)} {STATE} records")
    print(f"Institutions: {len(insts)}; with a federal record: {matched}; without: {len(no_record)}")
    for n in no_record:
        print(f"  no federal record (left as is): {n}")
    print(f"Counties with at least one institution: {len(counties)}")
    print(f"Sector filled in where blank: {filled_sector}")
    print(f"Pins moving more than 1 mile: {sum(1 for d, _ in moves if d > 1)}; "
          f"median move {moves[len(moves) // 2][0]:.1f} mi; largest:")
    for d, n in moves[:6]:
        print(f"  {d:5.1f} mi  {n}")
    if ef:
        total = sum(o.get("enrollment") or 0 for o in out)
        differ = [c for c in enr_changes if c[2] != c[3]]
        print(f"Enrollment from EF{ef_year}A (Fall {ef_year}): {matched - len(enr_missing)} institutions; "
              f"{len(differ)} figures change; listed total {total:,}")
        for _, n, old, val in sorted(differ, reverse=True)[:8]:
            print(f"  {old if old is not None else 'none':>7} -> {val:>7,}  {n}")
        for n in enr_missing:
            print(f"  no fall enrollment row (figure left as is): {n}")
    else:
        print("No EF<year>A.zip fetched: enrollment figures left as they are.")
    if notes:
        print(f"Notes ({len(notes)}):")
        for n in notes:
            print("  -", n)

    used = set(seen)
    extra = [r for u, r in hd.items() if u not in used and r["DEGGRANT"].strip() == "1"
             and r["CYACTIVE"].strip() == "1"]
    print(f"Active degree-granting {STATE} institutions in IPEDS that are not in this app: {len(extra)}")

    neighbors, skipped = build_neighbors(hd_rows)
    by_state: dict[str, int] = {}
    for n in neighbors:
        by_state[n["state"]] = by_state.get(n["state"], 0) + 1
    print(f"Out-of-state institutions within {NEIGHBOR_MILES:.0f} miles of Ohio: {len(neighbors)} "
          f"({', '.join(f'{k} {v}' for k, v in sorted(by_state.items()))}); "
          f"left out by tools\\neighbors-exclude.csv: {len(skipped)}")

    history = fall_enrollment_history([str(o["unitid"]) for o in out if o.get("unitid")])
    years = history["years"]
    if years:
        gaps = sum(1 for v in history["byUnitid"].values() if any(x is None for x in v))
        print(f"Enrollment history: {years[0]}-{years[-1]} for {len(history['byUnitid'])} institutions; "
              f"{gaps} with a missing or withheld year; {len(history['notes'])} hand-noted")

    if apply:
        HISTORY.write_text(history_json(history), encoding="utf-8")
        INSTITUTIONS.write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"\nwrote {INSTITUTIONS}")
        NEIGHBORS.write_text(json.dumps(neighbors, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"wrote {NEIGHBORS}")
        print(f"wrote {HISTORY}")
    else:
        print("\nReport only. Nothing was written. Add --apply to write institutions.json, neighbors.json and enrollment-history.json.")


if __name__ == "__main__":
    main()
