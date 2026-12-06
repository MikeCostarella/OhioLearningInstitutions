import { useEffect, useMemo, useState } from 'react';
import type { Institution } from '../types';
import { TYPE_BADGE_COLOR, CONTROL_COLOR } from '../utils/icons';
import SortableTable, { type Column } from './SortableTable';

interface ListViewProps {
  institutions: Institution[];
  onSelect: (inst: Institution) => void;
  /** Download the rows now listed (after the filters and the search) as CSV. */
  onExport: (rows: Institution[]) => void;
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

export default function ListView({ institutions, onSelect, onExport }: ListViewProps) {
  const [query, setQuery] = useState('');
  const wide = useIsWide();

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
        <span className="list-count" title="Institutions matching the filters and the search">{filtered.length} shown</span>
        <button
          type="button"
          className="report-export"
          title="Download the institutions listed here as a CSV file that opens in Excel"
          disabled={filtered.length === 0}
          onClick={() => onExport(filtered)}
        >
          &#11015; Export CSV
        </button>
      </div>

      {wide ? (
        <div className="list-table-card">
          <SortableTable
            caption="Ohio learning institutions"
            columns={COLUMNS}
            rows={filtered}
            rowKey={(i) => i.name}
            initialSort={{ key: 'name', dir: 'asc' }}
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
            </div>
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
