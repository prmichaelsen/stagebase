/**
 * /host — "Your mics" landing page for signed-in hosts.
 *
 * Shows all mic series the host has claimed (approved + pending),
 * with filter chips (All / Claimed / Pending) and action buttons.
 * Also surfaces a "How we reach you" contact panel (desktop) /
 * bottom sheet (phone).
 *
 * Auth: requires a valid session cookie. If unauthenticated, redirects
 * to /host/signin. Auth is validated client-side (server functions in
 * this TanStack Start / Cloudflare Workers setup do not have request
 * access; API endpoints do).
 *
 * Query param: ?reach=1 opens the contact sheet on phone.
 */

import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState, useEffect, useCallback } from 'react'
import { YourMicsCard } from '~/components/YourMicsCard'
import { ReachForm, reachSummary } from '~/components/ReachForm'
import { IconButton, IcoClose } from '~/components/IconButton'
import { IcoBack } from '~/components/icons'
import type { HostSeriesRow } from '~/components/YourMicsCard'
import type { ReachData } from '~/components/ReachForm'
import { fmtTime } from '~/lib/dates'
import { rruleDaysPhrase } from '~/lib/rrule'

// ── Route ─────────────────────────────────────────────────────────────────────

export const Route = createFileRoute('/-/host/')({
  validateSearch: (s: Record<string, unknown>) => ({
    reach: s.reach === '1' || s.reach === 1 ? 1 as const : undefined,
    confirm: s.confirm === 'ok' ? 'ok' as const
           : s.confirm === 'invalid' ? 'invalid' as const
           : undefined,
  }),
  head: () => ({ meta: [{ title: 'Your mics · Stagebase' }] }),
  component: HostYourMicsPage,
})

// ── API types ─────────────────────────────────────────────────────────────────

interface HostMeResponse {
  id: string
  name: string
  email: string
  phone: string | null
  contact_pref: 'email' | 'text' | 'both'
  checkin_email: string | null
  checkin_email_pending: string | null
}

interface HostSeriesResponse {
  series: Array<{
    claim_id: string
    claim_status: 'approved' | 'pending'
    claim_code: string | null
    series_id: string
    name: string
    start_time: string | null
    rrule: string | null
    venue_name: string
    venue_city: string
    is_paused: number
    next_date: string | null
    next_skip_date: string | null
    reminder_count: number
  }>
}

// ── Formatting helpers ────────────────────────────────────────────────────────

const DAY_SHORT = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat']
const MONTH_SHORT = ['Jan','Feb','Mar','Apr','May','Jun',
  'Jul','Aug','Sep','Oct','Nov','Dec']

function scheduleLine(row: HostSeriesResponse['series'][0]): string {
  const parts = [
    rruleDaysPhrase(row.rrule),
    row.start_time ? fmtTime(row.start_time) : null,
    `${row.venue_name}, ${row.venue_city}`,
  ].filter(Boolean)
  return parts.join(' · ')
}

function fmtDateShort(d: string): string {
  const dt = new Date(d + 'T12:00:00')
  return `${MONTH_SHORT[dt.getMonth()]} ${dt.getDate()}`
}

function fmtDateMedium(d: string): string {
  const dt = new Date(d + 'T12:00:00')
  return `${DAY_SHORT[dt.getDay()]} ${MONTH_SHORT[dt.getMonth()]} ${dt.getDate()}`
}

function toRow(r: HostSeriesResponse['series'][0]): HostSeriesRow {
  const isPaused = Boolean(r.is_paused)
  let micStatus: HostSeriesRow['micStatus'] = 'on'
  let skipDateFmt: string | null = null
  if (isPaused) {
    micStatus = 'paused'
  } else if (r.next_skip_date) {
    micStatus = 'skipping'
    skipDateFmt = fmtDateShort(r.next_skip_date)
  }
  const nextDateFmt = r.next_date ? fmtDateMedium(r.next_date) : null

  return {
    claimId:      r.claim_id,
    claimStatus:  r.claim_status,
    claimCode:    r.claim_code,
    seriesId:     r.series_id,
    name:         r.name,
    scheduleLine: scheduleLine(r),
    micStatus,
    skipDateFmt,
    nextDateFmt,
    reminderCount: r.reminder_count,
  }
}

// ── Page component ────────────────────────────────────────────────────────────

type Filter = 'all' | 'claimed' | 'pending'

