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

And react-app/src/data/programs.json: the degrees and certificates each
institution awarded, by field of study and level, from the newest completions
file (C<year>_A) and its dictionary (for the field names).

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
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "SourceData" / "ipeds" / "raw"
CROSSWALK = ROOT / "tools" / "ipeds-crosswalk.csv"
INSTITUTIONS = ROOT / "react-app" / "src" / "data" / "institutions.json"
NEIGHBORS = ROOT / "react-app" / "src" / "data" / "neighbors.json"
NEIGHBORS_EXCLUDE = ROOT / "tools" / "neighbors-exclude.csv"
PROGRAMS = ROOT / "react-app" / "src" / "data" / "programs.json"
OUTCOMES = ROOT / "react-app" / "src" / "data" / "outcomes.json"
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
ADDED = ["unitid", "county", "countyFips", "hbcu", "applyUrl", "admissionsUrl", "aidUrl", "netPriceUrl"]
# The school's own pages for a prospective student, as it reported them to IPEDS (directory file).
LINKS = {"applyUrl": "APPLURL", "admissionsUrl": "ADMINURL", "aidUrl": "FAIDURL", "netPriceUrl": "NPRICURL"}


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


# Award levels (AWLEVEL) grouped the way a prospective student thinks of them.
# Index in LEVELS is what programs.json stores.
LEVELS = ["Certificate", "Associate", "Bachelor's", "Master's", "Doctoral", "Graduate certificate"]
LEVEL_OF = {
    "20": 0, "21": 0, "2": 0, "4": 0,   # undergraduate certificates of any length
    "3": 1,                             # associate's degree
    "5": 2,                             # bachelor's degree
    "7": 3,                             # master's degree
    "17": 4, "18": 4, "19": 4,          # doctor's degrees
    "6": 5, "8": 5,                     # postbaccalaureate and post-master's certificates
}

# CIP 2020 two-digit series. The dictionary names the six-digit fields but not
# the series, so the series titles are kept here (shortened for display).
CIP_FAMILIES = {
    "01": "Agriculture", "03": "Natural Resources and Conservation", "04": "Architecture",
    "05": "Area, Ethnic, Cultural and Gender Studies", "09": "Communication and Journalism",
    "10": "Communications Technologies", "11": "Computer and Information Sciences",
    "12": "Culinary, Entertainment and Personal Services", "13": "Education", "14": "Engineering",
    "15": "Engineering Technologies", "16": "Foreign Languages and Linguistics",
    "19": "Family and Consumer Sciences", "22": "Legal Professions and Studies",
    "23": "English Language and Literature", "24": "Liberal Arts and General Studies",
    "25": "Library Science", "26": "Biological and Biomedical Sciences", "27": "Mathematics and Statistics",
    "28": "Military Science and Leadership", "29": "Military Technologies",
    "30": "Multi/Interdisciplinary Studies", "31": "Parks, Recreation, Fitness and Kinesiology",
    "38": "Philosophy and Religious Studies", "39": "Theology and Religious Vocations",
    "40": "Physical Sciences", "41": "Science Technologies", "42": "Psychology",
    "43": "Law Enforcement, Firefighting and Protective Services",
    "44": "Public Administration and Social Services", "45": "Social Sciences", "46": "Construction Trades",
    "47": "Mechanic and Repair Technologies", "48": "Precision Production",
    "49": "Transportation and Materials Moving", "50": "Visual and Performing Arts",
    "51": "Health Professions", "52": "Business, Management and Marketing", "54": "History",
    "60": "Health Professions Residency Programs", "61": "Medical Residency Programs",
}


