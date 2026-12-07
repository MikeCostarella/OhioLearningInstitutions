export type InstitutionType =
  | 'University'
  | 'University Branch'
  | 'College'
  | 'Community College';

export type Control = 'Public' | 'Private';

export interface Institution {
  name: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  type: InstitutionType;
  control: Control;
  sector?: string;
  enrollment?: number;
  enrYear?: number;
  website?: string;
  cityWebsite?: string;
  parentUniversity?: string;
  tab: 'main' | 'branch';
  lat: number;
  lng: number;
  /** Federal IPEDS institution ID; absent when IPEDS has no record of its own. */
  unitid?: number;
  /** County name without "County" (from the IPEDS directory). */
  county?: string;
  /** 5-digit county FIPS code. */
  countyFips?: string;
  hbcu?: boolean;
  /** The school's own pages for applicants, as reported to IPEDS (tools/build-data.py). */
  applyUrl?: string;
  admissionsUrl?: string;
  aidUrl?: string;
  netPriceUrl?: string;
}

/**
 * An out-of-state institution within 25 miles of the Ohio line, from the IPEDS
 * directory (tools/build-data.py writes data/neighbors.json). Context only:
 * never counted with the Ohio institutions.
 */
export interface Neighbor {
  unitid: number;
  name: string;
  address: string;
  city: string;
  state: string;
  stateName: string;
  zip: string;
  /** Derived from the IPEDS name and sector, to pick the map icon. */
  type: InstitutionType;
  control: Control;
  sector: string;
  website: string;
  lat: number;
  lng: number;
  /** Straight-line miles to the nearest point of the Ohio boundary. */
  milesToOhio: number;
  nearestOhioCounty: string;
}

export interface Filters {
  types: Set<InstitutionType>;
  controls: Set<Control>;
  /** One county by name, or null for all of Ohio. */
  county: string | null;
  /** A field of study (or whole area) the school must award in, or null. */
  field: { code: string; label: string } | null;
  /** Index into the programs file's `levels` (Associate, Bachelor's, ...), or null for any. */
  level: number | null;
  /** Average net price must be at or under this many dollars, or null. */
  maxNetPrice: number | null;
  /** Graduation rate must be at least this percent, or null. */
  minGradRate: number | null;
  /** Only schools within `miles` (straight line) of a spot, or null. */
  near: NearFilter | null;
}

export interface NearFilter {
  lat: number;
  lng: number;
  /** How the chip names the spot: "your location", "Trumbull County". */
  label: string;
  miles: number;
}

export const ALL_TYPES: InstitutionType[] = [
  'University',
  'University Branch',
  'College',
  'Community College',
];

export const ALL_CONTROLS: Control[] = ['Public', 'Private'];
