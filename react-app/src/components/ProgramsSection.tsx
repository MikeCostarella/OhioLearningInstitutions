import { useState } from 'react';
import type { Institution } from '../types';
import { programRows, type FieldChoice, type Programs } from '../data/programs';

interface ProgramsSectionProps {
  inst: Institution;
  programs: Programs | null;
  /** The field of study / level filter that is on, to answer it first. */
  field: FieldChoice | null;
  level: number | null;
}

const TOP = 6;

/**
 * What this school awarded last year: the answer to the field the visitor
 * picked (if any), then its largest programs, then all of them on request.
 */
export default function ProgramsSection({ inst, programs, field, level }: ProgramsSectionProps) {
  const [showAll, setShowAll] = useState(false);
  if (!programs || !inst.unitid) return null;
  const all = programRows(programs, inst, null, null);
  if (all.length === 0) return null;
  const total = all.reduce((s, r) => s + r[2], 0);
  const picked = field || level !== null ? programRows(programs, inst, field, level) : [];
  const pickedTotal = picked.reduce((s, r) => s + r[2], 0);
  const shown = showAll ? all : all.slice(0, TOP);
  const pickedName = field
    ? field.code.length === 2
      ? `all ${field.label}`
      : field.label
    : `${programs.levels[level ?? 0]} programs`;

  return (
    <div className="programs">
      <div className="modal-field-label">
        Degrees and certificates awarded, {programs.year}: {total.toLocaleString()}
      </div>
      {(field || level !== null) && (
        <div className="programs-picked">
          {pickedTotal > 0 ? (
            <>
              <strong>{pickedTotal.toLocaleString()}</strong> in {pickedName}
              {field && level !== null ? ` at the ${programs.levels[level]} level` : ''}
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
              <td>{programs.fields[cip] ?? cip}</td>
              <td>{programs.levels[lvl]}</td>
              <td className="num">{n.toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {all.length > TOP && (
        <button
          type="button"
          className="report-inline-btn"
          title={showAll ? 'Show only the largest fields of study' : 'List every field this school awarded in'}
          onClick={() => setShowAll((s) => !s)}
        >
          {showAll ? 'Show fewer' : `Show all ${all.length}`}
        </button>
      )}
      <div className="trend-note">
        Counts are awards made that year, by each graduate&rsquo;s first major. A program can exist and show
        none if no one finished it.
      </div>
    </div>
  );
}