def read_dictionary_labels(dict_zip: Path, varname: str) -> dict[str, str]:
    """CodeValue -> label for one variable, from the Frequencies sheet of an
    IPEDS dictionary workbook (an .xlsx inside the _Dict.zip). Standard library
    only: an .xlsx is a zip of XML."""
    ns = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
    with zipfile.ZipFile(dict_zip) as outer:
        xlsx = next(n for n in outer.namelist() if n.lower().endswith(".xlsx"))
        book = zipfile.ZipFile(io.BytesIO(outer.read(xlsx)))
    strings = ["".join(t.text or "" for t in si.iter(ns + "t")) for si in ET.fromstring(book.read("xl/sharedStrings.xml"))]
    labels: dict[str, str] = {}
    for name in sorted(n for n in book.namelist() if n.startswith("xl/worksheets/sheet")):
        rows = []
        for row in ET.fromstring(book.read(name)).iter(ns + "row"):
            cells = []
            for c in row:
                v = c.find(ns + "v")
                if c.get("t") == "s" and v is not None:
                    cells.append(strings[int(v.text)])
                elif c.get("t") == "inlineStr":
                    cells.append("".join(t.text or "" for t in c.iter(ns + "t")))
                else:
                    cells.append(v.text if v is not None else "")
            rows.append(cells)
        if not rows:
            continue
        head = [c.lower() for c in rows[0]]
        if "codevalue" in head and "valuelabel" in head and "varname" in head:
            vi, ci, li = head.index("varname"), head.index("codevalue"), head.index("valuelabel")
            for r in rows[1:]:
                if len(r) > max(vi, ci, li) and r[vi] == varname:
                    labels[r[ci].strip()] = r[li].strip()
    return labels


def build_programs(unitids: list[str]) -> dict | None:
    """Awards by field of study (six-digit CIP) and level for each institution,
    from the newest C<year>_A.zip. First majors only, so a graduate is counted
    once. None when no completions file has been fetched."""
    found = []
    for p in RAW.glob("C*_A.zip"):
        m = re.fullmatch(r"C(\d{4})_A\.zip", p.name)
        if m:
            found.append((int(m.group(1)), p))
    if not found:
        return None
    year, path = max(found)
    wanted = set(unitids)
    sums: dict[str, dict[tuple[str, int], int]] = {u: {} for u in unitids}
    for r in read_zip_csv(path):
        u = r["UNITID"].strip()
        if u not in wanted or r["MAJORNUM"].strip() != "1":
            continue
        cip, level = r["CIPCODE"].strip(), LEVEL_OF.get(r["AWLEVEL"].strip())
        n = int(r["CTOTALT"] or 0)
        if cip.startswith("99") or level is None or n <= 0:
            continue
        key = (cip, level)
        sums[u][key] = sums[u].get(key, 0) + n
    names = read_dictionary_labels(RAW / f"C{year}_A_Dict.zip", "CIPCODE")
    used = sorted({cip for s in sums.values() for cip, _ in s})
    fields = {cip: names.get(cip, f"Field {cip}") for cip in used}
    families = {f: CIP_FAMILIES.get(f, f"Series {f}") for f in sorted({c[:2] for c in used})}
    by = {u: [[cip, level, n] for (cip, level), n in sorted(s.items(), key=lambda kv: (-kv[1], kv[0]))]
          for u, s in sums.items() if s}
    return {
        "source": f"IPEDS completions (C{year}_A): awards conferred July 1, {year - 1} to June 30, {year}, first majors",
        "year": f"{year - 1}-{str(year)[2:]}",
        "levels": LEVELS,
        "families": families,
        "fields": fields,
        "byUnitid": by,
    }


def programs_json(p: dict) -> str:
    """Compact but diffable: one line per field name and per institution."""
    lines = ["{"]
    for k in ("source", "year", "levels"):
        lines.append(f'  "{k}": {json.dumps(p[k], ensure_ascii=False)},')
    for k in ("families", "fields"):
        lines.append(f'  "{k}": {{')
        items = list(p[k].items())
        lines += [f'    {json.dumps(a)}: {json.dumps(b, ensure_ascii=False)}' + ("," if i < len(items) - 1 else "")
                  for i, (a, b) in enumerate(items)]
        lines.append("  },")
    lines.append('  "byUnitid": {')
    ids = sorted(p["byUnitid"], key=int)
    lines += [f'    "{u}": {json.dumps(p["byUnitid"][u], separators=(",", ":"))}' + ("," if i < len(ids) - 1 else "")
              for i, u in enumerate(ids)]
    lines += ["  }", "}"]
    return "\n".join(lines) + "\n"


