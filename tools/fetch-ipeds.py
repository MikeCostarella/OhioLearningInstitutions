"""Download the federal IPEDS files this app is built from.

IPEDS (the U.S. Department of Education's Integrated Postsecondary Education
Data System) publishes one zip per survey file per year. This script fetches:

    HD<year>     institution directory: name, address, county, coordinates,
                 control, sector, website (one row per institution)
    EF<year>A    fall enrollment: headcount by level
    C<year>_A    completions: awards by field of study (CIP code) and level

and, for the newest year NCES has posted each of them only:

    ADM<year>        admissions: applicants, admitted, enrolled, test scores
    COST1_<year>     published tuition, fees, housing and food
    COST2_<year>     net price (what students paid after grants), by income
    DRVGR<year>      graduation rates (derived by NCES)
    IC<year>         institutional characteristics (open admission, and more)
    SFA<yy><yy>      student financial aid

and each file's data dictionary (<name>_Dict.zip).

Run from the repo root, in PowerShell or cmd:

    python tools\\fetch-ipeds.py            # newest directory year + the 5 before it
    python tools\\fetch-ipeds.py 2019 2024  # an explicit range of years

Zips land in SourceData\\ipeds\\raw\\ (git-ignored: they can always be fetched
again). Files already there are skipped, so a re-run only gets what is missing.
A file that is not at the expected address is reported as MISS with the reason
(the HTTP status, or "not a zip"), not as an error. MISS does not prove NCES has
not published the file: check the IPEDS data release schedule before concluding
that. To see exactly what the server answers for given files:

    python tools\\fetch-ipeds.py --check HD2025 EF2024A

What was fetched is recorded in SourceData\\ipeds\\manifest.json.

Standard library only. No account or API key is needed.
The course script CS_IntroToHEI_IPEDS/examples/01_download_ipeds.py knows only
the older folder, so it cannot see the 2026 releases.
"""
from __future__ import annotations

import datetime
import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

# NCES serves the complete data files from two folders. Files released from
# 2026 on (HD2025, EF2024A, ...) are in the first; older years are only in the
# second. The addresses are the links on the IPEDS "Complete Data Files" page
# (Use The Data > Complete Data Files), checked Dec 6 2026. If both start
# returning 404 for a file the release schedule says is out, look there again.
BASES = [
    "https://nces.ed.gov/ipeds/complete-data-files/",
    "https://nces.ed.gov/ipeds/datacenter/data/",
]
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "SourceData" / "ipeds"
RAW = OUT / "raw"
MANIFEST = OUT / "manifest.json"

# {y} is the year in the file name, not always the academic year described.
FILES = ["HD{y}", "EF{y}A", "C{y}_A"]
YEARS_BACK = 5
# Fetched for one year only: the newest each is posted for, looking back from
# the directory year. These come out months apart, so the years differ.
NEWEST_ONLY = ["ADM{y}", "COST1_{y}", "COST2_{y}", "DRVGR{y}", "IC{y}", "SFA{p}{s}"]
LOOK_BACK = 3

HEADERS = {"User-Agent": "Mozilla/5.0 (OhioLearningInstitutions data build; Mike.Costarella@gmail.com)"}


# Why the last get() returned None (shown beside MISS).
last_miss = ""
# Which folder the last successful get() came from.
last_source = ""


def get(filename: str) -> bytes | None:
    """The named zip from the first folder that has it, or None (last_miss says why)."""
    global last_miss, last_source
    reasons = []
    for base in BASES:
        data = get_url(base + filename)
        if data is not None:
            last_source = base
            return data
        reasons.append(last_miss)
    last_miss = " / ".join(reasons)
    return None


def get_url(url: str) -> bytes | None:
    global last_miss
    req = urllib.request.Request(url, headers=HEADERS)
    try:
        with urllib.request.urlopen(req, timeout=180) as resp:
            data = resp.read()
            ctype = resp.headers.get("Content-Type", "?")
    except urllib.error.HTTPError as exc:
        if exc.code in (403, 404):
            last_miss = f"HTTP {exc.code}"
            return None
        raise
    # A missing file can come back as an HTML page with status 200.
    if data[:2] != b"PK":
        last_miss = f"HTTP 200 but not a zip ({ctype}, {len(data):,} bytes)"
        return None
    return data


