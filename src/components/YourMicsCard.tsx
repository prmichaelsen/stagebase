/**
 * YourMicsCard — a single mic card on the host /host page.
 *
 * Approved claims: solid border, name, schedule, status chip
 * (On / Skipping {date} / Paused), next date, reminder count,
 * Edit / Schedule / Skip dates buttons.
 *
 * Pending claims: dashed border, name, schedule,
 * "Pending claim" badge, instructions, "Finish your claim" button.
 */

import { IcoBell } from './icons'

// ── Types ─────────────────────────────────────────────────────────────────────

export interface HostSeriesRow {
  claimId: string
  claimStatus: 'approved' | 'pending'
  claimCode: string | null
  seriesId: string
  name: string
  scheduleLine: string         // "Sundays · 6:30 PM · Pho Cao, Scottsdale"
  micStatus: 'on' | 'paused' | 'skipping'
  skipDateFmt: string | null   // "Dec 15" (formatted)
  nextDateFmt: string | null   // "Sun Dec 14" (formatted)
  reminderCount: number
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function StatusChip({ row }: { row: HostSeriesRow }) {
  if (row.claimStatus === 'pending') {
    return <span className="hm-status hm-status--pend">Pending claim</span>
  }
  if (row.micStatus === 'on') {
    return <span className="hm-status hm-status--on">On</span>
  }
  if (row.micStatus === 'skipping') {
    return <span className="hm-status">Skipping {row.skipDateFmt}</span>
  }
  return <span className="hm-status">Paused</span>
}

// ── Component ─────────────────────────────────────────────────────────────────

export function YourMicsCard({ row }: { row: HostSeriesRow }) {
  const isPending = row.claimStatus === 'pending'

  return (
    <div className={isPending ? 'hm-card hm-card--pend' : 'hm-card'}>

      <div className="hm-card-name">{row.name}</div>
      <div className="hm-card-sched">{row.scheduleLine}</div>

      {isPending ? (
        <>
          <div className="hm-card-status-row">
            <StatusChip row={row} />
          </div>
          {row.claimCode && (
            <p className="hm-card-pend-text">
              Post your code <strong>{row.claimCode}</strong> somewhere
              public, then add the link. Once we&apos;ve seen it, you can
              edit the listing.
            </p>
          )}
          <a
            className="pri-btn pri-btn--mt"
            href={`/host/${row.claimId}`}
            style={{ display: 'flex', alignItems: 'center',
              justifyContent: 'center', textDecoration: 'none' }}
          >
            Finish your claim
          </a>
        </>
      ) : (
        <>
          <div className="hm-card-status-row">
            <StatusChip row={row} />
            <span className="hm-card-next">
              {row.micStatus === 'paused'
                ? 'No dates showing'
                : row.nextDateFmt
                  ? `Next: ${row.nextDateFmt}`
                  : 'No upcoming dates'}
            </span>
          </div>

          <div className="hm-card-reminders">
            <IcoBell />
            <span>{row.reminderCount} reminder{row.reminderCount !== 1 ? 's' : ''}</span>
          </div>

          <div className="hm-card-actions">
            <a className="ghost-btn ghost-btn--full"
              href={`/host/${row.seriesId}/edit`}
              style={{ display: 'flex', alignItems: 'center',
                justifyContent: 'center', textDecoration: 'none' }}>
              Edit
            </a>
            <a className="ghost-btn ghost-btn--full"
              href={`/host/${row.seriesId}/schedule`}
              style={{ display: 'flex', alignItems: 'center',
                justifyContent: 'center', textDecoration: 'none' }}>
              Schedule
            </a>
            <a className="ghost-btn ghost-btn--full"
              href={`/host/${row.seriesId}/skip-dates`}
              style={{ display: 'flex', alignItems: 'center',
                justifyContent: 'center', textDecoration: 'none' }}>
              Skip dates
            </a>
          </div>
        </>
      )}
    </div>
  )
}
