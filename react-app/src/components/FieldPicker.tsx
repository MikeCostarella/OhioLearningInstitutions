import { useMemo, useState } from 'react';
import type { Institution } from '../types';
import { fieldOptions, searchFields, type FieldChoice, type Programs } from '../data/programs';

interface FieldPickerProps {
  programs: Programs | null;
  /** Institutions to count schools and awards over (all of Ohio's). */
  institutions: Institution[];
  level: number | null;
  onPick: (choice: FieldChoice) => void;
  /** The input's id, when two pickers can be on screen (defaults to filter-field). */
  inputId?: string;
}

/**
 * "What do you want to study?" Type a few letters and pick a field (Registered
 * Nursing) or a whole area (Health Professions). Each suggestion says how many
 * schools award it and how many awards they made.
 */
export default function FieldPicker({ programs, institutions, level, onPick, inputId = 'filter-field' }: FieldPickerProps) {
  const [query, setQuery] = useState('');
  const options = useMemo(
    () => (programs ? fieldOptions(programs, institutions, level) : []),
    [programs, institutions, level]
  );
  const results = useMemo(() => searchFields(options, query), [options, query]);
  const typed = query.trim().length >= 2;

  return (
    <div className="field-picker">
      <input
        id={inputId}
        className="field-input"
        type="search"
        autoComplete="off"
        placeholder={programs ? 'nursing, engineering, welding…' : 'Loading fields of study…'}
        aria-label="Field of study"
        title="Type what you want to study, then pick a field or a whole area from the list"
        disabled={!programs}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && typed && results[0]) {
            onPick(results[0]);
            setQuery('');
          } else if (e.key === 'Escape') {
            setQuery('');
          }
        }}
      />
      {typed && (
        <ul className="field-results" role="listbox" aria-label="Matching fields of study">
          {results.length === 0 && <li className="field-empty">No field of study matches &ldquo;{query.trim()}&rdquo;.</li>}
          {results.map((o) => (
            <li key={o.kind + o.code}>
              <button
                type="button"
                role="option"
                aria-selected="false"
                title={`Show the ${o.schools} ${o.schools === 1 ? 'school' : 'schools'} that awarded degrees or certificates in ${o.label}`}
                onClick={() => {
                  onPick(o);
                  setQuery('');
                }}
              >
                <span className="field-name">
                  {o.kind === 'area' ? `All ${o.label}` : o.label}
                  {o.kind === 'field' && o.area && <span className="field-area"> &middot; {o.area}</span>}
                </span>
                <span className="field-count">
                  {o.schools} {o.schools === 1 ? 'school' : 'schools'} &middot; {o.awards.toLocaleString()} awards
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
