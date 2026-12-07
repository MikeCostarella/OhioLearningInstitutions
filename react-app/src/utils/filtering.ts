import type { Filters, Institution } from '../types';
import { awardsAt, type Programs } from '../data/programs';
import { outcomesOf } from '../data/outcomes';
import { milesBetween } from './geo';

/**
 * Whether one institution passes the filters. A school with no federal figure
 * cannot pass a price or graduation-rate filter. `skipField` leaves the field
 * of study and level out (the Fields of study report ranks every field).
 */
export function passesFilters(
  i: Institution,
  f: Filters,
  programs: Programs | null,
  skipField = false
): boolean {
  if (!f.types.has(i.type) || !f.controls.has(i.control)) return false;
  if (f.county !== null && i.county !== f.county) return false;
  if (f.maxNetPrice !== null || f.minGradRate !== null) {
    const o = outcomesOf(i);
    if (f.maxNetPrice !== null && (o?.netPrice === undefined || o.netPrice > f.maxNetPrice)) return false;
    if (f.minGradRate !== null && (o?.gradRate === undefined || o.gradRate < f.minGradRate)) return false;
  }
  if (f.near !== null && milesBetween(f.near.lat, f.near.lng, i.lat, i.lng) > f.near.miles) return false;
  if (!skipField && (f.field !== null || f.level !== null)) {
    if (programs === null || awardsAt(programs, i, f.field, f.level) === 0) return false;
  }
  return true;
}
