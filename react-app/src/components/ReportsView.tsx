import { useEffect, useMemo, useState } from 'react';
import type { FeatureCollection } from 'geojson';
import type { Institution, InstitutionType, Neighbor } from '../types';
import { neighbors } from '../data';
import { enrollmentChange, HISTORY_FIRST, HISTORY_LAST, type EnrollmentChange } from '../data/history';
import { ALL_TYPES } from '../types';
import { loadBoundary } from '../data/boundaries';
import { findJurisdiction } from '../utils/geo';
import { exportRowsCSV } from '../utils/csv';
import { REPORTS, type ReportId } from '../routes';
import SortableTable, { type Column } from './SortableTable';
import { COST_COLUMNS } from './ListView';
import { money, outcomesOf } from '../data/outcomes';
import { levelName, fieldOptions, type FieldChoice, type FieldOption, type Programs } from '../data/programs';
import CsvGate from "./CsvGate";

interface ReportsViewProps {
  /** The institutions passing the menu's filters. */
  institutions: Institution[];
  /** How many institutions exist before filtering. */
  totalCount: number;
  report: ReportId;
  onReportChange: (id: ReportId) => void;
  onSelect: (inst: Institution) => void;
  onSelectNeighbor: (n: Neighbor) => void;
  /** Whether the map's out-of-state layer is on, and its switch. */
  showNeighbors: boolean;
  onToggleNeighbors: () => void;
  /** Fields of study by school; null until loaded. */
  programs: Programs | null;
  /** The filtered schools before any field-of-study filter. */
  fieldInstitutions: Institution[];
  level: number | null;
  /** A field was clicked in the Fields of study report. */
  onPickField: (choice: FieldChoice) => void;
}

interface CountyRow {
  county: string;
  total: number;
  pub: number;
  priv: number;
  enrollment: number;
  largest: string;
}

interface TypeRow {
  type: InstitutionType | 'All types';
  total: number;
  pub: number;
  priv: number;
  enrollment: number;
  share: number;
}

interface RankRow {
  rank: number;
  inst: Institution;
}

const pct = (n: number) => `${n.toFixed(1)}%`;

function toCsv<T>(filename: string, columns: Column<T>[], rows: T[]) {
  exportRowsCSV(
    filename,
    columns.map((c) => c.label),
    rows.map((r) => columns.map((c) => c.value(r)))
  );
}

/** The companion app: the same federal awards data, seen major-first. */
const MAJORS_APP = 'https://mikecostarella.github.io/OhioCollegeMajors/';

