/**
 * Host check-in page — /-/host/checkin/$token
 *
 * Signed one-time link; no auth required. Hosts confirm whether their
 * mic is happening, skipping, paused, or discontinued for a specific
 * occurrence date.
 *
 * Visual spec: agent/design/mocks/stagebase-host/10-checkin-page-*.png
 *              agent/design/mocks/stagebase-host/11-checkin-paused-*.png
 *              agent/design/mocks/stagebase-host/12-checkin-sent-*.png
 */

import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { getCheckinTokenFn } from '~/utils/serverFns'

// ── Route ─────────────────────────────────────────────────────────────────────

export const Route = createFileRoute('/-/host/checkin/$token')({
  loader: async ({ params }) =>
    getCheckinTokenFn({ data: { token: params.token } }),

  head: () => ({
    meta: [{ title: 'Host check-in · Stagebase' }],
  }),

  component: CheckinPage,
})

// ── Helpers ───────────────────────────────────────────────────────────────────

type Choice = 'happening' | 'skipping' | 'paused' | 'discontinued'
type PauseKind = 'date' | 'indefinitely'

/** "Sun Dec 20" from "2026-12-20" */
function friendlyDate(yyyyMmDd: string): string {
  const days   = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat']
  const months = ['Jan','Feb','Mar','Apr','May','Jun',
                  'Jul','Aug','Sep','Oct','Nov','Dec']
  const [y, mo, d] = yyyyMmDd.split('-').map(Number)
  const dt = new Date(Date.UTC(y, mo - 1, d, 12))
  return `${days[dt.getUTCDay()]} ${months[dt.getUTCMonth()]} ${dt.getUTCDate()}`
}

/** "6:30 PM" from "18:30" */
function fmt12h(hhmm: string | null): string | null {
  if (!hhmm) return null
  const [h, m] = hhmm.split(':').map(Number)
  const period = h < 12 ? 'AM' : 'PM'
  const h12 = h % 12 || 12
  return `${h12}:${String(m).padStart(2, '0')} ${period}`
}

/** Human-readable status sentence for the SENT screen */
function statusSentence(
  seriesName: string,
  occurrenceDate: string,
  choice: Choice,
): string {
  const dateLabel = friendlyDate(occurrenceDate)
  switch (choice) {
    case 'happening':
      return `The listing now says ${seriesName} is on for ${dateLabel}.`
    case 'skipping':
      return `The listing now says ${seriesName} is skipping ${dateLabel}.`
    case 'paused':
      return `The listing now says ${seriesName} is paused.`
    case 'discontinued':
      return `The listing now says ${seriesName} has ended.`
  }
}

// ── Icons (Lucide-style) ──────────────────────────────────────────────────────

function IcoCheck() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 6L9 17l-5-5" />
    </svg>
  )
}

// ── Sent screen ───────────────────────────────────────────────────────────────

interface SentScreenProps {
  seriesId:        string
  seriesName:      string
  occurrenceDate:  string
  choice:          Choice
  subscriberCount: number
}

function SentScreen({ seriesId, seriesName, occurrenceDate, choice, subscriberCount }: SentScreenProps) {
  const statusMsg = statusSentence(seriesName, occurrenceDate, choice)
  const subsNote  = subscriberCount > 0
    ? ` The ${subscriberCount} ${subscriberCount === 1 ? 'person' : 'people'} with reminders for it get your note today.`
    : ''

  return (
    <div className="ci-sent">
      <div className="ci-sent-ico" aria-hidden="true">
        <IcoCheck />
      </div>
      <h1 className="ci-sent-heading">Sent</h1>
      <p className="ci-sent-body">{statusMsg}{subsNote}</p>
      <a className="ci-btn ci-btn-pri" href={`/-/e/${seriesId}`}>View listing</a>
      <a className="ci-btn" href="/-/host">Edit the listing</a>
    </div>
  )
}

// ── Main page component ───────────────────────────────────────────────────────

