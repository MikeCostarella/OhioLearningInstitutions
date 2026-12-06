"""Bring the federal IPEDS directory into react-app/src/data/institutions.json.

The institution list stays hand-kept (which schools, their display names, type,
control, enrollment). This script adds, for every institution that has an IPEDS
record, the facts the federal directory (HD file) is the better source for:

    unitid       the federal institution ID (the join key for every IPEDS file)
    lat, lng     the directory's coordinates (replaces the approximate pins)
    county       county name, and countyFips (5-digit)
    sector       filled in only where it is blank (4-Year / 2-Year)
    hbcu         true for the historically Black institutions

Which federal record belongs to which institution is decided in
tools/ipeds-crosswalk.csv, a hand-kept file: one row per institution, with the
UNITID. A blank UNITID means "no federal record; leave this one as it is" (its county,
if any, is typed by hand in institutions.json).

Run from the repo root, in PowerShell or cmd:

    python tools\\build-data.py            # report only: prints what would change
    python tools\\build-data.py --apply    # write institutions.json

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


def read_hd(path: Path) -> dict[str, dict]:
    with zipfile.ZipFile(path) as z:
        name = next(n for n in z.namelist() if n.lower().endswith(".csv"))
        raw = z.read(name)
    text = raw.decode("utf-8-sig") if raw[:3] == b"\xef\xbb\xbf" else raw.decode("latin-1")
    rows = [r for r in csv.DictReader(io.StringIO(text)) if r["STABBR"] == STATE]
    return {r["UNITID"].strip(): r for r in rows}


def miles(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    # Flat-earth distance; fine for "how far did this pin move" inside Ohio.
    return math.hypot((lat1 - lat2) * 69.0, (lng1 - lng2) * 53.0)


def main() -> None:
    apply = "--apply" in sys.argv
    year, hd_path = newest_hd()
    hd = read_hd(hd_path)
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
    if notes:
        print(f"Notes ({len(notes)}):")
        for n in notes:
            print("  -", n)

    used = set(seen)
    extra = [r for u, r in hd.items() if u not in used and r["DEGGRANT"].strip() == "1"
             and r["CYACTIVE"].strip() == "1"]
    print(f"Active degree-granting {STATE} institutions in IPEDS that are not in this app: {len(extra)}")

    if apply:
        INSTITUTIONS.write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"\nwrote {INSTITUTIONS}")
    else:
        print("\nReport only. Nothing was written. Add --apply to write institutions.json.")


if __name__ == "__main__":
    main()
