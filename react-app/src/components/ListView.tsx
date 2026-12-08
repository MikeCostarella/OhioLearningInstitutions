import { useEffect, useMemo, useState } from 'react';
import type { Institution, NearFilter } from '../types';
import { milesBetween } from '../utils/geo';
import { TYPE_BADGE_COLOR, CONTROL_COLOR } from '../utils/icons';
import SortableTable, { type Column } from './SortableTable';
import { awardsAt, type FieldChoice, type Programs } from '../data/programs';
import { admitRate, money, outcomesOf, OUTCOME_YEARS } from '../data/outcomes';
import CsvGate from "./CsvGate";

interface ListViewProps {
  institutions: Institution[];
  onSelect: (inst: Institution) => void;
  /** Download the rows now listed (after the filters and the search) as CSV. */
  onExport: (rows: Institution[]) => void;
  /** Fields of study by school, and the field/level filter that is on (if any). */
  programs: Programs | null;
  field: FieldChoice | null;
  level: number | null;
  /** The distance filter that is on, to show and rank by miles. */
  near: NearFilter | null;
  columnSet: ColumnSet;
  onColumnSet: (set: ColumnSet) => void;
}

// Same breakpoint as the CSS: above it the list is a sortable table, at or
// below it (phones) it is a stack of cards.
const WIDE = '(min-width: 761px)';