def newest_file(pattern: str) -> tuple[str, Path] | None:
    """The newest SourceData zip whose name matches the regex (one group: the
    year part), as (year part, path)."""
    found = []
    for p in RAW.glob("*.zip"):
        m = re.fullmatch(pattern, p.name)
        if m:
            found.append((m.group(1), p))
    return max(found) if found else None


def by_unitid(path: Path) -> dict[str, dict]:
    """A survey file as UNITID -> row, with upper-case column names (NCES mixes
    the case)."""
    return {r["UNITID"].strip(): {k.upper().strip(): (v or "").strip() for k, v in r.items()} for r in read_zip_csv(path)}


def num(row: dict | None, key: str) -> int | None:
    """A non-negative whole number from a survey row, or None when blank,
    withheld or a negative special code."""
    if not row:
        return None
    v = row.get(key, "")
    if v in ("", "."):
        return None
    try:
        n = int(float(v))
    except ValueError:
        return None
    return n if n >= 0 else None


NET_PRICE_BANDS = ["$0 to $30,000", "$30,001 to $48,000", "$48,001 to $75,000", "$75,001 to $110,000", "Over $110,000"]


def build_outcomes(unitids: list[str]) -> dict | None:
    """Cost, admissions and graduation figures for each institution, from the
    newest COST1 (published prices), COST2 (net price), ADM (admissions), DRVGR
    (graduation rates) and IC (who enrolls first-time undergraduates) files.
    None when the cost file has not been fetched."""
    cost1 = newest_file(r"COST1_(\d{4})\.zip")
    if not cost1:
        return None
    cost2 = newest_file(r"COST2_(\d{4})\.zip")
    adm = newest_file(r"ADM(\d{4})\.zip")
    gr = newest_file(r"DRVGR(\d{4})\.zip")
    ic = newest_file(r"IC(\d{4})\.zip")
    c1 = by_unitid(cost1[1])
    c2 = by_unitid(cost2[1]) if cost2 else {}
    a = by_unitid(adm[1]) if adm else {}
    g = by_unitid(gr[1]) if gr else {}
    icr = by_unitid(ic[1]) if ic else {}
    cy = int(cost1[0])

    out: dict[str, dict] = {}
    for u in unitids:
        o: dict = {}
        r = c1.get(u)
        # CHG<n>AY3: published charges for full-time, first-time undergraduates,
        # current year. 1 in-district, 2 in-state, 3 out-of-state, 4 books and
        # supplies, 5 on-campus food and housing.
        for key, var in (("tuitDistrict", "CHG1AY3"), ("tuitIn", "CHG2AY3"), ("tuitOut", "CHG3AY3"),
                         ("books", "CHG4AY3"), ("housing", "CHG5AY3")):
            v = num(r, var)
            if v is not None:
                o[key] = v
        if o.get("tuitDistrict") == o.get("tuitIn"):
            o.pop("tuitDistrict", None)
        # Net price: public schools report it for in-state students (NPIS...),
        # private schools for all students (NPGRN / NPT...). Suffix 2 = newest year.
        r2 = c2.get(u)
        net = num(r2, "NPIST2")
        prefix = "NPIS4"
        if net is None:
            net, prefix = num(r2, "NPGRN2"), "NPT4"
        if net is not None:
            o["netPrice"] = net
            bands = [num(r2, f"{prefix}{b}2") for b in range(1, 6)]
            if any(b is not None for b in bands):
                o["netByIncome"] = bands
        ra = a.get(u)
        apps, admitted = num(ra, "APPLCN"), num(ra, "ADMSSN")
        if apps and admitted is not None:
            o["applicants"], o["admitted"] = apps, admitted
            for key, var in (("act25", "ACTCM25"), ("act75", "ACTCM75"), ("satRead25", "SATVR25"),
                             ("satRead75", "SATVR75"), ("satMath25", "SATMT25"), ("satMath75", "SATMT75")):
                v = num(ra, var)
                if v is not None:
                    o[key] = v
        elif adm and icr.get(u, {}).get("FT_FTUG") == "1" or (adm and not icr and "tuitIn" in o):
            # IPEDS collects admissions only from schools that are NOT open
            # admission. Enrolls first-time undergraduates and has no
            # admissions row: open admission.
            o["openAdmission"] = True
        rg = g.get(u)
        for key, var in (("gradRate", "GRRTTOT"), ("grad4", "GBA4RTT"), ("grad6", "GBA6RTT"), ("transferOut", "TRRTTOT")):
            v = num(rg, var)
            if v is not None:
                o[key] = v
        if o:
            out[u] = o
    return {
        "source": "NCES IPEDS: " + ", ".join(x[1].stem for x in (cost1, cost2, adm, gr, ic) if x),
        "years": {
            "cost": f"{cy}-{(cy + 1) % 100:02d}",
            "netPrice": f"{cy - 1}-{cy % 100:02d}" if cost2 else None,
            "admissions": f"Fall {adm[0]}" if adm else None,
            "graduation": gr[0] if gr else None,
        },
        "netPriceBands": NET_PRICE_BANDS,
        "byUnitid": out,
    }