function HostYourMicsPage() {
  const navigate = useNavigate()
  const { reach, confirm } = Route.useSearch()

  const [loading,     setLoading]     = useState(true)
  const [failed,      setFailed]      = useState(false)
  const [hostData,    setHostData]    = useState<HostMeResponse | null>(null)
  const [rows,        setRows]        = useState<HostSeriesRow[]>([])
  const [filter,      setFilter]      = useState<Filter>('all')
  const [sheetOpen,   setSheetOpen]   = useState(reach === 1)

  // Load host data + series from API
  const loadData = useCallback(async () => {
    setLoading(true)
    setFailed(false)
    try {
      const init: RequestInit = { credentials: 'same-origin', signal: AbortSignal.timeout(15_000) }
      const [meRes, seriesRes] = await Promise.all([
        fetch('/api/host/me', init),
        fetch('/api/host/series', init),
      ])
      if (meRes.status === 401) {
        navigate({ to: '/-/host/signin' })
        return
      }
      if (!meRes.ok || !seriesRes.ok) throw new Error('host data request failed')
      const me: HostMeResponse = await meRes.json()
      const sv: HostSeriesResponse = await seriesRes.json()
      setHostData(me)
      setRows(sv.series.map(toRow))
    } catch {
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }, [navigate])

  useEffect(() => { loadData() }, [loadData])

  // Open sheet when ?reach=1
  useEffect(() => { if (reach === 1) setSheetOpen(true) }, [reach])

  if (loading) {
    return (
      <div className="wrap" style={{ paddingTop: 60, textAlign: 'center' }}>
        <p style={{ color: 'var(--muted)' }}>Loading…</p>
      </div>
    )
  }

  if (failed) {
    return (
      <div className="wrap" style={{ paddingTop: 60, textAlign: 'center' }}>
        <p role="alert">Your mics did not load.</p>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 16 }}>
          <button type="button" className="det-btn det-btn-pri" onClick={loadData}>Try again</button>
          <a className="det-btn" href="/">All events</a>
        </div>
      </div>
    )
  }

  if (!hostData) return null

  const reachData: ReachData = {
    signInEmail:         hostData.email,
    checkinEmail:        hostData.checkin_email,
    checkinEmailPending: hostData.checkin_email_pending,
    phone:               hostData.phone,
    contactPref:         hostData.contact_pref,
  }

  const claimedRows = rows.filter(r => r.claimStatus === 'approved')
  const pendingRows = rows.filter(r => r.claimStatus === 'pending')

  const displayRows =
    filter === 'claimed' ? claimedRows
    : filter === 'pending' ? pendingRows
    : rows

  const hostDisplayName = hostData.name
    ? hostData.name.split(' ')[0] + ' ' +
      (hostData.name.split(' ')[1]?.[0] ?? '') + '.'
    : hostData.email

  return (
    <>
      {/* Top bar */}
      <div className="hm-top">
        <a className="ico-btn ico-btn--sm" href="/" aria-label="All events">
          <IcoBack />
        </a>
        <span className="hm-top-label">Signed in as {hostDisplayName}</span>
      </div>

      <div className="wrap">
        {/* Check-in email confirmation banner */}
        {confirm === 'ok' && (
          <p className="hm-confirm-banner hm-confirm-banner--ok">
            Check-in email confirmed.
          </p>
        )}
        {confirm === 'invalid' && (
          <p className="hm-confirm-banner hm-confirm-banner--err">
            That confirmation link is invalid or has expired.
          </p>
        )}

        {/* Heading row */}
        <div className="hm-heading-row">
          <h1 className="hm-heading" data-t="Your mics">Your mics</h1>
          <a className="hm-list-btn" href="/-/list">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" strokeWidth="3" strokeLinecap="round">
              <path d="M5 12h14"/><path d="M12 5v14"/>
            </svg>
            List a mic
          </a>
        </div>

        {/* Reach summary box (phone only; hidden on desktop via CSS) */}
        <button
          type="button"
          className="hm-reach-box"
          onClick={() => setSheetOpen(true)}
          aria-label="Edit how we reach you"
        >
          {/* Mail icon */}
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24"
            fill="none" stroke="currentColor" strokeWidth="2.5"
            strokeLinecap="round" strokeLinejoin="round">
            <rect width="20" height="16" x="2" y="4" rx="2"/>
            <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>
          </svg>
          <div className="hm-reach-box-info">
            <b className="hm-reach-box-title">
              How we reach you
            </b>
            <span className="hm-reach-box-sub">
              {reachSummary(reachData)}
            </span>
          </div>
          <span className="hm-reach-box-edit">Edit</span>
        </button>

        {/* Desktop layout: cards column + reach panel */}
        <div className="hm-layout">
          <div className="hm-col-main">
            {/* Filter chips */}
            <div className="hm-filter">
              {(['all', 'claimed', 'pending'] as Filter[]).map(f => {
                const count =
                  f === 'all'     ? rows.length
                  : f === 'claimed' ? claimedRows.length
                  : pendingRows.length
                return (
                  <button
                    key={f}
                    type="button"
                    className="hm-chip"
                    aria-pressed={filter === f ? 'true' : 'false'}
                    onClick={() => setFilter(f)}
                  >
                    {f.charAt(0).toUpperCase() + f.slice(1)} {count}
                  </button>
                )
              })}
            </div>

            {/* Cards */}
            <div className="hm-card-grid">
              {displayRows.length === 0 ? (
                <p style={{ marginTop: 20, color: 'var(--muted)' }}>
                  {filter === 'all'
                    ? 'No mics yet. '
                    : `No ${filter} mics.`}
                  {filter === 'all' && (
                    <a href="/-/list" style={{ color: 'var(--ink1)' }}>
                      List one now.
                    </a>
                  )}
                </p>
              ) : (
                displayRows.map(row => (
                  <YourMicsCard key={row.claimId} row={row} />
                ))
              )}
            </div>
          </div>

          {/* Desktop reach panel (always visible on wide screens) */}
          <div className="hm-col-reach">
            <h2 className="hm-heading" data-t="How we reach you"
              style={{ marginTop: 0, fontSize: 22 }}>
              How we reach you
            </h2>
            <ReachForm data={reachData} onSave={loadData} />
          </div>
        </div>
      </div>

      {/* Phone bottom sheet */}
      {sheetOpen && (
        <>
          <div
            className="hm-sheet-scrim"
            onClick={() => setSheetOpen(false)}
            aria-hidden="true"
          />
          <div className="hm-sheet" role="dialog" aria-label="How we reach you">
            <div className="hm-sheet-head">
              <h2 className="hm-heading" data-t="How we reach you"
                style={{ marginTop: 4, fontSize: 22 }}>
                How we reach you
              </h2>
              <IconButton
                size="sm"
                aria-label="Close"
                onClick={() => setSheetOpen(false)}
              >
                <IcoClose />
              </IconButton>
            </div>
            <ReachForm
              data={reachData}
              onSave={() => { loadData(); setSheetOpen(false) }}
            />
          </div>
        </>
      )}
    </>
  )
}
