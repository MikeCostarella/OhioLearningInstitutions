import { useState } from 'react';
import type { Institution } from '../types';
import { UNDERGRAD, levelName, programRows, type FieldChoice, type Programs } from '../data/programs';

interface ProgramsSectionProps {
  inst: Institution;
  programs: Programs | null;
  /** The field of study / level filter that is on, to answer it first. */
  field: FieldChoice | null;
  level: number | null;
}

const TOP = 6;

/** The companion app: the same federal awards data, seen major-first. */
const MAJORS_APP = 'https://mikecostarella.github.io/OhioCollegeMajors/';

/**
 * What this school awarded last year: the answer to the field the visitor
 * picked (if any), then its largest programs, then all of them on request.
 */
export default function ProgramsSection({ inst, programs, field, level }: ProgramsSectionProps) {
  const [showAll, setShowAll] = useState(false);
  // The table opens on undergraduate programs (what a senior is choosing
  // among) unless a graduate level is the filter or the school has none.
  const [scope, setScope] = useState<'undergrad' | 'all' | null>(null);
  if (!programs || !inst.unitid) return null;
  const all = programRows(programs, inst, null, null);
  if (all.length === 0) return null;
  const total = all.reduce((s, r) => s + r[2], 0);
  const picked = field || level !== null ? programRows(programs, inst, field, level) : [];
  const pickedTotal = picked.reduce((s, r) => s + r[2], 0);
  const undergrad = programRows(programs, inst, null, UNDERGRAD);
  const undergradTotal = undergrad.reduce((s, r) => s + r[2], 0);
  const graduateFilter = level !== null && level !== UNDERGRAD && level > 2;
  const view = scope ?? (undergrad.length > 0 && !graduateFilter ? 'undergrad' : 'all');
  const list = view === 'undergrad' ? undergrad : all;
  const shown = showAll ? list : list.slice(0, TOP);
  const pickedName = field
    ? field.code.length === 2
      ? `all ${field.label}`
      : field.label
    : `${levelName(programs, level)} programs`;

  return (
    <div className="programs">
      <div className="modal-field-label">
        Degrees and certificates awarded, {programs.year}: {total.toLocaleString()}
        {undergrad.length > 0 && undergradTotal < total ? ` (${undergradTotal.toLocaleString()} undergraduate)` : ''}
      </div>
      {(field || level !== null) && (
        <div className="programs-picked">
          {pickedTotal > 0 ? (
            <>
              <strong>{pickedTotal.toLocaleString()}</strong> in {pickedName}
              {field && level !== null ? ` at the ${levelName(programs, level).toLowerCase() === 'undergraduate' ? 'undergraduate' : levelName(programs, level)} level` : ''}
              {field && level === null && (
                <>
                  {' '}
                  (
                  {programs.levels
                    .map((name, i) => ({ name, n: picked.filter((r) => r[1] === i).reduce((s, r) => s + r[2], 0) }))
                    .filter((x) => x.n > 0)
                    .map((x) => `${x.name} ${x.n.toLocaleString()}`)
                    .join(', ')}
                  )
                </>
              )}
            </>
          ) : (
            <>None in {pickedName} that year.</>
          )}
        </div>
      )}
      {undergrad.length > 0 && undergrad.length < all.length && (
        <div className="column-set programs-scope" role="group" aria-label="Which programs to list">
          <button
            type="button"
            className={view === 'undergrad' ? 'on' : ''}
            aria-pressed={view === 'undergrad'}
            title="List certificate, associate and bachelor's programs"
            onClick={() => setScope('undergrad')}
          >
            Undergraduate
          </button>
          <button
            type="button"
            className={view === 'all' ? 'on' : ''}
            aria-pressed={view === 'all'}
            title="List every level, master's and doctoral included"
            onClick={() => setScope('all')}
          >
            All levels
          </button>
        </div>
      )}
      <table className="programs-table">
        <thead>
          <tr>
            <th>{showAll ? 'All fields of study' : 'Largest fields of study'}</th>
            <th>Level</th>
            <th className="num">Awards</th>
          </tr>
        </thead>
        <tbody>
          {shown.map(([cip, lvl, n]) => (
            <tr key={cip + '-' + lvl}>
              <td>
                {programs.fields[cip] ?? cip}{' '}
                <a
                  className="elsewhere-link"
                  href={`${MAJORS_APP}#/major/${cip}`}
                  target="_blank"
                  rel="noopener"
                  title={`Where else in Ohio is ${programs.fields[cip] ?? cip} awarded, and what does a year cost there? (new tab)`}
                >
                  elsewhere <span aria-hidden="true">&#8599;</span>
                </a>
              </td>
              <td>{programs.levels[lvl]}</td>
              <td className="num">{n.toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {list.length > TOP && (
        <button
          type="button"
          className="report-inline-btn"
          title={showAll ? 'Show only the largest fields of study' : 'List every field this school awarded in'}
          onClick={() => setShowAll((s) => !s)}
        >
          {showAll ? 'Show fewer' : `Show all ${list.length}`}
        </button>
      )}
      <div className="trend-note">
        Counts are awards made that year, by each graduate&rsquo;s first major. A program can exist and show
        none if no one finished it.
      </div>
    </div>
  );
}