def check(names: list[str]) -> None:
    """Print what the server answers for each file, without saving anything."""
    for name, base in ((n, b) for n in names for b in BASES):
        url = f"{base}{name}.zip"
        req = urllib.request.Request(url, headers=HEADERS)
        try:
            with urllib.request.urlopen(req, timeout=60) as resp:
                head = resp.read(300)
                print(f"{name}: HTTP {resp.status}  final URL {resp.geturl()}")
                print(f"   Content-Type {resp.headers.get('Content-Type')}  "
                      f"Content-Length {resp.headers.get('Content-Length')}  zip={head[:2] == b'PK'}")
                if head[:2] != b"PK":
                    print("   starts:", head[:200].decode("latin-1", "replace").replace("\n", " ")[:200])
        except urllib.error.HTTPError as exc:
            print(f"{name}: HTTP {exc.code} {exc.reason}  URL {url}")
        except Exception as exc:  # report, do not crash: this is a diagnostic
            print(f"{name}: {type(exc).__name__}: {exc}")


def fetch(name: str, log: list[dict]) -> bool:
    """Fetch <name>.zip and its dictionary. True when the data zip is on disk."""
    have_data = False
    for suffix in (".zip", "_Dict.zip"):
        target = RAW / f"{name}{suffix}"
        if target.exists() and target.stat().st_size > 0:
            print(f"have  {target.name}")
            status = "have"
        else:
            data = get(name + suffix)
            if data is None:
                print(f"MISS  {name}{suffix} ({last_miss})")
                log.append({"file": f"{name}{suffix}", "status": "missing"})
                continue
            target.write_bytes(data)
            print(f"got   {target.name}  ({len(data) // 1024:,} KB)")
            status = "downloaded"
            log.append({"file": target.name, "status": status, "bytes": len(data), "from": last_source})
            if suffix == ".zip":
                have_data = True
            continue
        log.append({"file": target.name, "status": status, "bytes": target.stat().st_size})
        if suffix == ".zip":
            have_data = True
    return have_data


def newest_directory_year() -> int:
    """The newest year NCES has published a directory (HD) file for."""
    this_year = datetime.date.today().year
    for year in range(this_year, this_year - 6, -1):
        local = RAW / f"HD{year}.zip"
        if local.exists() and local.stat().st_size > 0:
            return year
        data = get(f"HD{year}.zip")
        if data is not None:
            local.write_bytes(data)
            print(f"got   HD{year}.zip  ({len(data) // 1024:,} KB)  <- newest directory")
            return year
        print(f"      HD{year}: not found ({last_miss})")
    raise SystemExit("No IPEDS directory file found for the last six years. Is nces.ed.gov reachable?")


def main() -> None:
    if len(sys.argv) >= 2 and sys.argv[1] == "--check":
        check(sys.argv[2:] or ["HD2025", "EF2024A", "HD2024"])
        return
    RAW.mkdir(parents=True, exist_ok=True)
    if len(sys.argv) >= 3:
        first, last = int(sys.argv[1]), int(sys.argv[2])
    else:
        last = newest_directory_year()
        first = last - YEARS_BACK
    print(f"IPEDS years {first}-{last} -> {RAW}")

    log: list[dict] = []
    for year in range(first, last + 1):
        for pattern in FILES:
            fetch(pattern.format(y=year), log)

    for pattern in NEWEST_ONLY:
        for year in range(last, last - LOOK_BACK - 1, -1):
            name = pattern.format(y=year, p=f"{(year - 1) % 100:02d}", s=f"{year % 100:02d}")
            if fetch(name, log):
                break
            # Not posted for this year: drop its MISS lines and try the year before.
            log[:] = [f for f in log if not f["file"].startswith(name)]
        else:
            print(f"MISS  {pattern}: nothing for {last - LOOK_BACK}-{last}")
            log.append({"file": pattern, "status": "missing"})

    MANIFEST.write_text(
        json.dumps(
            {
                "sources": BASES,
                "fetchedOn": datetime.date.today().isoformat(),
                "firstYear": first,
                "lastYear": last,
                "files": log,
            },
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )
    got = sum(1 for f in log if f["status"] in ("have", "downloaded"))
    missing = [f["file"] for f in log if f["status"] == "missing"]
    print(f"\n{got} files on disk, {len(missing)} not found: {', '.join(missing) or 'none'}")
    print(f"wrote {MANIFEST}")


if __name__ == "__main__":
    main()
