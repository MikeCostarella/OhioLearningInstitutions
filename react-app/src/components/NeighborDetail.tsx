import { useEffect } from 'react';
import type { Neighbor } from '../types';
import { CONTROL_COLOR, NEIGHBOR_COLOR } from '../utils/icons';

interface NeighborDetailProps {
  neighbor: Neighbor | null;
  onClose: () => void;
  onGoToMap: (n: Neighbor) => void;
}

/** Details for an out-of-state school near Ohio (the gray markers). */
export default function NeighborDetail({ neighbor, onClose, onGoToMap }: NeighborDetailProps) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!neighbor) return null;
  const n = neighbor;
  const addr = `${n.address}, ${n.city}, ${n.state} ${n.zip}`;
  const gmapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(addr)}`;

  return (
    <div id="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div id="modal">
        <div id="modal-header">
          <div id="modal-title">{n.name}</div>
          <span id="modal-type-badge" style={{ background: NEIGHBOR_COLOR }}>
            {n.type} &middot; {n.stateName}
          </span>
          <button id="modal-close" onClick={onClose} aria-label="Close" title="Close this dialog (Esc)">
            &times;
          </button>
        </div>
        <div id="modal-body">
          <p className="neighbor-note">
            An out-of-state school within 25 miles of Ohio. It is shown for context and is not counted
            in the Ohio totals.
          </p>
          <div className="modal-row">
            <div className="modal-field">
              <div className="modal-field-label">Address</div>
              <div className="modal-field-value">{n.address}</div>
            </div>
            <div className="modal-field">
              <div className="modal-field-label">City</div>
              <div className="modal-field-value">
                {n.city}, {n.state} {n.zip}
              </div>
            </div>
          </div>
          <div className="modal-row">
            <div className="modal-field">
              <div className="modal-field-label">Control</div>
              <div className="modal-field-value" style={{ color: CONTROL_COLOR[n.control], fontWeight: 700 }}>
                {n.control}
              </div>
            </div>
            <div className="modal-field">
              <div className="modal-field-label">Sector</div>
              <div className="modal-field-value">{n.sector}</div>
            </div>
          </div>
          <div className="modal-row">
            <div className="modal-field">
              <div className="modal-field-label">Distance to Ohio</div>
              <div className="modal-field-value">
                {n.milesToOhio < 1 ? 'Under 1 mile' : `${n.milesToOhio} miles`} (straight line)
              </div>
            </div>
            <div className="modal-field">
              <div className="modal-field-label">Nearest Ohio county</div>
              <div className="modal-field-value">{n.nearestOhioCounty}</div>
            </div>
          </div>

          <hr className="modal-divider" />
          <div className="modal-actions">
            {n.website && (
              <a
                href={n.website}
                target="_blank"
                rel="noopener"
                className="modal-link-btn btn-primary"
                title="Open this institution’s own website (new tab)"
              >
                &#127891; Institution Website
              </a>
            )}
            <a
              href={gmapsUrl}
              target="_blank"
              rel="noopener"
              className="modal-link-btn btn-gmaps"
              title="Open driving directions in Google Maps (new tab)"
            >
              &#128205; Get Directions
            </a>
            <button
              className="modal-link-btn btn-goto"
              title="Close this dialog and fly the map to this school"
              onClick={() => onGoToMap(n)}
            >
              &#127919; Go To on Map
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
