/**
 * RemindMeSheet — bottom sheet for subscribing to event reminders.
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
 *   - Inputs >= 16px (iOS autozoom prevention)
 *   - Icons are Lucide-style SVG, never emoji
 *   - Light and dark both render correctly
 */

import { useState, useEffect } from 'react'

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
      style={{ width: 20, height: 20 }}>
      <path d="M20 6 9 17l-5-5" />
    </svg>
  )
}

function IcoX() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
      strokeLinecap="round" aria-hidden="true" style={{ width: 20, height: 20 }}>
      <path d="M18 6 6 18" /><path d="m6 6 12 12" />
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

  // Close on Escape
  useEffect(() => {
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  // Trap body scroll
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [])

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
            ? 'I agree to receive text message reminders from Stagebase. Reply STOP to cancel. Message and data rates may apply.'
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

  return (
    <>
      <div className="rm-scrim" onClick={onClose} aria-hidden="true" />
      <section
        className="rm-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="Remind me"
      >
        <div className="rm-head">
          <h3 className="rm-title">Remind me</h3>
          <button type="button" className="rm-x" onClick={onClose} aria-label="Close">
            <IcoX />
          </button>
        </div>

        {state.phase === 'done' ? (
          <div className="rm-done">
            <span className="rm-done-ico"><IcoCheck /></span>
            <p>{state.message}</p>
          </div>
        ) : (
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

            {/* ── TCPA consent ──────────────────────────────────────────── */}
            {needsTcpa && (
              <label className="rm-tcpa">
                <input
                  type="checkbox"
                  checked={tcpa}
                  onChange={e => setTcpa(e.target.checked)}
                  required
                />
                <span>
                  I agree to receive text message reminders from Stagebase.
                  Reply STOP to cancel. Message and data rates may apply.
                </span>
              </label>
            )}

            {state.phase === 'error' && (
              <p className="rm-error">{state.message}</p>
            )}

            <button
              type="submit"
              className="rm-submit"
              disabled={state.phase === 'sending'}
            >
              {state.phase === 'sending' ? 'Saving…' : 'Set reminder'}
            </button>
          </form>
        )}
      </section>
    </>
  )
}