function useIsWide(): boolean {
  const [wide, setWide] = useState(() => window.matchMedia(WIDE).matches);
  useEffect(() => {
    const mq = window.matchMedia(WIDE);
    const onChange = () => setWide(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return wide;
}

const COLUMNS: Column<Institution>[] = [
  {
    key: 'name',
    label: 'Institution',
    value: (i) => i.name,
    render: (i) => <span className="list-name">{i.name}</span>,
  },
  { key: 'city', label: 'City', value: (i) => i.city },
  { key: 'county', label: 'County', value: (i) => i.county ?? '' },
  {
    key: 'type',
    label: 'Type',
    value: (i) => i.type,
    render: (i) => (
      <span className="badge" style={{ background: TYPE_BADGE_COLOR[i.type] }}>
        {i.type}
      </span>
    ),
  },
  {
    key: 'control',
    label: 'Control',
    value: (i) => i.control,
    render: (i) => (
      <span className="badge" style={{ background: CONTROL_COLOR[i.control] }}>
        {i.control}
      </span>
    ),
  },
  { key: 'sector', label: 'Sector', value: (i) => i.sector ?? '' },
  {
    key: 'enrollment',
    label: 'Enrollment',
    value: (i) => i.enrollment ?? 0,
    format: (i) => (i.enrollment ? i.enrollment.toLocaleString() : ''),
    numeric: true,
  },
];

// The second column set: what a year costs, how hard it is to get in, how many finish.
export const COST_COLUMNS: Column<Institution>[] = [
  {
    key: 'tuition',
    label: `Tuition (Ohio) ${OUTCOME_YEARS.cost}`,
    value: (i) => outcomesOf(i)?.tuitIn ?? 0,
    format: (i) => (outcomesOf(i)?.tuitIn !== undefined ? money(outcomesOf(i)!.tuitIn!) : ''),
    missing: (i) => outcomesOf(i)?.tuitIn === undefined,
    numeric: true,
  },
  {
    key: 'tuitionOut',
    label: 'Out of state',
    value: (i) => outcomesOf(i)?.tuitOut ?? 0,
    format: (i) => (outcomesOf(i)?.tuitOut !== undefined ? money(outcomesOf(i)!.tuitOut!) : ''),
    missing: (i) => outcomesOf(i)?.tuitOut === undefined,
    numeric: true,
  },
  {
    key: 'netPrice',
    label: 'Net price',
    value: (i) => outcomesOf(i)?.netPrice ?? 0,
    format: (i) => (outcomesOf(i)?.netPrice !== undefined ? money(outcomesOf(i)!.netPrice!) : ''),
    missing: (i) => outcomesOf(i)?.netPrice === undefined,
    numeric: true,
  },
  {
    key: 'admitted',
    label: 'Admitted',
    // Open admission sorts as the easiest to get into.
    value: (i) => (outcomesOf(i)?.openAdmission ? 101 : admitRate(outcomesOf(i)) ?? 0),
    format: (i) => {
      const o = outcomesOf(i);
      const r = admitRate(o);
      return o?.openAdmission ? 'Open' : r !== null ? `${Math.round(r)}%` : '';
    },
    missing: (i) => !outcomesOf(i)?.openAdmission && admitRate(outcomesOf(i)) === null,
    numeric: true,
  },
  {
    key: 'gradRate',
    label: 'Graduated',
    value: (i) => outcomesOf(i)?.gradRate ?? 0,
    format: (i) => (outcomesOf(i)?.gradRate !== undefined ? `${outcomesOf(i)!.gradRate}%` : ''),
    missing: (i) => outcomesOf(i)?.gradRate === undefined,
    numeric: true,
  },
];

type ColumnSet = 'basics' | 'cost';

export default function ListView({
  institutions,
  onSelect,
  onExport,
  programs,
  field,
  level,
  near,
  columnSet,
  onColumnSet: setColumnSet,
}: ListViewProps) {
  const [query, setQuery] = useState('');
  const wide = useIsWide();

  // With a field of study or level picked, show how many awards each school
  // made in it and rank by that: the answer to "where can I study this?".
  const studyOn = programs !== null && (field !== null || level !== null);
  const awardsOf = (i: Institution) => (programs ? awardsAt(programs, i, field, level) : 0);
  const awardsLabel = programs ? `Awards ${programs.year}` : 'Awards';
  const base = columnSet === 'cost' ? [COLUMNS[0], COLUMNS[1], COLUMNS[4], ...COST_COLUMNS] : COLUMNS;
  const milesOf = (i: Institution) => (near ? milesBetween(near.lat, near.lng, i.lat, i.lng) : 0);
  const extra: Column<Institution>[] = [
    ...(studyOn ? [{ key: 'awards', label: awardsLabel, value: awardsOf, numeric: true }] : []),
    ...(near
      ? [{ key: 'miles', label: 'Miles', value: milesOf, format: (i: Institution) => milesOf(i).toFixed(0), numeric: true }]
      : []),
  ];
  const columns: Column<Institution>[] = [base[0], ...extra, ...base.slice(1)];
  // Ranked by awards when a field is picked, else nearest first, else by name.
  const initialSort: { key: string; dir: 'asc' | 'desc' } = studyOn
    ? { key: 'awards', dir: 'desc' }
    : near
      ? { key: 'miles', dir: 'asc' }
      : { key: 'name', dir: 'asc' };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = q
      ? institutions.filter(
          (i) =>
            i.name.toLowerCase().includes(q) ||
            i.city.toLowerCase().includes(q)
        )
      : institutions;
    return [...rows].sort((a, b) => a.name.localeCompare(b.name));
  }, [institutions, query]);

  return (
    <div id="list-view">
      <div className="list-toolbar">
        <input
          className="list-search"
          placeholder="Search by name or city..."
          aria-label="Search by name or city"
          title="Type part of an institution name or city to narrow the list"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="column-set" role="group" aria-label="Columns to show">
          <button
            type="button"
            className={columnSet === 'basics' ? 'on' : ''}
            aria-pressed={columnSet === 'basics'}
            title="Show city, county, type, control, sector and enrollment"
            onClick={() => setColumnSet('basics')}
          >
            Basics
          </button>
          <button
            type="button"
            className={columnSet === 'cost' ? 'on' : ''}
            aria-pressed={columnSet === 'cost'}
            title="Show tuition, net price after grants, share of applicants admitted and graduation rate"
            onClick={() => setColumnSet('cost')}
          >
            Cost and outcomes
          </button>
        </div>
        <span className="list-count" title="Institutions matching the filters and the search">{filtered.length} shown</span>
        <CsvGate>
          <button
            type="button"
            className="report-export"
            title="Download the institutions listed here as a CSV file that opens in Excel"
            disabled={filtered.length === 0}
            onClick={() => onExport(filtered)}
          >
            &#11015; Export CSV
          </button>
        </CsvGate>
      </div>

      {wide ? (
        <div className="list-table-card">
          <SortableTable
            key={initialSort.key + columnSet}
            caption="Ohio learning institutions"
            columns={columns}
            rows={filtered}
            rowKey={(i) => i.name}
            initialSort={initialSort}
            onRowClick={onSelect}
            rowHint={(i) => `Open details for ${i.name}`}
          />
        </div>
      ) : (
        filtered.map((inst) => (
          <div
            className="inst-card"
            key={inst.name}
            style={{ borderLeftColor: CONTROL_COLOR[inst.control] }}
            title={`Open details for ${inst.name}`}
            onClick={() => onSelect(inst)}
          >
            <h3>{inst.name}</h3>
            <div className="meta-line">
              {inst.city}, {inst.state} {inst.zip}
              {inst.enrollment ? ` • ${inst.enrollment.toLocaleString()} students` : ''}
              {studyOn ? ` • ${awardsOf(inst).toLocaleString()} awards` : ''}
              {near ? ` • ${milesOf(inst).toFixed(0)} mi` : ''}
            </div>
            {columnSet === 'cost' && (
              <div className="meta-line">
                {COST_COLUMNS.filter((c) => c.key !== 'tuitionOut' && !c.missing?.(inst))
                  .map((c) =>
                    c.format?.(inst) === 'Open' ? 'Open admission' : `${c.key === 'tuition' ? 'Tuition' : c.label} ${c.format?.(inst)}`
                  )
                  .join(' • ') || 'No federal cost or outcome figures'}
              </div>
            )}
            <div className="badges">
              <span className="badge" style={{ background: TYPE_BADGE_COLOR[inst.type] }}>
                {inst.type}
              </span>
              <span className="badge" style={{ background: CONTROL_COLOR[inst.control] }}>
                {inst.control}
              </span>
            </div>
          </div>
        ))
      )}
    </div>
  );
}