def outcomes_json(o: dict) -> str:
    """One institution per line: readable diffs when a figure changes."""
    head = {k: v for k, v in o.items() if k != "byUnitid"}
    lines = ["{"] + [f"  {json.dumps(k)}: {json.dumps(v, ensure_ascii=False)}," for k, v in head.items()]
    lines.append('  "byUnitid": {')
    items = sorted(o["byUnitid"].items())
    for n, (u, v) in enumerate(items):
        lines.append(f"    {json.dumps(u)}: {json.dumps(v, separators=(',', ':'))}{',' if n < len(items) - 1 else ''}")
    lines += ["  }", "}"]
    return "\n".join(lines) + "\n"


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
    addr = addr.replace(" ", "%20")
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
        for key, col in LINKS.items():
            url = web(rec.get(col, ""))
            if url:
                new[key] = url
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

    programs = build_programs([str(o["unitid"]) for o in out if o.get("unitid")])
    if programs:
        rows = sum(len(v) for v in programs["byUnitid"].values())
        awards = sum(n for v in programs["byUnitid"].values() for _, _, n in v)
        unnamed = [c for c, t in programs["fields"].items() if t.startswith("Field ")]
        print(f"Programs {programs['year']}: {len(programs['byUnitid'])} institutions, {len(programs['fields'])} fields, "
              f"{rows:,} field-and-level rows, {awards:,} awards; fields with no name in the dictionary: {len(unnamed)}")
    else:
        print("No C<year>_A.zip fetched: programs.json not written.")

    outcomes = build_outcomes([str(o["unitid"]) for o in out if o.get("unitid")])
    if outcomes:
        b = outcomes["byUnitid"]
        have = lambda k: sum(1 for v in b.values() if k in v)
        print(f"Cost and outcomes ({outcomes['source']}):")
        print(f"  published tuition {outcomes['years']['cost']}: {have('tuitIn')}; net price {outcomes['years']['netPrice']}: {have('netPrice')}; "
              f"admissions {outcomes['years']['admissions']}: {have('applicants')} selective, {have('openAdmission')} open admission; "
              f"graduation rate: {have('gradRate')}")
        name_of = {str(o["unitid"]): o["name"] for o in out if o.get("unitid")}
        bare = [name_of[u] for u in name_of if u not in b or not any(k in b[u] for k in ("tuitIn", "netPrice", "gradRate"))]
        print(f"  no cost or graduation figure at all ({len(bare)}): {', '.join(bare) or 'none'}")
    else:
        print("No COST1_<year>.zip fetched: outcomes.json not written.")

    if apply:
        if outcomes:
            OUTCOMES.write_text(outcomes_json(outcomes), encoding="utf-8")
            print(f"wrote {OUTCOMES}")
        if programs:
            PROGRAMS.write_text(programs_json(programs), encoding="utf-8")
            print(f"wrote {PROGRAMS}")
        HISTORY.write_text(history_json(history), encoding="utf-8")
        INSTITUTIONS.write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"\nwrote {INSTITUTIONS}")
        NEIGHBORS.write_text(json.dumps(neighbors, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"wrote {NEIGHBORS}")
        print(f"wrote {HISTORY}")
    else:
        print("\nReport only. Nothing was written. Add --apply to write institutions.json, neighbors.json, enrollment-history.json, programs.json and outcomes.json.")


if __name__ == "__main__":
    main()
