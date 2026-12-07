import type { Institution } from '../types';

// Degrees and certificates awarded, by field of study and level, written by
// tools/build-data.py from the IPEDS completions file. It is the app's largest
// data file, so it is loaded on demand, in its own chunk, after first paint.

/** [six-digit CIP code, index into `levels`, awards] */
export type ProgramRow = [string, number, number];

export interface Programs {
  source: string;
  /** Award year, e.g. "2024-25". */
  year: string;
  levels: string[];
  /** Two-digit CIP series -> name ("51" -> "Health Professions"). */
  families: Record<string, string>;
  /** Six-digit CIP code -> name. */
  fields: Record<string, string>;
  byUnitid: Record<string, ProgramRow[]>;
}

/** A field of study the visitor picked: one field, or a whole area. */
export interface FieldChoice {
  /** Six-digit CIP code ("51.3801") or a two-digit series ("51"). */
  code: string;
  label: string;
}

/**
 * A level filter is an index into `levels`, or UNDERGRAD for the three a
 * high-school senior is choosing among (certificate, associate, bachelor's).
 * It relies on the order tools/build-data.py writes: those three come first.
 */
export const UNDERGRAD = -1;
const UNDERGRAD_LAST = 2;

export function levelMatches(lvl: number, level: number | null): boolean {
  if (level === null) return true;
  return level === UNDERGRAD ? lvl <= UNDERGRAD_LAST : lvl === level;
}

export function levelName(p: Programs | null, level: number | null): string {
  if (level === null) return '';
  if (level === UNDERGRAD) return 'Undergraduate';
  return p?.levels[level] ?? '';
}

let cached: Promise<Programs> | null = null;

export function loadPrograms(): Promise<Programs> {
  if (!cached) {
    cached = import('./programs.json').then((m) => m.default as unknown as Programs);
  }
  return cached;
}

const matches = (cip: string, code: string) => (code.length === 2 ? cip.startsWith(code + '.') : cip === code);

/** This institution's rows, optionally narrowed to a field/area and a level. */
export function programRows(
  p: Programs,
  inst: Institution,
  field: FieldChoice | null,
  level: number | null
): ProgramRow[] {
  const rows = inst.unitid ? p.byUnitid[String(inst.unitid)] ?? [] : [];
  return rows.filter(
    ([cip, lvl]) => (field === null || matches(cip, field.code)) && levelMatches(lvl, level)
  );
}

export function awardsAt(p: Programs, inst: Institution, field: FieldChoice | null, level: number | null): number {
  return programRows(p, inst, field, level).reduce((sum, r) => sum + r[2], 0);
}

export interface FieldOption extends FieldChoice {
  kind: 'area' | 'field';
  /** The area a field belongs to (for a field), or '' for an area. */
  area: string;
  awards: number;
  schools: number;
}

/** Every area and field with its awards and number of schools, for the search box. */
export function fieldOptions(p: Programs, insts: Institution[], level: number | null): FieldOption[] {
  const fields = new Map<string, { awards: number; schools: Set<number> }>();
  const areas = new Map<string, { awards: number; schools: Set<number> }>();
  const bump = (m: Map<string, { awards: number; schools: Set<number> }>, key: string, n: number, id: number) => {
    let e = m.get(key);
    if (!e) m.set(key, (e = { awards: 0, schools: new Set() }));
    e.awards += n;
    e.schools.add(id);
  };
  for (const inst of insts) {
    if (!inst.unitid) continue;
    for (const [cip, lvl, n] of p.byUnitid[String(inst.unitid)] ?? []) {
      if (!levelMatches(lvl, level)) continue;
      bump(fields, cip, n, inst.unitid);
      bump(areas, cip.slice(0, 2), n, inst.unitid);
    }
  }
  const out: FieldOption[] = [];
  for (const [code, e] of areas) {
    out.push({ kind: 'area', code, label: p.families[code] ?? code, area: '', awards: e.awards, schools: e.schools.size });
  }
  for (const [code, e] of fields) {
    out.push({
      kind: 'field',
      code,
      label: p.fields[code] ?? code,
      area: p.families[code.slice(0, 2)] ?? '',
      awards: e.awards,
      schools: e.schools.size,
    });
  }
  return out;
}

/** Options whose name contains every word typed; areas first, then by awards. */
export function searchFields(options: FieldOption[], query: string, limit = 10): FieldOption[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  return options
    .filter((o) => {
      const hay = o.label.toLowerCase();
      return words.every((w) => hay.includes(w));
    })
    .sort((a, b) => (a.kind === b.kind ? b.awards - a.awards : a.kind === 'area' ? -1 : 1))
    .slice(0, limit);
}
