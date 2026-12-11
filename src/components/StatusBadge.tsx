/**
 * StatusIcon and StatusBadge — shared status display for event cards
 * and the detail page source box.
 */

import { STATUS_LABEL } from '../lib/labels'

/** Small filled/half/dashed circle indicating event status. */
export const StatusIcon = ({ st }: { st: string }) => {
  if (st === 'confirmed')
    return <svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6.5" fill="currentColor"/></svg>
  if (st === 'likely')
    return (
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="8" cy="8" r="6"/>
        <path d="M8 2a6 6 0 0 0 0 12Z" fill="currentColor"/>
      </svg>
    )
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="2.6 2.2">
      <circle cx="8" cy="8" r="6"/>
    </svg>
  )
}

/** Icon + label span used inside a `.status` container. */
export const StatusBadge = ({ status }: { status: string }) => (
  <span className="status">
    <StatusIcon st={status} />
    {STATUS_LABEL[status] ?? status}
  </span>
)
