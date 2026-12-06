import { useState } from 'react';
import type { Institution } from '../types';
import { enrollmentSeries, enrollmentChange } from '../data/history';

// One series, one hue: the app's navy for the latest year, a lighter step of
// the same hue for the years before it.
const BAR = '#8fa6cf';
const BAR_LATEST = '#002868';
const INK = '#222';
const MUTED = '#666';

const W = 320;
const H = 118;
const PLOT_TOP = 18;
const PLOT_BOTTOM = 92;
const PAD_X = 6;

/** Rounded top, square foot: the bar grows out of the baseline. */
function barPath(x: number, y: number, w: number, h: number): string {
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`;
}

/**
 * Fall enrollment by year for one institution: a small bar chart with the
 * first and latest values labeled, the hovered year's value on demand, and a
 * one-line summary of the change. Renders nothing when there is no series.
 */
export default function EnrollmentTrend({ inst }: { inst: Institution }) {
  const [hover, setHover] = useState<number | null>(null);
  const series = enrollmentSeries(inst);
  if (!series) return null;
  const { years, values, note } = series;
  const change = enrollmentChange(inst);

  const max = Math.max(...values.map((v) => v ?? 0), 1);
  const slot = (W - PAD_X * 2) / years.length;
  const barW = Math.min(30, slot - 8);
  const firstIdx = values.findIndex((v) => v !== null);
  let lastIdx = -1;
  values.forEach((v, i) => {
    if (v !== null) lastIdx = i;
  });

  const summary = change
    ? `${change.from.toLocaleString()} in ${change.fromYear}, ${change.to.toLocaleString()} in ${change.toYear}: ${
        change.change === 0 ? 'no change' : `${change.change > 0 ? 'up' : 'down'} ${Math.abs(change.pct).toFixed(1)}%`
      }`
    : 'Only one year reported.';

  return (
    <div className="trend">
      <div className="modal-field-label">
        Fall enrollment, {years[0]} to {years[years.length - 1]}
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="trend-chart"
        role="img"
        aria-label={`Fall enrollment by year. ${summary}`}
        onMouseLeave={() => setHover(null)}
      >
        <line x1={PAD_X} x2={W - PAD_X} y1={PLOT_BOTTOM} y2={PLOT_BOTTOM} stroke="#d5dbe6" strokeWidth="1" />
        {years.map((year, i) => {
          const v = values[i];
          const cx = PAD_X + slot * i + slot / 2;
          const h = v === null ? 0 : Math.max(2, ((PLOT_BOTTOM - PLOT_TOP) * v) / max);
          const y = PLOT_BOTTOM - h;
          const labeled = hover === i || (hover === null && (i === firstIdx || i === lastIdx));
          return (
            <g key={year}>
              {v !== null && <path d={barPath(cx - barW / 2, y, barW, h)} fill={i === lastIdx ? BAR_LATEST : BAR} />}
              {v !== null && labeled && (
                <text x={cx} y={y - 5} textAnchor="middle" fontSize="10.5" fontWeight="700" fill={INK}>
                  {v.toLocaleString()}
                </text>
              )}
              {v === null && (
                <text x={cx} y={PLOT_BOTTOM - 6} textAnchor="middle" fontSize="9.5" fill={MUTED}>
                  no data
                </text>
              )}
              <text x={cx} y={PLOT_BOTTOM + 14} textAnchor="middle" fontSize="10.5" fill={MUTED}>
                {year}
              </text>
              {/* Whole column is the hover target, not just the bar. */}
              <rect
                x={cx - slot / 2}
                y={0}
                width={slot}
                height={H}
                fill="transparent"
                onMouseEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
              >
                <title>{v === null ? `Fall ${year}: no data` : `Fall ${year}: ${v.toLocaleString()} students`}</title>
              </rect>
            </g>
          );
        })}
      </svg>
      <div className="trend-summary">{summary}</div>
      {note && <div className="trend-note">{note}</div>}
      <ul className="sr-only">
        {years.map((year, i) => (
          <li key={year}>
            Fall {year}: {values[i] === null ? 'no data' : `${(values[i] as number).toLocaleString()} students`}
          </li>
        ))}
      </ul>
    </div>
  );
}
