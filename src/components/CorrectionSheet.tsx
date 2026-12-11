/**
 * CorrectionSheet — "Something wrong?" bottom-sheet form.
 * Opened from the event detail page when a user spots an error.
 *
 * Fields (per approved mock 1-sheet-wrong.html):
 *   - reason toggles (multi-select chips)
 *   - "Tell us more" textarea
 *   - optional source link
 *   - optional email
 *
 * On submit: POST /api/feedback, then show SentState.
 * series_id is attached automatically.
 *
 * Uses Cloudflare Turnstile (invisible/managed).
 * TURNSTILE_SITE_KEY is the public key — safe in client code.
 */

import { useState, useRef, useEffect } from 'react'
import { FeedbackSheet } from './FeedbackSheet'

export const TURNSTILE_SITE_KEY = '0x4AAAAAAGrK15XWtF9_2olp'

const REASONS = [
  { id: 'day_time',  label: 'Day or time' },
  { id: 'ended',     label: 'It ended' },
  { id: 'moved',     label: 'Venue moved' },
  { id: 'signup',    label: 'Sign-up or cost' },
  { id: 'other',     label: 'Other' },
]

interface Props {
  seriesId: string
  seriesName: string
  onClose: () => void
}

type State = 'form' | 'submitting' | 'sent' | 'error'

export function CorrectionSheet({ seriesId, seriesName, onClose }: Props) {
  const [state, setState]       = useState<State>('form')
  const [reasons, setReasons]   = useState<string[]>([])
  const [body, setBody]         = useState('')
  const [sourceUrl, setSource]  = useState('')
  const [email, setEmail]       = useState('')
  const [errMsg, setErrMsg]     = useState('')
  const tokenRef                = useRef<string | null>(null)
  const tsWidgetRef             = useRef<HTMLDivElement>(null)
  const tsIdRef                 = useRef<string | null>(null)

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

  function toggleReason(id: string) {
    setReasons(prev =>
      prev.includes(id) ? prev.filter(r => r !== id) : [...prev, id]
    )
  }

  async function submit() {
    if (state === 'submitting') return
    setState('submitting')
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'correction',
          series_id: seriesId,
          reasons,
          body: body.trim(),
          source_url: sourceUrl.trim() || null,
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
      <FeedbackSheet title="Something wrong?" onClose={onClose}>
        <SentState onClose={onClose} />
      </FeedbackSheet>
    )
  }

  return (
    <FeedbackSheet title="Something wrong?" onClose={onClose}>
      <p className="fb-sub">
        About <strong>{seriesName}</strong>. We check every report against the
        venue before changing anything.
      </p>

      <span className="fb-reasons-label">What's off?</span>
      <div className="fb-chips">
        {REASONS.map(r => (
          <button
            key={r.id}
            type="button"
            className={`fb-chip${reasons.includes(r.id) ? ' on' : ''}`}
            aria-pressed={reasons.includes(r.id)}
            onClick={() => toggleReason(r.id)}
          >
            {r.label}
          </button>
        ))}
      </div>

      <label className="fb-label">
        Tell us more
      </label>
      <textarea
        className="fb-textarea"
        value={body}
        onChange={e => setBody(e.target.value)}
        placeholder="e.g. It moved to Tuesdays at 7 in November"
        style={{ fontSize: '16px' }}
      />

      <label className="fb-label">
        Where did you see that?
        <small className="fb-opt">optional link</small>
      </label>
      <input
        type="url"
        className="fb-input"
        value={sourceUrl}
        onChange={e => setSource(e.target.value)}
        placeholder="Venue post, flyer, website"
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
        {state === 'submitting' ? 'Sending…' : 'Send report'}
      </button>
      <p className="fb-fine">
        Reports go to the Stagebase team. We don't publish them.
        {' '}or email <a href="mailto:hi@stagebase.app">hi@stagebase.app</a>
      </p>
    </FeedbackSheet>
  )
}

export function SentState({ onClose }: { onClose: () => void }) {
  return (
    <div className="fb-done">
      <div className="fb-done-ok">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"
          aria-hidden="true">
          <path d="M20 6 9 17l-5-5" />
        </svg>
      </div>
      <h3>Thanks</h3>
      <p>Got it. We'll check it against the venue and update the listing if it holds up.</p>
      <button type="button" className="fb-send" style={{ marginTop: 0 }} onClick={onClose}>
        Done
      </button>
    </div>
  )
}

// Augment window for Turnstile script loaded via __root.tsx
declare global {
  interface Window {
    turnstile?: {
      render(el: HTMLElement, opts: Record<string, unknown>): string
      remove(id: string): void
    }
  }
}
