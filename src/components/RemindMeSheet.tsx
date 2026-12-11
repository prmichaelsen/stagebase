/**
 * RemindMeSheet — bottom sheet for subscribing to event reminders.
 *
 * Uses FeedbackSheet as its outer shell (scrim, panel, header, close
 * button) so the structure stays in sync with CorrectionSheet and
 * SuggestionSheet.
 *
 * Fields:
 *   - Which: "Just this date" | "Every time it's on"
 *   - How: Email | Text (hidden until SMS_FROM_NUMBER is set) | Both
 *   - Email address
 *   - Phone (shown when Text/Both selected)
 *   - When: "Morning of (10 AM)" | "2 hours before"
 *   - TCPA consent checkbox (shown when phone is involved)
 *
 * Done state: check icon + confirmation line.
 *
 * Rules:
 *   - Inputs >= 16px (iOS autozoom prevention, enforced by styles.css)
 *   - Icons are hand-rolled SVG, never emoji
 *   - Light and dark both render correctly
 */

import { useState } from 'react'
import { FeedbackSheet } from './FeedbackSheet'

interface Props {
  seriesId: string
  seriesName: string
  nextDate: string | null           // YYYY-MM-DD, for "just this date" preview
  smsEnabled: boolean               // show Text option only when SMS is wired up
  onClose: () => void
}

type Channel = 'email' | 'sms' | 'both'
type Scope   = 'once' | 'every'
type Lead    = '2h' | 'morning'

type State =
  | { phase: 'form' }
  | { phase: 'sending' }
  | { phase: 'done'; message: string }
  | { phase: 'error'; message: string }

function IcoCheck() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
      className="rm-ico">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  )
}

