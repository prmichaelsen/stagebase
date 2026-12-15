/**
 * OccurrenceReportViews — the three "Did it happen?" response pages.
 *
 * HappenedView  → user said "It did" (a=happened)
 * DidntView     → user said "It didn't" (a=didnt)
 * DidntGoView   → user said "I didn't go" (a=didntgo)
 *
 * Each accepts the data loaded from occurrence_reports + series. All form
 * submissions POST to /api/occurrence-report.
 */

import { useState } from 'react'
import type { OccurrenceReportData } from '~/utils/serverFns'

// ── Shared icons ─────────────────────────────────────────────────────────────

function IcoCheck() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="3"
      strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  )
}

function IcoX() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="3"
      strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  )
}

// ── HappenedView ─────────────────────────────────────────────────────────────

const VARIATIONS = [
  'Different start time',
  'There was a cover',
  'Sign-up worked differently',
  'Different night',
]

export function HappenedView({ data, tok }: { data: OccurrenceReportData; tok: string }) {
  const [selected, setSelected] = useState<string[]>([])
  const [notes, setNotes] = useState('')
  const [status, setStatus] = useState<'idle' | 'saving' | 'done' | 'error'>('idle')

  const toggle = (v: string) =>
    setSelected(s => s.includes(v) ? s.filter(x => x !== v) : [...s, v])

  const send = async () => {
    if (status !== 'idle') return
    setStatus('saving')
    try {
      await fetch('/api/occurrence-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tok,
          happened_variations: selected.length ? selected : undefined,
          happened_notes:      notes.trim() || undefined,
        }),
      })
      setStatus('done')
    } catch {
      setStatus('error')
    }
  }

  const nthWord = (n: number) => {
    if (n === 1) return '1st'
    if (n === 2) return '2nd'
    if (n === 3) return '3rd'
    return `${n}th`
  }

  if (status === 'done') {
    return (
      <div style={{ padding: '24px 16px' }}>
        <div className="rpt-icon rpt-icon--ok"><IcoCheck /></div>
        <div className="rpt-h1">Got it</div>
        <p className="rpt-sub">Thanks for the extra detail — it helps everyone.</p>
      </div>
    )
  }

  return (
    <div style={{ padding: '24px 16px' }}>
      <div className="rpt-icon rpt-icon--ok"><IcoCheck /></div>
      <div className="rpt-h1">Thanks</div>
      <p className="rpt-sub">
        You&apos;re the {nthWord(data.happened_count)} person to say{' '}
        <strong>{data.series_name}</strong> happened on {data.occurrence_date_label}.
      </p>

      <span className="rpt-lab">Anything different from the listing?</span>
      <div className="rpt-chips">
        {VARIATIONS.map(v => (
          <button
            key={v}
            type="button"
            onClick={() => toggle(v)}
            aria-pressed={selected.includes(v)}
            className={`rpt-chip${selected.includes(v) ? ' rpt-chip--on' : ''}`}
          >{v}</button>
        ))}
      </div>

      <label className="rpt-lab" htmlFor="rpt-hn">
        Tell us more
        <small className="rpt-opt">optional</small>
      </label>
      <textarea
        id="rpt-hn"
        value={notes}
        onChange={e => setNotes(e.target.value)}
        placeholder="e.g. sign-up moved to 8:30"
        className="rpt-ta"
      />

      {status === 'error' && (
        <p className="rpt-err">Something went wrong — tap Send to try again.</p>
      )}

      <button type="button" onClick={send} className="rpt-send" disabled={status === 'saving'}>
        {status === 'saving' ? 'Sending…' : 'Send'}
      </button>

      {data.next_event && (
        <div className="rpt-box">
          <div>
            <b style={{ display: 'block', font: '800 14px Archivo', textTransform: 'uppercase' }}>Going again?</b>
            <span style={{ fontSize: '14px', color: '#a9a9c4' }}>
              Next: {data.next_event}
            </span>
          </div>
          <a href={`/-/e/${data.series_id}`} className="rpt-ghost">Remind me</a>
        </div>
      )}
    </div>
  )
}

// ── DidntView ─────────────────────────────────────────────────────────────────

const DIDNT_REASONS: Array<{
  value: 'nobody_running' | 'venue_ended' | 'it_moved' | 'venue_closed'
  label: string
  sub: string
}> = [
  { value: 'nobody_running', label: 'Nobody running it',   sub: 'The venue was open, no open mic' },
  { value: 'venue_ended',    label: 'Venue said it ended', sub: "It doesn't run anymore" },
  { value: 'it_moved',       label: 'It moved',            sub: 'Different night, time or venue' },
  { value: 'venue_closed',   label: 'Venue was closed',    sub: '' },
]

export function DidntView({ data, tok }: { data: OccurrenceReportData; tok: string }) {
  const [reason, setReason] = useState<string | null>(null)
  const [notes, setNotes] = useState('')
  const [status, setStatus] = useState<'idle' | 'saving' | 'done' | 'error'>('idle')

  const send = async () => {
    if (status !== 'idle' || !reason) return
    setStatus('saving')
    try {
      await fetch('/api/occurrence-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tok,
          didnt_reason: reason,
          didnt_notes:  notes.trim() || undefined,
        }),
      })
      setStatus('done')
    } catch {
      setStatus('error')
    }
  }

  if (status === 'done') {
    return (
      <div style={{ padding: '24px 16px' }}>
        <div className="rpt-icon rpt-icon--err"><IcoX /></div>
        <div className="rpt-h1">Got it</div>
        <p className="rpt-sub">Thanks for letting us know — we&apos;ll update the listing.</p>
      </div>
    )
  }

  return (
    <div style={{ padding: '24px 16px' }}>
      <div className="rpt-h1 rpt-h1--err">Sorry about that</div>
      <p className="rpt-sub">
        What did you find at <strong>{data.series_name}</strong> on {data.occurrence_date_label}?
      </p>

      {DIDNT_REASONS.map(r => (
        <button
          key={r.value}
          type="button"
          onClick={() => setReason(r.value)}
          className={`rpt-reason${reason === r.value ? ' rpt-reason--on' : ''}`}
        >
          <b>{r.label}</b>
          {r.sub && <span>{r.sub}</span>}
        </button>
      ))}

      <label className="rpt-lab" htmlFor="rpt-dn">
        Tell us more
        <small className="rpt-opt">optional</small>
      </label>
      <input
        id="rpt-dn"
        type="text"
        value={notes}
        onChange={e => setNotes(e.target.value)}
        placeholder="e.g. bartender said it's Tuesdays now"
        className="rpt-input"
      />

      {status === 'error' && (
        <p className="rpt-err">Something went wrong — tap Send to try again.</p>
      )}

      <button
        type="button"
        onClick={send}
        className="rpt-send"
        disabled={status === 'saving' || !reason}
      >
        {status === 'saving' ? 'Sending…' : 'Send'}
      </button>
    </div>
  )
}

// ── DidntGoView ───────────────────────────────────────────────────────────────

export function DidntGoView() {
  return (
    <div style={{ padding: '24px 16px' }}>
      <div className="rpt-h1">Thanks for letting us know</div>
      <p className="rpt-sub">We only mark a mic as confirmed when multiple people report it happened.</p>
    </div>
  )
}
