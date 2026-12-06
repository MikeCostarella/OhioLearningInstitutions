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
}

export interface Filters {
  types: Set<InstitutionType>;
  controls: Set<Control>;
  /** One county by name, or null for all of Ohio. */
  county: string | null;
}

export const ALL_TYPES: InstitutionType[] = [
  'University',
  'University Branch',
  'College',
  'Community College',
];

export const ALL_CONTROLS: Control[] = ['Public', 'Private'];
