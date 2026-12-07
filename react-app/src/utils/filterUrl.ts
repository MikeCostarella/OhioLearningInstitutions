import { ALL_CONTROLS, ALL_TYPES } from '../types';
import type { Control, Filters, InstitutionType } from '../types';
import { UNDERGRAD } from '../data/programs';

// The filters as a query string after the route, so a search can be bookmarked
// or sent to someone:
//   #/view/list?field=51.3801&level=bachelors&price=15000&cols=cost
// Only filters that are on are written; no query means no filters.
//
//   field   CIP code: six digits (51.3801) or a two-digit area (51)
//   level   undergrad | certificate | associate | bachelors | masters | doctoral | gradcert
//   price   most the average net price may be, in dollars
//   grad    least the graduation rate may be, in percent
//   county  county name
//   types   comma list of university, branch, college, community
//   control public | private
//   near    lat,lng,miles,label  (a county's label point; see below)
//   cols    cost  (the List shows the Cost and outcomes columns)
//
// A distance measured from "your location" is deliberately NOT written: a link
// someone passes on should not carry where they live, and "near me" means
// nothing to the person who opens it.

export type ListColumns = 'basics' | 'cost';

// Same order as LEVELS in tools/build-data.py (the programs file's `levels`).
const LEVEL_SLUGS = ['certificate', 'associate', 'bachelors', 'masters', 'doctoral', 'gradcert'];
const TYPE_SLUGS: Record<InstitutionType, string> = {
  University: 'university',
  'University Branch': 'branch',
  College: 'college',
  'Community College': 'community',
};
export const PRIVATE_SPOT = 'your location';

export function filtersToQuery(f: Filters, cols: ListColumns): string {
  const q = new URLSearchParams();
  if (f.field) q.set('field', f.field.code);
  if (f.level === UNDERGRAD) q.set('level', 'undergrad');
  else if (f.level !== null && LEVEL_SLUGS[f.level]) q.set('level', LEVEL_SLUGS[f.level]);
  if (f.maxNetPrice !== null) q.set('price', String(f.maxNetPrice));
  if (f.minGradRate !== null) q.set('grad', String(f.minGradRate));
  if (f.county) q.set('county', f.county);
  if (f.types.size < ALL_TYPES.length) q.set('types', ALL_TYPES.filter((t) => f.types.has(t)).map((t) => TYPE_SLUGS[t]).join(','));
  if (f.controls.size < ALL_CONTROLS.length) q.set('control', ALL_CONTROLS.filter((c) => f.controls.has(c)).map((c) => c.toLowerCase()).join(','));
  if (f.near && f.near.label !== PRIVATE_SPOT) {
    q.set('near', [f.near.lat.toFixed(4), f.near.lng.toFixed(4), f.near.miles, f.near.label].join(','));
  }
  if (cols === 'cost') q.set('cols', 'cost');
  // Readable in the address bar: keep commas and spaces legible.
  const s = q.toString().replace(/%2C/g, ',').replace(/\+/g, '%20');
  return s ? `?${s}` : '';
}

/** The query part of a hash ("#/view/list?field=51" -> "?field=51"), or "". */
export function queryOf(hash: string): string {
  const i = hash.indexOf('?');
  return i < 0 ? '' : hash.slice(i);
}

const num = (v: string | null, min: number, max: number): number | null => {
  if (v === null || v.trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
};

/** Filters from a query string. Anything missing or malformed is simply off. */
export function queryToFilters(query: string): { filters: Filters; cols: ListColumns } {
  const q = new URLSearchParams(query.replace(/^\?/, ''));
  const field = q.get('field');
  // UNDERGRAD is -1, the same number indexOf gives for "not found": keep them apart.
  const levelSlug = q.get('level') ?? '';
  const levelIndex = LEVEL_SLUGS.indexOf(levelSlug);
  const level = levelSlug === 'undergrad' ? UNDERGRAD : levelIndex >= 0 ? levelIndex : null;
  const typeSlugs = (q.get('types') ?? '').split(',');
  const types = ALL_TYPES.filter((t) => typeSlugs.includes(TYPE_SLUGS[t]));
  const controlSlugs = (q.get('control') ?? '').split(',');
  const controls = ALL_CONTROLS.filter((c) => controlSlugs.includes(c.toLowerCase()));
  let near: Filters['near'] = null;
  const parts = (q.get('near') ?? '').split(',');
  if (parts.length >= 4) {
    const lat = num(parts[0], -90, 90);
    const lng = num(parts[1], -180, 180);
    const miles = num(parts[2], 1, 500);
    const label = parts.slice(3).join(',').slice(0, 60);
    if (lat !== null && lng !== null && miles !== null && label && label !== PRIVATE_SPOT) near = { lat, lng, miles, label };
  }
  return {
    filters: {
      types: new Set<InstitutionType>(q.has('types') ? types : ALL_TYPES),
      controls: new Set<Control>(q.has('control') ? controls : ALL_CONTROLS),
      county: q.get('county') || null,
      // The name is filled in once the programs file has loaded.
      field: field && /^\d{2}(\.\d{4})?$/.test(field) ? { code: field, label: field } : null,
      level,
      maxNetPrice: num(q.get('price'), 0, 1000000),
      minGradRate: num(q.get('grad'), 0, 100),
      near,
    },
    cols: q.get('cols') === 'cost' ? 'cost' : 'basics',
  };
}
