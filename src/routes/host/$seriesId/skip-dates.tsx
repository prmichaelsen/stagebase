/**
 * /host/$seriesId/skip-dates
 *
 * Shows upcoming occurrences with toggle switches.
 * Toggling off opens the SkipDateSheet to confirm.
 * Toggling on (un-skipping) is immediate.
 *
 * Mock: screens 5d, 5e (cadence.png).
 */

import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { getHostScheduleFn, skipDateFn, unskipDateFn } from '../../../lib/host-schedule'
import { SkipDateSheet } from '../../../components/SkipDateSheet'
import { IcoBack } from '../../../components/icons'
import type { Occurrence } from '../../../lib/schedule'

// ── Route ─────────────────────────────────────────────────────────────────────

export const Route = createFileRoute('/host/$seriesId/skip-dates')({
  loader: async ({ params }) => {
    const data = await getHostScheduleFn({ data: { seriesId: params.seriesId } })
    return { data }
  },
  component: SkipDatesPage,
})

// ── Date formatting ───────────────────────────────────────────────────────────

function fmtDateLong(d: string): string {
  const dt = new Date(d + 'T00:00:00')
  return dt.toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric',
  })
}

function fmtMonth(d: string): string {
  const dt = new Date(d + 'T00:00:00')
  return dt.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
}

// ── Component ─────────────────────────────────────────────────────────────────

function SkipDatesPage() {
  const { data } = Route.useLoaderData()
  const { seriesId } = Route.useParams()
  const navigate = useNavigate()

  const [occurrences, setOccurrences] = useState<Occurrence[]>(
    data?.upcoming ?? [],
  )
  const [skipTarget, setSkipTarget] = useState<string | null>(null)
  const [saving, setSaving]         = useState(false)
  const [err, setErr]               = useState<string | null>(null)
  const [showAll, setShowAll]       = useState(false)

  const displayed = showAll ? occurrences : occurrences.slice(0, 10)

  if (!data) {
    return <div className="wrap page-col"><p>Mic not found.</p></div>
  }

  // Group by month
  const months: { label: string; items: Occurrence[] }[] = []
  for (const occ of displayed) {
    const label = fmtMonth(occ.date)
    const last = months[months.length - 1]
    if (last && last.label === label) {
      last.items.push(occ)
    } else {
      months.push({ label, items: [occ] })
    }
  }

  async function handleUnskip(date: string) {
    setSaving(true)
    setErr(null)
    try {
      await unskipDateFn({ data: { seriesId, hostId: 'stub', date } })
      setOccurrences(prev =>
        prev.map(o => o.date === date ? { ...o, status: 'on', note: undefined } : o),
      )
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Error.')
    } finally {
      setSaving(false)
    }
  }

  async function handleSkipConfirm(note: string) {
    if (!skipTarget) return
    setSaving(true)
    setErr(null)
    try {
      await skipDateFn({ data: { seriesId, hostId: 'stub', date: skipTarget, note } })
      setOccurrences(prev =>
        prev.map(o =>
          o.date === skipTarget
            ? { ...o, status: 'skipped', note }
            : o,
        ),
      )
      setSkipTarget(null)
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Error.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      {/* Top nav */}
      <div className="hc-top">
        <button
          className="ib"
          aria-label="Back"
          onClick={() => navigate({ to: '/host/$seriesId/schedule', params: { seriesId } })}
        >
          <IcoBack />
        </button>
        <span>Skip dates</span>
      </div>

      <div className="wrap page-col">
        <p className="hc-skip-hint">
          Take a night off any time, as far ahead as you like.
        </p>

        {err && <p className="hc-err" role="alert">{err}</p>}

        {occurrences.length === 0 && (
          <p className="hc-muted">No upcoming dates.</p>
        )}

        {months.map(month => (
          <div key={month.label} className="hc-skip-month">
            <h2 className="hc-skip-month-label">{month.label}</h2>
            <div className="hc-dates">
              {month.items.map(occ => {
                const skipped = occ.status === 'skipped'
                return (
                  <div
                    key={occ.date}
                    className={`hc-dates-row${skipped ? ' hc-dates-row--off' : ''}`}
                  >
                    <div className="hc-dates-info">
                      <span className={skipped ? 'hc-dates-off' : ''}>
                        {fmtDateLong(occ.date)}
                      </span>
                      {skipped && occ.note && (
                        <small>Skipped · {occ.note}</small>
                      )}
                      {skipped && !occ.note && (
                        <small>Skipped</small>
                      )}
                    </div>
                    <button
                      type="button"
                      className={`hc-tog${skipped ? ' hc-tog--off' : ''}`}
                      aria-label={skipped ? `Restore ${occ.date}` : `Skip ${occ.date}`}
                      disabled={saving}
                      onClick={() => {
                        if (skipped) {
                          void handleUnskip(occ.date)
                        } else {
                          setSkipTarget(occ.date)
                        }
                      }}
                    />
                  </div>
                )
              })}
            </div>
          </div>
        ))}

        {!showAll && occurrences.length > 10 && (
          <button
            type="button"
            className="hc-show-more"
            onClick={() => setShowAll(true)}
          >
            Show more dates
          </button>
        )}
      </div>

      {/* Skip confirmation sheet */}
      {skipTarget && (
        <SkipDateSheet
          date={skipTarget}
          reminderCount={data.reminderCount}
          onSkip={handleSkipConfirm}
          onClose={() => setSkipTarget(null)}
          saving={saving}
        />
      )}
    </>
  )
}
