import { useState } from 'react';
import type { Institution } from '../types';
import { admitRate, money, outcomesOf, NET_PRICE_BANDS, OUTCOME_YEARS } from '../data/outcomes';

/**
 * What a year costs, how hard it is to get in, and how many finish: the three
 * questions a prospective student asks after "where is it?". Federal figures;
 * anything IPEDS has no figure for is simply left out.
 */
export default function OutcomesSection({ inst }: { inst: Institution }) {
  const [showBands, setShowBands] = useState(false);
  const o = outcomesOf(inst);
  if (!o) return null;
  const rate = admitRate(o);
  const hasCost = o.tuitIn !== undefined || o.netPrice !== undefined;
  const hasAdmit = rate !== null || o.openAdmission;
  const hasGrad = o.gradRate !== undefined;
  if (!hasCost && !hasAdmit && !hasGrad) return null;
  const sameEverywhere = o.tuitOut === undefined || o.tuitOut === o.tuitIn;
  const publicSchool = inst.control === 'Public';

  return (
    <div className="outcomes">
      {o.tuitIn !== undefined && (
        <div className="outcomes-block">
          <div className="modal-field-label" title="Published price for a full-time, first-time undergraduate for one academic year, before any aid">
            Tuition and fees, {OUTCOME_YEARS.cost}
          </div>
          <div className="outcomes-line">
            {sameEverywhere ? (
              <strong>{money(o.tuitIn)}</strong>
            ) : (
              <>
                {o.tuitDistrict !== undefined && (
                  <>
                    <strong>{money(o.tuitDistrict)}</strong> in district &middot;{' '}
                  </>
                )}
                <strong>{money(o.tuitIn)}</strong> {o.tuitDistrict !== undefined ? 'rest of Ohio' : 'Ohio residents'} &middot;{' '}
                <strong>{money(o.tuitOut as number)}</strong> out of state
              </>
            )}
          </div>
          {(o.housing !== undefined || o.books !== undefined) && (
            <div className="outcomes-sub">
              {[
                o.housing !== undefined ? `Housing and food on campus ${money(o.housing)}` : '',
                o.books !== undefined ? `Books and supplies ${money(o.books)}` : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </div>
          )}
        </div>
      )}

      {o.netPrice !== undefined && (
        <div className="outcomes-block">
          <div
            className="modal-field-label"
            title="Tuition, fees, books, housing and food for a year, minus grants and scholarships. Averaged over first-time full-time students who were awarded grant aid"
          >
            Average net price{OUTCOME_YEARS.netPrice ? `, ${OUTCOME_YEARS.netPrice}` : ''}
          </div>
          <div className="outcomes-line">
            <strong>{money(o.netPrice)}</strong> a year after grants, living costs included
            {publicSchool ? ' (Ohio residents)' : ''}
          </div>
          {o.netByIncome && (
            <>
              <button
                type="button"
                className="report-inline-btn"
                title={showBands ? 'Hide the net price by family income' : 'Show the average net price for five family income ranges'}
                aria-expanded={showBands}
                onClick={() => setShowBands((s) => !s)}
              >
                {showBands ? 'Hide family income' : 'By family income'}
              </button>
              {showBands && (
                <table className="programs-table outcomes-bands">
                  <thead>
                    <tr>
                      <th>Family income</th>
                      <th className="num">Average net price</th>
                    </tr>
                  </thead>
                  <tbody>
                    {NET_PRICE_BANDS.map((band, i) => (
                      <tr key={band}>
                        <td>{band}</td>
                        <td className="num">
                          {o.netByIncome?.[i] !== null && o.netByIncome?.[i] !== undefined
                            ? money(o.netByIncome[i] as number)
                            : 'No figure'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </>
          )}
        </div>
      )}

      {hasAdmit && (
        <div className="outcomes-block">
          <div className="modal-field-label" title="First-time undergraduate applicants and how many were offered a place">
            Getting in{OUTCOME_YEARS.admissions ? `, ${OUTCOME_YEARS.admissions}` : ''}
          </div>
          {rate !== null ? (
            <>
              <div className="outcomes-line">
                <strong>{Math.round(rate)}%</strong> of applicants admitted ({(o.admitted as number).toLocaleString()} of{' '}
                {(o.applicants as number).toLocaleString()})
              </div>
              {(o.act25 !== undefined || o.satMath25 !== undefined) && (
                <div className="outcomes-sub" title="The middle half of enrolled students who sent scores fell in this range">
                  {[
                    o.act25 !== undefined && o.act75 !== undefined ? `ACT ${o.act25} to ${o.act75}` : '',
                    o.satRead25 !== undefined && o.satRead75 !== undefined
                      ? `SAT reading and writing ${o.satRead25} to ${o.satRead75}`
                      : '',
                    o.satMath25 !== undefined && o.satMath75 !== undefined ? `SAT math ${o.satMath25} to ${o.satMath75}` : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}{' '}
                  (middle half of students)
                </div>
              )}
            </>
          ) : (
            <div className="outcomes-line">
              <strong>Open admission</strong>: no selective admissions process for first-time students
            </div>
          )}
        </div>
      )}

      {hasGrad && (
        <div className="outcomes-block">
          <div
            className="modal-field-label"
            title="Of full-time students starting college for the first time here, the share who finished within one and a half times the normal length of their program"
          >
            Finishing
          </div>
          <div className="outcomes-line">
            <strong>{o.gradRate}%</strong> graduated{' '}
            {o.grad6 !== undefined ? 'within 6 years' : 'within one and a half times the normal program length'}
            {o.grad4 !== undefined ? ` (${o.grad4}% within 4)` : ''}
          </div>
          {o.transferOut !== undefined && o.transferOut > 0 && (
            <div className="outcomes-sub">{o.transferOut}% transferred to another school instead</div>
          )}
        </div>
      )}

      <div className="trend-note">
        Federal figures for full-time students starting college for the first time. Your own price depends on
        your aid offer.
      </div>
    </div>
  );
}
