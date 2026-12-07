import { useMemo, useState, type ReactNode } from 'react';

export interface Column<T> {
  key: string;
  label: string;
  /** Sort and CSV value. */
  value: (row: T) => string | number;
  /** Cell text when it differs from the value (defaults to the value, numbers with separators). */
  format?: (row: T) => string;
  /** Cell content when it is more than text (a badge, say). */
  render?: (row: T) => ReactNode;
  numeric?: boolean;
  /** Rows with no figure in this column: kept at the bottom whichever way it is sorted. */
  missing?: (row: T) => boolean;
}

interface Props<T> {
  caption: string;
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  initialSort: { key: string; dir: 'asc' | 'desc' };
  onRowClick?: (row: T) => void;
  /** Hover text for a clickable row. */
  rowHint?: (row: T) => string;
}

/** A plain table whose column headers sort it. Numeric columns start descending. */
export default function SortableTable<T>({ caption, columns, rows, rowKey, initialSort, onRowClick, rowHint }: Props<T>) {
  const [sort, setSort] = useState(initialSort);

  const sorted = useMemo(() => {
    const col = columns.find((c) => c.key === sort.key) ?? columns[0];
    const sign = sort.dir === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
      if (col.missing) {
        const ma = col.missing(a);
        const mb = col.missing(b);
        if (ma !== mb) return ma ? 1 : -1;
      }
      const va = col.value(a);
      const vb = col.value(b);
      const cmp =
        typeof va === 'number' && typeof vb === 'number'
          ? va - vb
          : String(va).localeCompare(String(vb));
      return cmp * sign;
    });
  }, [rows, columns, sort]);

  function clickHeader(col: Column<T>) {
    setSort((prev) =>
      prev.key === col.key
        ? { key: col.key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key: col.key, dir: col.numeric ? 'desc' : 'asc' }
    );
  }

  return (
    <div className="table-wrap">
      <table className="report-table">
        <caption>{caption}</caption>
        <thead>
          <tr>
            {columns.map((c) => {
              const active = sort.key === c.key;
              return (
                <th
                  key={c.key}
                  className={c.numeric ? 'num' : ''}
                  aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
                >
                  <button
                    type="button"
                    title={
                      active
                        ? `Sorted by ${c.label}, ${sort.dir === 'asc' ? 'ascending' : 'descending'}. Click to reverse`
                        : `Click to sort by ${c.label}`
                    }
                    onClick={() => clickHeader(c)}
                  >
                    {c.label}
                    <span className="sort-arrow" aria-hidden="true">
                      {active ? (sort.dir === 'asc' ? '▲' : '▼') : ''}
                    </span>
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => (
            <tr
              key={rowKey(row)}
              className={onRowClick ? 'clickable' : ''}
              title={onRowClick && rowHint ? rowHint(row) : undefined}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              tabIndex={onRowClick ? 0 : undefined}
              onKeyDown={
                onRowClick
                  ? (e) => {
                      if (e.key === 'Enter') onRowClick(row);
                    }
                  : undefined
              }
            >
              {columns.map((c) => {
                const v = c.value(row);
                const text = c.format ? c.format(row) : typeof v === 'number' ? v.toLocaleString() : v;
                return (
                  <td key={c.key} className={c.numeric ? 'num' : ''}>
                    {c.render ? c.render(row) : text}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