export default function ReportsView({
  institutions,
  totalCount,
  report,
  onReportChange,
  onSelect,
  onSelectNeighbor,
  showNeighbors,
  onToggleNeighbors,
  programs,
  fieldInstitutions,
  level,
  onPickField,
}: ReportsViewProps) {
  const meta = REPORTS.find((r) => r.id === report) ?? REPORTS[0];

  // County boundaries are fetched on demand (same cached file the map uses).
  const [counties, setCounties] = useState<FeatureCollection | null>(null);
  const [countiesFailed, setCountiesFailed] = useState(false);
  useEffect(() => {
    if (report !== 'counties' || counties) return;
    let alive = true;
    loadBoundary('counties')
      .then((c) => {
        if (alive) setCounties(c);
      })
      .catch(() => {
        if (alive) setCountiesFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [report, counties]);

  // ── By county ──
  const countyData = useMemo(() => {
    if (!counties) return null;
    const rows = new Map<string, CountyRow & { top: number }>();
    for (const f of counties.features) {
      const name = String((f.properties as Record<string, unknown> | null)?.name ?? '');
      if (name) rows.set(name, { county: name, total: 0, pub: 0, priv: 0, enrollment: 0, largest: '', top: -1 });
    }
    let unplaced = 0;
    for (const i of institutions) {
      // The county comes from the IPEDS directory; the map lookup is only a
      // fallback for a record that has none.
      const name = i.county ?? findJurisdiction(i.lat, i.lng, counties)?.name;
      const row = name ? rows.get(name) : undefined;
      if (!row) {
        unplaced += 1;
        continue;
      }
      row.total += 1;
      if (i.control === 'Public') row.pub += 1;
      else row.priv += 1;
      const enr = i.enrollment ?? 0;
      row.enrollment += enr;
      if (enr > row.top) {
        row.top = enr;
        row.largest = i.name;
      }
    }
    const list: CountyRow[] = [...rows.values()];
    return { list, unplaced, withAny: list.filter((r) => r.total > 0).length };
  }, [counties, institutions]);

  const countyColumns: Column<CountyRow>[] = [
    { key: 'county', label: 'County', value: (r) => r.county },
    { key: 'total', label: 'Campuses', value: (r) => r.total, numeric: true },
    { key: 'pub', label: 'Public', value: (r) => r.pub, numeric: true },
    { key: 'priv', label: 'Private', value: (r) => r.priv, numeric: true },
    { key: 'enrollment', label: 'Enrollment', value: (r) => r.enrollment, numeric: true },
    { key: 'largest', label: 'Largest campus', value: (r) => r.largest },
  ];

  // ── By type and control ──
  const typeRows = useMemo(() => {
    const all = institutions.reduce((s, i) => s + (i.enrollment ?? 0), 0);
    const make = (type: TypeRow['type'], set: Institution[]): TypeRow => {
      const enrollment = set.reduce((s, i) => s + (i.enrollment ?? 0), 0);
      return {
        type,
        total: set.length,
        pub: set.filter((i) => i.control === 'Public').length,
        priv: set.filter((i) => i.control === 'Private').length,
        enrollment,
        share: all ? (enrollment / all) * 100 : 0,
      };
    };
    const rows = ALL_TYPES.map((t) => make(t, institutions.filter((i) => i.type === t)));
    return { rows, totalRow: make('All types', institutions) };
  }, [institutions]);

  const typeColumns: Column<TypeRow>[] = [
    { key: 'type', label: 'Type', value: (r) => r.type },
    { key: 'total', label: 'Institutions', value: (r) => r.total, numeric: true },
    { key: 'pub', label: 'Public', value: (r) => r.pub, numeric: true },
    { key: 'priv', label: 'Private', value: (r) => r.priv, numeric: true },
    { key: 'enrollment', label: 'Enrollment', value: (r) => r.enrollment, numeric: true },
    { key: 'share', label: 'Share of enrollment', value: (r) => r.share, format: (r) => pct(r.share), numeric: true },
  ];

  // ── Largest by enrollment ──
  const rankRows = useMemo<RankRow[]>(
    () =>
      [...institutions]
        .sort((a, b) => (b.enrollment ?? 0) - (a.enrollment ?? 0) || a.name.localeCompare(b.name))
        .map((inst, idx) => ({ rank: idx + 1, inst })),
    [institutions]
  );

  const rankColumns: Column<RankRow>[] = [
    { key: 'rank', label: '#', value: (r) => r.rank, numeric: true },
    { key: 'name', label: 'Institution', value: (r) => r.inst.name },
    { key: 'city', label: 'City', value: (r) => r.inst.city },
    { key: 'type', label: 'Type', value: (r) => r.inst.type },
    { key: 'control', label: 'Control', value: (r) => r.inst.control },
    { key: 'enrollment', label: 'Enrollment', value: (r) => r.inst.enrollment ?? 0, numeric: true },
  ];

  // ── Enrollment change ──
  const changeData = useMemo(() => {
    const rows: { inst: Institution; c: EnrollmentChange }[] = [];
    const left: string[] = [];
    for (const inst of institutions) {
      const c = enrollmentChange(inst);
      // Only full-period series are comparable with each other.
      if (c && c.fromYear === HISTORY_FIRST && c.toYear === HISTORY_LAST) rows.push({ inst, c });
      else left.push(inst.name);
    }
    const from = rows.reduce((s, r) => s + r.c.from, 0);
    const to = rows.reduce((s, r) => s + r.c.to, 0);
    return { rows, left, from, to, up: rows.filter((r) => r.c.change > 0).length, down: rows.filter((r) => r.c.change < 0).length };
  }, [institutions]);

  const changeColumns: Column<{ inst: Institution; c: EnrollmentChange }>[] = [
    { key: 'name', label: 'Institution', value: (r) => r.inst.name },
    { key: 'type', label: 'Type', value: (r) => r.inst.type },
    { key: 'control', label: 'Control', value: (r) => r.inst.control },
    { key: 'from', label: `Fall ${HISTORY_FIRST}`, value: (r) => r.c.from, numeric: true },
    { key: 'to', label: `Fall ${HISTORY_LAST}`, value: (r) => r.c.to, numeric: true },
    {
      key: 'change',
      label: 'Change',
      value: (r) => r.c.change,
      format: (r) => `${r.c.change > 0 ? '+' : ''}${r.c.change.toLocaleString()}`,
      numeric: true,
    },
    {
      key: 'pct',
      label: 'Change %',
      value: (r) => Math.round(r.c.pct * 10) / 10,
      format: (r) => `${r.c.pct > 0 ? '+' : ''}${r.c.pct.toFixed(1)}%`,
      numeric: true,
    },
  ];

  // ── Fields of study ──
  const fieldRows = useMemo<FieldOption[]>(
    () => (programs ? fieldOptions(programs, fieldInstitutions, level).filter((o) => o.kind === 'field') : []),
    [programs, fieldInstitutions, level]
  );
  const fieldColumns: Column<FieldOption>[] = [
    { key: 'label', label: 'Field of study', value: (o) => o.label },
    { key: 'area', label: 'Area', value: (o) => o.area },
    { key: 'schools', label: 'Schools', value: (o) => o.schools, numeric: true },
    { key: 'awards', label: programs ? `Awards ${programs.year}` : 'Awards', value: (o) => o.awards, numeric: true },
    {
      // The companion app is major-first: it lists every school that awards a
      // field, with what a year costs there. A six-digit CIP code opens it
      // directly; a two-digit area has no page of its own, so it searches.
      key: 'majorsApp',
      label: 'College Majors',
      // The CSV gets the link itself, so a downloaded report still leads there.
      value: (o) => (o.code.length === 2 ? `${MAJORS_APP}#/?area=${o.code}` : `${MAJORS_APP}#/major/${o.code}`),
      render: (o) => (
        <a
          className="report-inline-btn"
          href={
            o.code.length === 2
              ? `${MAJORS_APP}#/?area=${o.code}`
              : `${MAJORS_APP}#/major/${o.code}`
          }
          target="_blank"
          rel="noopener"
          title={`Open ${o.label} in Ohio College Majors: every school that awards it, at what level and what a year costs there (new tab)`}
          onClick={(e) => e.stopPropagation()}
        >
          Where to study it <span aria-hidden="true">&#8599;</span>
        </a>
      ),
    },
  ];

  // ── Cost and outcomes ──
  const costRows = useMemo(() => institutions.filter((i) => outcomesOf(i) !== null), [institutions]);
  const costColumns: Column<Institution>[] = [
    { key: 'name', label: 'Institution', value: (i) => i.name },
    { key: 'control', label: 'Control', value: (i) => i.control },
    ...COST_COLUMNS,
  ];
  const medianNet = (control: Institution['control']) => {
    const v = costRows
      .filter((i) => i.control === control)
      .map((i) => outcomesOf(i)?.netPrice)
      .filter((n): n is number => n !== undefined)
      .sort((a, b) => a - b);
    if (v.length === 0) return null;
    const mid = Math.floor(v.length / 2);
    return { n: v.length, median: v.length % 2 ? v[mid] : Math.round((v[mid - 1] + v[mid]) / 2) };
  };
  const netPublic = medianNet('Public');
  const netPrivate = medianNet('Private');

  // ── Near Ohio (out of state) ── (not affected by the Ohio filters)
  const neighborColumns: Column<Neighbor>[] = [
    { key: 'name', label: 'Institution', value: (n) => n.name },
    { key: 'city', label: 'City', value: (n) => n.city },
    { key: 'state', label: 'State', value: (n) => n.stateName },
    { key: 'type', label: 'Type', value: (n) => n.type },
    { key: 'control', label: 'Control', value: (n) => n.control },
    { key: 'sector', label: 'Sector', value: (n) => n.sector },
    {
      key: 'miles',
      label: 'Miles to Ohio',
      value: (n) => n.milesToOhio,
      format: (n) => n.milesToOhio.toFixed(1),
      numeric: true,
    },
    { key: 'county', label: 'Nearest Ohio county', value: (n) => n.nearestOhioCounty },
  ];
  const neighborStates = useMemo(() => {
    const counts = new Map<string, number>();
    for (const n of neighbors) counts.set(n.stateName, (counts.get(n.stateName) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, []);

  const filtered = meta.id !== 'neighbors' && meta.id !== 'fields' && institutions.length !== totalCount;

  return (
    <div id="reports-view">
      <div className="report-picker" role="tablist" aria-label="Reports">
        {REPORTS.map((r) => (
          <button
            key={r.id}
            type="button"
            role="tab"
            aria-selected={r.id === meta.id}
            className={r.id === meta.id ? 'active' : ''}
            title={r.blurb}
            onClick={() => onReportChange(r.id)}
          >
            {r.label}
          </button>
        ))}
      </div>

      <div className="report-card">
        <div className="report-head">
          <div>
            <h2>{meta.label}</h2>
            <p>{meta.blurb}</p>
          </div>
          <CsvGate>
            <button
              type="button"
              className="report-export"
              title="Download this report as a CSV file that opens in Excel"
              disabled={(meta.id === 'counties' && !countyData) || (meta.id === 'fields' && !programs)}
              onClick={() => {
                if (meta.id === 'counties' && countyData) {
                  toCsv('ohio-learning-institutions-by-county.csv', countyColumns, countyData.list);
                } else if (meta.id === 'types') {
                  toCsv('ohio-learning-institutions-by-type.csv', typeColumns, [...typeRows.rows, typeRows.totalRow]);
                } else if (meta.id === 'largest') {
                  toCsv('ohio-learning-institutions-by-enrollment.csv', rankColumns, rankRows);
                } else if (meta.id === 'change') {
                  toCsv('ohio-learning-institutions-enrollment-change.csv', changeColumns, changeData.rows);
                } else if (meta.id === 'fields') {
                  toCsv('ohio-fields-of-study.csv', fieldColumns, fieldRows);
                } else if (meta.id === 'cost') {
                  toCsv('ohio-learning-institutions-cost-and-outcomes.csv', costColumns, costRows);
                } else if (meta.id === 'neighbors') {
                  toCsv('colleges-near-ohio-out-of-state.csv', neighborColumns, neighbors);
                }
              }}
            >
              &#11015; Export CSV
            </button>
          </CsvGate>
        </div>

        {filtered && (
          <p className="report-note">
            Filters are on: this report covers {institutions.length} of {totalCount} institutions. Clear them
            in the filter row above.
          </p>
        )}

        {meta.id === 'counties' &&
          (countyData ? (
            <>
              <p className="report-summary">
                <strong>{countyData.withAny}</strong> of {countyData.list.length} counties have at least one
                campus; <strong>{countyData.list.length - countyData.withAny}</strong> have none.
                {countyData.unplaced > 0 &&
                  ` ${countyData.unplaced} could not be placed in a county from their map coordinates.`}
              </p>
              <SortableTable
                caption="Campuses and enrollment by county"
                columns={countyColumns}
                rows={countyData.list}
                rowKey={(r) => r.county}
                initialSort={{ key: 'total', dir: 'desc' }}
              />
            </>
          ) : (
            <p className="report-note">
              {countiesFailed ? 'The county boundaries could not be loaded. Check the connection and reopen this report.' : 'Loading county boundaries…'}
            </p>
          ))}

        {meta.id === 'types' && (
          <>
            <p className="report-summary">
              <strong>{typeRows.totalRow.total}</strong> institutions enroll{' '}
              <strong>{typeRows.totalRow.enrollment.toLocaleString()}</strong> students: {typeRows.totalRow.pub}{' '}
              public and {typeRows.totalRow.priv} private.
            </p>
            <SortableTable
              caption="Institutions and enrollment by type"
              columns={typeColumns}
              rows={typeRows.rows}
              rowKey={(r) => r.type}
              initialSort={{ key: 'enrollment', dir: 'desc' }}
            />
          </>
        )}

        {meta.id === 'change' && (
          <>
            <p className="report-summary">
              Across these <strong>{changeData.rows.length}</strong> institutions, fall enrollment went from{' '}
              <strong>{changeData.from.toLocaleString()}</strong> in {HISTORY_FIRST} to{' '}
              <strong>{changeData.to.toLocaleString()}</strong> in {HISTORY_LAST} (
              {changeData.from
                ? `${changeData.to >= changeData.from ? '+' : ''}${(((changeData.to - changeData.from) / changeData.from) * 100).toFixed(1)}%`
                : 'n/a'}
              ): <strong>{changeData.up}</strong> grew and <strong>{changeData.down}</strong> shrank.
              {changeData.left.length > 0 &&
                ` Not included, for lack of a figure in both years: ${changeData.left.join(', ')}.`}
            </p>
            <SortableTable
              caption={`Fall enrollment change, ${HISTORY_FIRST} to ${HISTORY_LAST}`}
              columns={changeColumns}
              rows={changeData.rows}
              rowKey={(r) => r.inst.name}
              initialSort={{ key: 'pct', dir: 'desc' }}
              onRowClick={(r) => onSelect(r.inst)}
              rowHint={(r) => `Open details and the year-by-year chart for ${r.inst.name}`}
            />
            <p className="neighbor-note near-foot">
              Figures are as reported to the federal IPEDS survey: everyone enrolled at that campus each
              fall. A sharp change can reflect a change in what a school counts (high-school dual
              enrollment, an online program, a campus reported separately) as well as real growth or loss.
              {HISTORY_FIRST} is the last fall before the pandemic.
            </p>
          </>
        )}

        {meta.id === 'fields' &&
          (programs ? (
            <>
              <p className="report-summary">
                <strong>{fieldRows.length}</strong> fields of study and{' '}
                <strong>{fieldRows.reduce((s, o) => s + o.awards, 0).toLocaleString()}</strong>{' '}
                {level !== null ? `${levelName(programs, level)} ` : ''}awards in {programs.year}, across{' '}
                {fieldInstitutions.length} institutions
                {fieldInstitutions.length !== totalCount ? ' (the other filters are on)' : ''}. Click a field to
                list the schools that award it.
              </p>
              <SortableTable
                caption={`Fields of study by awards, ${programs.year}`}
                columns={fieldColumns}
                rows={fieldRows}
                rowKey={(o) => o.code}
                initialSort={{ key: 'awards', dir: 'desc' }}
                onRowClick={(o) => onPickField({ code: o.code, label: o.label })}
                rowHint={(o) => `List the ${o.schools} schools that award ${o.label}`}
              />
            </>
          ) : (
            <p className="report-note">Loading fields of study&hellip;</p>
          ))}

        {meta.id === 'cost' && (
          <>
            <p className="report-summary">
              <strong>{costRows.length}</strong> institutions with federal figures.
              {netPublic && (
                <>
                  {' '}
                  Median net price: public <strong>{money(netPublic.median)}</strong> ({netPublic.n} schools)
                </>
              )}
              {netPrivate && (
                <>
                  , private <strong>{money(netPrivate.median)}</strong> ({netPrivate.n} schools)
                </>
              )}
              .
            </p>
            <SortableTable
              caption="Cost, admissions and graduation by institution"
              columns={costColumns}
              rows={costRows}
              rowKey={(i) => i.name}
              initialSort={{ key: 'netPrice', dir: 'asc' }}
              onRowClick={onSelect}
              rowHint={(i) => `Open details for ${i.name}`}
            />
            <p className="report-note">
              Tuition is the published price for one year before aid. Net price is the average yearly cost after
              grants, living costs included, for students awarded grant aid (Ohio residents at public schools).
              Admitted is the share of first-time applicants offered a place; Open means no selective admissions.
              Graduated is the share of full-time first-time students finishing within one and a half times the
              normal program length. Blank means IPEDS has no figure.
            </p>
          </>
        )}

        {meta.id === 'neighbors' && (
          <>
            <p className="report-summary">
              <strong>{neighbors.length}</strong> schools:{' '}
              {neighborStates.map(([s, c]) => `${s} ${c}`).join(', ')}. Distances are straight lines to
              the state boundary, not driving miles. These schools are not counted in the Ohio totals.{' '}
              <button
                type="button"
                className="report-inline-btn"
                title={
                  showNeighbors
                    ? 'Stop drawing these schools on the Map tab'
                    : 'Draw these schools on the Map tab as gray markers'
                }
                onClick={onToggleNeighbors}
              >
                {showNeighbors ? 'Hide them on the map' : 'Show them on the map'}
              </button>
            </p>
            <SortableTable
              caption="Out-of-state institutions within 25 miles of Ohio"
              columns={neighborColumns}
              rows={neighbors}
              rowKey={(n) => String(n.unitid)}
              initialSort={{ key: 'miles', dir: 'asc' }}
              onRowClick={onSelectNeighbor}
              rowHint={(n) => `Open details for ${n.name}`}
            />
          </>
        )}

        {meta.id === 'largest' && (
          <SortableTable
            caption="Institutions ranked by enrollment"
            columns={rankColumns}
            rows={rankRows}
            rowKey={(r) => r.inst.name}
            initialSort={{ key: 'rank', dir: 'asc' }}
            onRowClick={(r) => onSelect(r.inst)}
            rowHint={(r) => `Open details for ${r.inst.name}`}
          />
        )}
      </div>
    </div>
  );
}
