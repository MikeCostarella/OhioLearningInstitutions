"""Download the federal IPEDS files this app is built from.

IPEDS (the U.S. Department of Education's Integrated Postsecondary Education
Data System) publishes one zip per survey file per year. This script fetches:

    HD<year>     institution directory: name, address, county, coordinates,
                 control, sector, website (one row per institution)
    EF<year>A    fall enrollment: headcount by level
    C<year>_A    completions: awards by field of study (CIP code) and level

and each file's data dictionary (<name>_Dict.zip).

Run from the repo root, in PowerShell or cmd:

    python tools\\fetch-ipeds.py            # newest directory year + the 5 before it
    python tools\\fetch-ipeds.py 2019 2024  # an explicit range of years

Zips land in SourceData\\ipeds\\raw\\ (git-ignored: they can always be fetched
again). Files already there are skipped, so a re-run only gets what is missing.
A year that NCES has not published yet is reported as MISS, not as an error.
What was fetched is recorded in SourceData\\ipeds\\manifest.json.

Standard library only. No account or API key is needed.
Same sources as CS_IntroToHEI_IPEDS/examples/01_download_ipeds.py.
"""
from __future__ import annotations

import datetime
import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

BASE = "https://nces.ed.gov/ipeds/datacenter/data/"
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "SourceData" / "ipeds"
RAW = OUT / "raw"
MANIFEST = OUT / "manifest.json"

# {y} is the year in the file name, not always the academic year described.
FILES = ["HD{y}", "EF{y}A", "C{y}_A"]
YEARS_BACK = 5

HEADERS = {"User-Agent": "Mozilla/5.0 (OhioLearningInstitutions data build; Mike.Costarella@gmail.com)"}


def get(url: str) -> bytes | None:
    """The zip at url, or None when NCES has no such file."""
    req = urllib.request.Request(url, headers=HEADERS)
    try:
        with urllib.request.urlopen(req, timeout=180) as resp:
            data = resp.read()
    except urllib.error.HTTPError as exc:
        if exc.code in (403, 404):
            return None
        raise
    # A missing file can come back as an HTML page with status 200.
    return data if data[:2] == b"PK" else None


def fetch(name: str, log: list[dict]) -> bool:
    """Fetch <name>.zip and its dictionary. True when the data zip is on disk."""
    have_data = False
    for suffix in (".zip", "_Dict.zip"):
        target = RAW / f"{name}{suffix}"
        if target.exists() and target.stat().st_size > 0:
            print(f"have  {target.name}")
            status = "have"
        else:
            data = get(BASE + name + suffix)
            if data is None:
                print(f"MISS  {name}{suffix} (not published)")
                log.append({"file": f"{name}{suffix}", "status": "missing"})
                continue
            target.write_bytes(data)
            print(f"got   {target.name}  ({len(data) // 1024:,} KB)")
            status = "downloaded"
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
        data = get(f"{BASE}HD{year}.zip")
        if data is not None:
            local.write_bytes(data)
            print(f"got   HD{year}.zip  ({len(data) // 1024:,} KB)  <- newest directory")
            return year
        print(f"      HD{year}: not published yet")
    raise SystemExit("No IPEDS directory file found for the last six years. Is nces.ed.gov reachable?")


def main() -> None:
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

    MANIFEST.write_text(
        json.dumps(
            {
                "source": BASE,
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
    print(f"\n{got} files on disk, {len(missing)} not published: {', '.join(missing) or 'none'}")
    print(f"wrote {MANIFEST}")


if __name__ == "__main__":
    main()
