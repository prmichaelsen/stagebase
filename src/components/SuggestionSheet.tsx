/**
 * SuggestionSheet — "Know one?" bottom-sheet form.
 * Opened from the home page when no events appear for a day.
 *
 * Fields (per approved mock 1-sheet-suggest.html):
 *   - name/venue
 *   - day and time (side-by-side)
 *   - optional link
 *   - "Anything else" textarea
 *   - optional email
 *
 * On submit: POST /api/feedback, then show SentState.
 * Uses Cloudflare Turnstile (invisible/managed).
 */

import { useState, useRef, useEffect } from 'react'
import { FeedbackSheet } from './FeedbackSheet'
import { SentState, TURNSTILE_SITE_KEY } from './CorrectionSheet'

interface Props {
  onClose: () => void
}

type State = 'form' | 'submitting' | 'sent' | 'error'

export function SuggestionSheet({ onClose }: Props) {
  const [state, setState]      = useState<State>('form')
  const [name, setName]        = useState('')
  const [day, setDay]          = useState('')
  const [time, setTime]        = useState('')
  const [link, setLink]        = useState('')
  const [body, setBody]        = useState('')
  const [email, setEmail]      = useState('')
  const [errMsg, setErrMsg]    = useState('')
  const tokenRef               = useRef<string | null>(null)
  const tsWidgetRef            = useRef<HTMLDivElement>(null)
  const tsIdRef                = useRef<string | null>(null)

  // Mount Turnstile widget
  useEffect(() => {
    if (!window.turnstile || !tsWidgetRef.current) return
    tsIdRef.current = window.turnstile.render(tsWidgetRef.current, {
      sitekey: TURNSTILE_SITE_KEY,
      theme: 'auto',
      callback: (token: string) => { tokenRef.current = token },
    })
    return () => {
      if (tsIdRef.current != null) window.turnstile?.remove(tsIdRef.current)
    }
  }, [])

  async function submit() {
    if (state === 'submitting') return
    setState('submitting')
    const reasons = [
      day ? `Day: ${day}` : null,
      time ? `Time: ${time}` : null,
    ].filter(Boolean) as string[]
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'suggestion',
          series_id: null,
          reasons,
          body: [name.trim(), body.trim()].filter(Boolean).join('\n'),
          source_url: link.trim() || null,
          email: email.trim() || null,
          turnstile_token: tokenRef.current ?? '',
        }),
      })
      if (res.ok) {
        setState('sent')
      } else {
        const d = await res.json().catch(() => ({})) as { error?: string }
        setErrMsg(d.error ?? 'Something went wrong. Try again.')
        setState('error')
      }
    } catch {
      setErrMsg('Could not reach the server. Try again.')
      setState('error')
    }
  }

  if (state === 'sent') {
    return (
      <FeedbackSheet title="Know one?" onClose={onClose}>
        <SentState onClose={onClose} />
      </FeedbackSheet>
    )
  }

  return (
    <FeedbackSheet title="Know one?" onClose={onClose}>
      <p className="fb-sub">
        Tell us about an open mic or jam in the Valley. We find the
        venue's own post or site before listing it.
      </p>

      <label className="fb-label">Name or venue</label>
      <input
        type="text"
        className="fb-input"
        value={name}
        onChange={e => setName(e.target.value)}
        placeholder="e.g. Saturday afternoon blues jam, venue name"
        autoFocus
        style={{ fontSize: '16px' }}
      />

      <div className="fb-row">
        <div>
          <label className="fb-label">Day</label>
          <input
            type="text"
            className="fb-input"
            value={day}
            onChange={e => setDay(e.target.value)}
            placeholder="Saturdays"
            style={{ fontSize: '16px' }}
          />
        </div>
        <div>
          <label className="fb-label">Time</label>
          <input
            type="text"
            className="fb-input"
            value={time}
            onChange={e => setTime(e.target.value)}
            placeholder="3 PM"
            style={{ fontSize: '16px' }}
          />
        </div>
      </div>

      <label className="fb-label">
        Link
        <small className="fb-opt">optional: venue page, post, flyer</small>
      </label>
      <input
        type="url"
        className="fb-input"
        value={link}
        onChange={e => setLink(e.target.value)}
        placeholder="https://"
        style={{ fontSize: '16px' }}
      />

      <label className="fb-label">
        Anything else
        <small className="fb-opt">optional</small>
      </label>
      <textarea
        className="fb-textarea"
        value={body}
        onChange={e => setBody(e.target.value)}
        placeholder="Sign-up, cost, how often"
        style={{ fontSize: '16px' }}
      />

      <label className="fb-label">
        Your email
        <small className="fb-opt">optional, only if you want a reply</small>
      </label>
      <input
        type="email"
        className="fb-input"
        value={email}
        onChange={e => setEmail(e.target.value)}
        placeholder="you@example.com"
        style={{ fontSize: '16px' }}
      />

      {/* Turnstile widget — invisible/managed mode */}
      <div ref={tsWidgetRef} className="fb-ts" />

      {(state === 'error') && errMsg && (
        <p className="fb-err">{errMsg}</p>
      )}

      <button
        type="button"
        className="fb-send"
        onClick={submit}
        disabled={state === 'submitting'}
      >
        {state === 'submitting' ? 'Sending…' : 'Send'}
      </button>
    </FeedbackSheet>
  )
}
