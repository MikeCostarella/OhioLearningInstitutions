import { useState, type ReactNode } from 'react';

interface PanelProps {
  id: string;
  title: string;
  defaultCollapsed?: boolean;
  /** True when opened from the mobile menu; exposed as a `.mobile-open` class. */
  mobileOpen?: boolean;
  children: ReactNode;
}

export default function Panel({ id, title, defaultCollapsed = false, mobileOpen = false, children }: PanelProps) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const classes = ['panel'];
  if (collapsed) classes.push('collapsed');
  if (mobileOpen) classes.push('mobile-open');

  return (
    <div className={classes.join(' ')} id={id}>
      <div
        className="panel-header"
        title={collapsed ? 'Click to expand this panel' : 'Click to collapse this panel'}
        onClick={() => setCollapsed((c) => !c)}
      >
        <span>{title}</span>
        <span className="panel-toggle">&#9660;</span>
      </div>
      <div className="panel-body">{children}</div>
    </div>
  );
}
