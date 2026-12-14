/**
 * ContactSheet — general contact form.
 * Opened from the footer "contact" link.
 *
 * Fields: name (required), email (optional), message (required).
 *
 * On submit: POST /api/feedback with kind='contact'.
 * Uses Cloudflare Turnstile (invisible/managed).
 */

import { useState, useRef, useEffect } from 'react'
import { FeedbackSheet } from './FeedbackSheet'
import { SentState, TURNSTILE_SITE_KEY } from './CorrectionSheet'

interface Props {
  onClose: () => void
}

type State = 'form' | 'submitting' | 'sent' | 'error'

export function ContactSheet({ onClose }: Props) {
  const [state, setState]   = useState<State>('form')
  const [name, setName]     = useState('')
  const [email, setEmail]   = useState('')
  const [message, setMsg]   = useState('')
  const [errMsg, setErrMsg] = useState('')
  const tokenRef            = useRef<string | null>(null)
  const tsWidgetRef         = useRef<HTMLDivElement>(null)
  const tsIdRef             = useRef<string | null>(null)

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
    if (!name.trim() || !message.trim()) return
    setState('submitting')
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'contact',
          series_id: null,
          reasons: [],
          body: `${name.trim()}\n${message.trim()}`,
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
      <FeedbackSheet title="Contact" onClose={onClose}>
        <SentState onClose={onClose} />
      </FeedbackSheet>
    )
  }

  return (
    <FeedbackSheet title="Contact" onClose={onClose}>
      <p className="fb-sub">
        Questions, ideas, a problem with the site, anything. It goes straight
        to the person who runs Stagebase.
      </p>

      <label className="fb-label">Name</label>
      <input
        type="text"
        className="fb-input"
        value={name}
        onChange={e => setName(e.target.value)}
        placeholder="Name"
        autoFocus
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
      />

      <label className="fb-label">Message</label>
      <textarea
        className="fb-textarea fb-textarea--tall"
        value={message}
        onChange={e => setMsg(e.target.value)}
        placeholder="What's on your mind?"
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
        disabled={state === 'submitting' || !name.trim() || !message.trim()}
      >
        {state === 'submitting' ? 'Sending…' : 'Send'}
      </button>
    </FeedbackSheet>
  )
}
