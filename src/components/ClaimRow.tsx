/**
 * ClaimRow — dashed "Run this mic? Claim it" row in the event source box.
 *
 * Shows when the series has no host claim (or status is 'rejected').
 * On click, opens the ClaimSheet for a 2-step sign-up flow.
 *
 * Rules:
 *   - Icons are hand-rolled SVG, never emoji
 *   - 16px min on form controls (enforced in ClaimSheet)
 *   - Mobile Safari first
 */

interface Props {
  seriesName: string
  onClick: () => void
}

export function ClaimRow({ seriesName, onClick }: Props) {
  return (
    <div className="cl-row" aria-label={`Claim ${seriesName}`}>
      <span className="cl-row-text">
        Run this mic?{' '}
        Claim it to keep the day, time and sign-up current.
      </span>
      <button
        type="button"
        className="cl-claim-btn"
        onClick={onClick}
        aria-label={`Claim ${seriesName}`}
      >
        Claim it
      </button>
    </div>
  )
}