export function RemindMeSheet({ seriesId, seriesName, nextDate, smsEnabled, onClose }: Props) {
  const [scope,    setScope]    = useState<Scope>('every')
  const [channel,  setChannel]  = useState<Channel>('email')
  const [email,    setEmail]    = useState('')
  const [phone,    setPhone]    = useState('')
  const [lead,     setLead]     = useState<Lead>('2h')
  const [tcpa,     setTcpa]     = useState(false)
  const [state,    setState]    = useState<State>({ phase: 'form' })

  const needsPhone = channel === 'sms' || channel === 'both'
  const needsTcpa  = needsPhone

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (state.phase === 'sending') return

    // Validation
    if (!email && !needsPhone) return
    if (needsPhone && !phone) return
    if (needsTcpa && !tcpa) return

    setState({ phase: 'sending' })

    try {
      const res = await fetch('/api/reminders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          series_id: seriesId,
          occurrence_date: scope === 'once' ? nextDate : null,
          channel,
          lead,
          email: email || null,
          phone: needsPhone ? phone : null,
          tcpa_consent: needsTcpa ? tcpa : false,
          tcpa_consent_text: needsTcpa
            ? 'By choosing Text, you agree to receive reminder texts from Stagebase. Msg & data rates may apply. Msg frequency varies. Reply STOP to cancel, HELP for help. See stagebase.app/terms and stagebase.app/privacy.'
            : null,
        }),
      })
      if (!res.ok) {
        const data: { error?: string } = await res.json().catch(() => ({}))
        setState({ phase: 'error', message: data.error ?? 'Something went wrong. Please try again.' })
        return
      }
      const friendlyDate = nextDate
        ? (() => {
            const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
            const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                            'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
            const [y, mo, d] = nextDate.split('-').map(Number)
            const dt = new Date(Date.UTC(y, mo - 1, d, 12))
            return `${days[dt.getUTCDay()]} ${months[mo - 1]} ${d}`
          })()
        : null

      const doneMsg = scope === 'once' && friendlyDate
        ? `We'll remind you before ${seriesName} on ${friendlyDate}.`
        : `We'll remind you each time ${seriesName} is coming up.`
      setState({ phase: 'done', message: doneMsg })
    } catch {
      setState({ phase: 'error', message: 'Network error. Please try again.' })
    }
  }

  if (state.phase === 'done') {
    return (
      <FeedbackSheet title="Remind me" onClose={onClose}>
        <div className="rm-done">
          <span className="rm-done-ico"><IcoCheck /></span>
          <p>{state.message}</p>
        </div>
      </FeedbackSheet>
    )
  }

  return (
    <FeedbackSheet title="Remind me" onClose={onClose}>
      <form className="rm-form" onSubmit={submit} noValidate>
        {/* ── Scope ─────────────────────────────────────────────────── */}
        <fieldset className="rm-fieldset">
          <legend className="rm-label">Which</legend>
          <div className="rm-opts">
            <label className="rm-opt">
              <input
                type="radio" name="scope" value="every"
                checked={scope === 'every'}
                onChange={() => setScope('every')}
              />
              <span>Every time it&apos;s on</span>
            </label>
            <label className={`rm-opt${!nextDate ? ' rm-opt-disabled' : ''}`}>
              <input
                type="radio" name="scope" value="once"
                checked={scope === 'once'}
                onChange={() => setScope('once')}
                disabled={!nextDate}
              />
              <span>Just this date{nextDate ? '' : ' (no upcoming date)'}</span>
            </label>
          </div>
        </fieldset>

        {/* ── Channel ───────────────────────────────────────────────── */}
        <fieldset className="rm-fieldset">
          <legend className="rm-label">How</legend>
          <div className="rm-opts">
            <label className="rm-opt">
              <input
                type="radio" name="channel" value="email"
                checked={channel === 'email'}
                onChange={() => setChannel('email')}
              />
              <span>Email</span>
            </label>
            {smsEnabled && (
              <>
                <label className="rm-opt">
                  <input
                    type="radio" name="channel" value="sms"
                    checked={channel === 'sms'}
                    onChange={() => setChannel('sms')}
                  />
                  <span>Text</span>
                </label>
                <label className="rm-opt">
                  <input
                    type="radio" name="channel" value="both"
                    checked={channel === 'both'}
                    onChange={() => setChannel('both')}
                  />
                  <span>Both</span>
                </label>
              </>
            )}
          </div>
        </fieldset>

        {/* ── Email ─────────────────────────────────────────────────── */}
        {(channel === 'email' || channel === 'both') && (
          <label className="rm-field">
            <span className="rm-label">Email</span>
            <input
              className="rm-input"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
            />
          </label>
        )}

        {/* ── Phone ─────────────────────────────────────────────────── */}
        {needsPhone && (
          <label className="rm-field">
            <span className="rm-label">Phone</span>
            <input
              className="rm-input"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="+1 (602) 555-0000"
              value={phone}
              onChange={e => setPhone(e.target.value)}
              required
            />
          </label>
        )}

        {/* ── Lead time ─────────────────────────────────────────────── */}
        <fieldset className="rm-fieldset">
          <legend className="rm-label">When</legend>
          <div className="rm-opts">
            <label className="rm-opt">
              <input
                type="radio" name="lead" value="2h"
                checked={lead === '2h'}
                onChange={() => setLead('2h')}
              />
              <span>2 hours before</span>
            </label>
            <label className="rm-opt">
              <input
                type="radio" name="lead" value="morning"
                checked={lead === 'morning'}
                onChange={() => setLead('morning')}
              />
              <span>Morning of (10 AM)</span>
            </label>
          </div>
        </fieldset>

        {/* ── SMS disclosure + TCPA consent ─────────────────────────── */}
        {needsTcpa && (
          <div className="rm-sms-disclosure">
            <p className="rm-sms-disc-text">
              By choosing Text, you agree to receive reminder texts from
              Stagebase. Msg &amp; data rates may apply. Msg frequency varies.
              Reply STOP to cancel, HELP for help.{' '}
              <a href="/-/terms" className="rm-disc-link">Terms</a>
              {' and '}
              <a href="/-/privacy" className="rm-disc-link">Privacy</a>.
            </p>
            <label className="rm-tcpa">
              <input
                type="checkbox"
                checked={tcpa}
                onChange={e => setTcpa(e.target.checked)}
                required
              />
              <span>I agree</span>
            </label>
          </div>
        )}

        {state.phase === 'error' && (
          <p className="rm-error">{state.message}</p>
        )}

        <button
          type="submit"
          className="fb-send"
          disabled={state.phase === 'sending'}
        >
          {state.phase === 'sending' ? 'Saving…' : 'Set reminder'}
        </button>
      </form>
    </FeedbackSheet>
  )
}
