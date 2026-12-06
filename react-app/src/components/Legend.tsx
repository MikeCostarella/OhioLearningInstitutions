import Panel from './Panel';
import { ALL_TYPES } from '../types';
import { makeIconSVG, CONTROL_COLOR, NEIGHBOR_COLOR } from '../utils/icons';

interface LegendProps {
  defaultCollapsed?: boolean;
  /** Add the gray out-of-state marker when that layer is on. */
  showNeighbors?: boolean;
}

export default function Legend({ defaultCollapsed, showNeighbors }: LegendProps) {
  return (
    <Panel id="legend" title="&#128506; LEGEND" defaultCollapsed={defaultCollapsed}>
      <div className="legend-section">
        <div className="legend-section-title">Institution Type</div>
        {ALL_TYPES.map((t) => (
          <div className="legend-item" key={t}>
            <div
              className="legend-icon"
              dangerouslySetInnerHTML={{ __html: makeIconSVG(t, '#002868') }}
            />
            <span>{t}</span>
          </div>
        ))}
      </div>
      <div className="legend-section">
        <div className="legend-section-title">Control</div>
        <div className="legend-item">
          <div className="color-swatch" style={{ background: CONTROL_COLOR.Public }} />
          <span>Public</span>
        </div>
        <div className="legend-item">
          <div className="color-swatch" style={{ background: CONTROL_COLOR.Private }} />
          <span>Private</span>
        </div>
      </div>
      {showNeighbors && (
        <div className="legend-section">
          <div className="legend-section-title">Out of state</div>
          <div className="legend-item">
            <div
              className="legend-icon"
              dangerouslySetInnerHTML={{ __html: makeIconSVG('University', NEIGHBOR_COLOR) }}
            />
            <span>Gray: within 25 miles of Ohio</span>
          </div>
        </div>
      )}
      <div className="legend-section" style={{ marginBottom: 0 }}>
        <div className="legend-section-title">Click any marker for details</div>
      </div>
    </Panel>
  );
}
