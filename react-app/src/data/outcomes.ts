import raw from './outcomes.json';
import type { Institution } from '../types';

// Cost, admissions and graduation figures for each institution, written by
// tools/build-data.py from the IPEDS cost, admissions and graduation-rate
// files. Keyed by federal UNITID. Every figure is optional: a school IPEDS has
// no figure for simply lacks the key.
export interface Outcomes {
  /** Published tuition and required fees for a full-time first-time undergraduate, one year. */
  tuitIn?: number;
  /** Only when it differs from in-state (community colleges with a home district). */
  tuitDistrict?: number;
  tuitOut?: number;
  books?: number;
  /** On-campus food and housing, one year. */
  housing?: number;
  /** Average yearly price after grants, living costs included, for students awarded grant aid. */
  netPrice?: number;
  /** The same by family income band (see NET_PRICE_BANDS); null where IPEDS has no figure. */
  netByIncome?: (number | null)[];
  applicants?: number;
  admitted?: number;
  act25?: number;
  act75?: number;
  satRead25?: number;
  satRead75?: number;
  satMath25?: number;
  satMath75?: number;
  /** Enrolls first-time undergraduates and files no admissions survey: admits without selection. */
  openAdmission?: boolean;
  /** Percent of full-time first-time students finishing within 150% of normal program time. */
  gradRate?: number;
  /** Bachelor's seekers finishing in 4 / 6 years. */
  grad4?: number;
  grad6?: number;
  transferOut?: number;
}

interface OutcomesFile {
  source: string;
  years: { cost: string; netPrice: string | null; admissions: string | null; graduation: string | null };
  netPriceBands: string[];
  byUnitid: Record<string, Outcomes>;
}

const file = raw as unknown as OutcomesFile;

export const OUTCOME_YEARS = file.years;
export const NET_PRICE_BANDS = file.netPriceBands;

export function outcomesOf(inst: Institution): Outcomes | null {
  if (!inst.unitid) return null;
  return file.byUnitid[String(inst.unitid)] ?? null;
}

/** Percent of applicants admitted, or null for open admission / no figure. */
export function admitRate(o: Outcomes | null): number | null {
  if (!o || !o.applicants || o.admitted === undefined) return null;
  return (o.admitted / o.applicants) * 100;
}

export const money = (n: number) => '$' + n.toLocaleString();

export const NET_PRICE_CHOICES = [10000, 15000, 20000, 25000, 30000];
export const GRAD_RATE_CHOICES = [30, 40, 50, 60, 70];
