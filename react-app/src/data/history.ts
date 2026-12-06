import raw from './enrollment-history.json';
import type { Institution } from '../types';

// Fall headcount by year for each institution, written by tools/build-data.py
// from the IPEDS fall enrollment files. Keyed by federal UNITID.
interface HistoryFile {
  source: string;
  years: number[];
  byUnitid: Record<string, (number | null)[]>;
  notes: Record<string, string>;
}

const history = raw as HistoryFile;

export const HISTORY_YEARS: number[] = history.years;
export const HISTORY_FIRST = history.years[0];
export const HISTORY_LAST = history.years[history.years.length - 1];

export interface EnrollmentSeries {
  years: number[];
  values: (number | null)[];
  /** Why the series starts late or has a gap, when someone has recorded it. */
  note?: string;
}

export function enrollmentSeries(inst: Institution): EnrollmentSeries | null {
  if (!inst.unitid) return null;
  const values = history.byUnitid[String(inst.unitid)];
  if (!values || values.every((v) => v === null)) return null;
  return { years: history.years, values, note: history.notes[String(inst.unitid)] };
}

export interface EnrollmentChange {
  fromYear: number;
  toYear: number;
  from: number;
  to: number;
  change: number;
  pct: number;
}

/** Change from the first year that has a figure to the last that has one. */
export function enrollmentChange(inst: Institution): EnrollmentChange | null {
  const s = enrollmentSeries(inst);
  if (!s) return null;
  const first = s.values.findIndex((v) => v !== null);
  let last = -1;
  s.values.forEach((v, i) => {
    if (v !== null) last = i;
  });
  if (first < 0 || last <= first) return null;
  const from = s.values[first] as number;
  const to = s.values[last] as number;
  if (from === 0) return null;
  return {
    fromYear: s.years[first],
    toYear: s.years[last],
    from,
    to,
    change: to - from,
    pct: ((to - from) / from) * 100,
  };
}
