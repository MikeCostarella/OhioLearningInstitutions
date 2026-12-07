// URL routes (fleet standard): every tab and report is reachable by URL.
//   #/view/map   #/view/list   #/view/reports
//   #/report/counties   #/report/types   #/report/largest   #/report/change   #/report/fields   #/report/cost   #/report/neighbors
//   Filters follow any of these as a query: #/view/list?field=51.3801&price=15000 (utils/filterUrl.ts)
//   #/find   opens the Find a college questions over the map (handled in App.tsx)

export type AppView = 'map' | 'list' | 'reports';
export type ReportId = 'counties' | 'types' | 'largest' | 'change' | 'fields' | 'cost' | 'neighbors';

export interface Route {
  view: AppView;
  report: ReportId;
}

export const TABS: { id: AppView; label: string; hint: string }[] = [
  { id: 'map', label: 'Map', hint: 'Show the institutions on a map of Ohio' },
  { id: 'list', label: 'List', hint: 'Show the institutions as a searchable, sortable list' },
  { id: 'reports', label: 'Reports', hint: 'Show summary reports: by county, by type, and by enrollment' },
];

export const REPORTS: { id: ReportId; label: string; blurb: string }[] = [
  {
    id: 'counties',
    label: 'By county',
    blurb: 'Campuses and enrollment in each of Ohio’s 88 counties, including the counties with none.',
  },
  {
    id: 'types',
    label: 'By type and control',
    blurb: 'How the institutions and their students split by type and by public or private control.',
  },
  {
    id: 'largest',
    label: 'Largest by enrollment',
    blurb: 'Every institution ranked by enrollment. Click a row for its details.',
  },
  {
    id: 'change',
    label: 'Enrollment change',
    blurb:
      'Fall enrollment at each institution in the first and latest years on file, with the change. Click a row for its details and year-by-year chart.',
  },
  {
    id: 'fields',
    label: 'Fields of study',
    blurb:
      'Every field Ohio\u2019s institutions awarded degrees or certificates in last year, with how many schools and how many awards. Click a field to list the schools.',
  },
  {
    id: 'cost',
    label: 'Cost and outcomes',
    blurb:
      'Tuition, average net price after grants, share of applicants admitted and graduation rate for each institution. Click a row for its details.',
  },
  {
    id: 'neighbors',
    label: 'Near Ohio (out of state)',
    blurb:
      'Public and private nonprofit colleges in Indiana, Kentucky, Michigan, Pennsylvania and West Virginia within 25 miles of the Ohio line. Click a row for its details.',
  },
];

export const DEFAULT_ROUTE: Route = { view: 'map', report: 'counties' };

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('?')[0].split('/').filter(Boolean);
  if (parts[0] === 'view' && TABS.some((t) => t.id === parts[1])) {
    return { ...DEFAULT_ROUTE, view: parts[1] as AppView };
  }
  if (parts[0] === 'report') {
    const found = REPORTS.find((r) => r.id === parts[1]);
    return { view: 'reports', report: found ? found.id : DEFAULT_ROUTE.report };
  }
  return DEFAULT_ROUTE;
}

export function routeHash(route: Route): string {
  if (route.view === 'reports') return `#/report/${route.report}`;
  return `#/view/${route.view}`;
}