function CheckinPage() {
  const result = Route.useLoaderData()

  const [choice,     setChoice]     = useState<Choice | null>(null)
  const [pauseKind,  setPauseKind]  = useState<PauseKind>('date')
  const [pauseDate,  setPauseDate]  = useState('')
  const [note,       setNote]       = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitted,  setSubmitted]  = useState<{
    seriesId: string; seriesName: string
    occurrenceDate: string; choice: Choice; subscriberCount: number
  } | null>(null)
  const [error, setError] = useState<string | null>(null)

  // ── Error / expired / used states ───────────────────────────────────────────

  if (result.status === 'not_found') {
    return (
      <div className="ci-wrap">
        <CiHeader />
        <div className="ci-error">
          <p>This check-in link is not valid.</p>
          <a href="/-/host" className="ci-btn ci-btn-pri">Go to your listing</a>
        </div>
      </div>
    )
  }

  if (result.status === 'expired') {
    return (
      <div className="ci-wrap">
        <CiHeader />
        <div className="ci-error">
          <p>This check-in link has expired.</p>
          <a href="/-/host" className="ci-btn ci-btn-pri">Go to your listing</a>
        </div>
      </div>
    )
  }

  if (result.status === 'used' && !submitted) {
    return (
      <div className="ci-wrap">
        <CiHeader />
        <div className="ci-error">
          <p>This check-in has already been submitted.</p>
          <a href={`/-/e/${result.data?.series_id}`} className="ci-btn ci-btn-pri">View listing</a>
        </div>
      </div>
    )
  }

  // ── Sent ─────────────────────────────────────────────────────────────────────

  if (submitted) {
    return (
      <div className="ci-wrap">
        <CiHeader />
        <SentScreen {...submitted} />
      </div>
    )
  }

  // ── Form ──────────────────────────────────────────────────────────────────────

  const data            = result.data!
  const occurrenceDate  = data.occurrence_date
  const dateLabel       = friendlyDate(occurrenceDate)
  const timeLabel       = fmt12h(data.start_time)
  const happeningLine   = timeLabel ? `${dateLabel}, ${timeLabel} as usual` : dateLabel

  const handleSubmit = async () => {
    if (!choice) return
    setSubmitting(true)
    setError(null)
    try {
      const res = await fetch('/api/host/checkin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: data.id,
          choice,
          pauseKind: choice === 'paused' ? pauseKind : undefined,
          pauseDate: (choice === 'paused' && pauseKind === 'date') ? pauseDate : undefined,
          note: note.trim() || undefined,
        }),
      })
      const payload = await res.json() as {
        ok?: boolean; error?: string
        seriesId?: string; seriesName?: string
        occurrenceDate?: string; choice?: Choice
        subscriberCount?: number
      }
      if (!res.ok || !payload.ok) {
        setError(payload.error ?? 'Something went wrong. Try again.')
        return
      }
      setSubmitted({
        seriesId:        payload.seriesId!,
        seriesName:      payload.seriesName!,
        occurrenceDate:  payload.occurrenceDate!,
        choice:          payload.choice!,
        subscriberCount: payload.subscriberCount ?? 0,
      })
    } catch {
      setError('Network error. Try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="ci-wrap">
      <CiHeader />

      <h1 className="ci-title mis" data-t={data.series_name}>{data.series_name}</h1>
      <p className="ci-question">
        Is it on for the next one, {dateLabel}?
      </p>

      <div className="ci-choices" role="radiogroup" aria-label="Check-in status">

        {/* IT'S HAPPENING */}
        <button
          type="button"
          role="radio"
          aria-checked={choice === 'happening'}
          className={`ci-choice${choice === 'happening' ? ' ci-choice--on' : ''}`}
          onClick={() => setChoice('happening')}
        >
          <span className="ci-choice-label">It's happening</span>
          <span className="ci-choice-sub">{happeningLine}</span>
        </button>

        {/* SKIPPING THIS ONE */}
        <button
          type="button"
          role="radio"
          aria-checked={choice === 'skipping'}
          className={`ci-choice${choice === 'skipping' ? ' ci-choice--on' : ''}`}
          onClick={() => setChoice('skipping')}
        >
          <span className="ci-choice-label">Skipping this one</span>
          <span className="ci-choice-sub">Back for the one after</span>
        </button>

        {/* IT'S PAUSED */}
        <button
          type="button"
          role="radio"
          aria-checked={choice === 'paused'}
          className={`ci-choice${choice === 'paused' ? ' ci-choice--on' : ''}`}
          onClick={() => setChoice('paused')}
        >
          <span className="ci-choice-label">It's paused</span>
          <span className="ci-choice-sub">Off until a date, or until further notice</span>
          {choice === 'paused' && (
            <div className="ci-pause-extra" onClick={e => e.stopPropagation()}>
              <div className="ci-pause-tabs" role="group" aria-label="Pause duration">
                <button
                  type="button"
                  className={`ci-pause-tab${pauseKind === 'date' ? ' ci-pause-tab--on' : ''}`}
                  onClick={() => setPauseKind('date')}
                >Until a date</button>
                <button
                  type="button"
                  className={`ci-pause-tab${pauseKind === 'indefinitely' ? ' ci-pause-tab--on' : ''}`}
                  onClick={() => setPauseKind('indefinitely')}
                >Indefinitely</button>
              </div>
              {pauseKind === 'date' && (
                <input
                  type="date"
                  className="ci-pause-date"
                  value={pauseDate}
                  onChange={e => setPauseDate(e.target.value)}
                  aria-label="Pause until date"
                />
              )}
            </div>
          )}
        </button>

        {/* DISCONTINUED */}
        <button
          type="button"
          role="radio"
          aria-checked={choice === 'discontinued'}
          className={`ci-choice${choice === 'discontinued' ? ' ci-choice--on' : ''}`}
          onClick={() => setChoice('discontinued')}
        >
          <span className="ci-choice-label">Discontinued</span>
          <span className="ci-choice-sub">The mic has ended</span>
        </button>

      </div>

      {/* NOTE TO ATTENDEES */}
      <div className="ci-note-section">
        <label htmlFor="ci-note" className="ci-note-label">
          Note to attendees
          <span className="ci-note-hint">optional, shown on the listing and in reminders</span>
        </label>
        <textarea
          id="ci-note"
          className="ci-note"
          rows={3}
          value={note}
          onChange={e => setNote(e.target.value)}
          placeholder="e.g. Holiday week. See you Dec 27."
        />
      </div>

      {error && <p className="ci-error-msg">{error}</p>}

      <button
        type="button"
        className="ci-btn ci-btn-pri"
        disabled={!choice || submitting}
        onClick={handleSubmit}
      >
        {submitting ? 'Sending…' : 'Send'}
      </button>

      <p className="ci-footer">
        This link works without signing in and expires after the event.
      </p>
    </div>
  )
}

// ── Shared header ─────────────────────────────────────────────────────────────

function CiHeader() {
  return (
    <header className="ci-header">
      <span>Stagebase · Host check-in</span>
    </header>
  )
}
