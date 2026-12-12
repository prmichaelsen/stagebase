/**
 * WeeklyRoundupSheet — bottom sheet for subscribing to the weekly
 * email roundup of open mics and jams in the Valley.
 *
 * Fields:
 *   - Email address (required)
 *   - Category filter chips (optional; unchecked = all categories)
 *
 * Done state: check icon + confirmation line.
 *
 * Rules:
 *   - Inputs >= 16px (iOS autozoom prevention)
 *   - Icons are hand-rolled SVG, never emoji
 *   - Light and dark both render correctly
 */

import { useState } from 'react'
import { FeedbackSheet } from './FeedbackSheet'

interface Props {
  onClose: () => void
}

type State =
  | { phase: 'form' }
  | { phase: 'sending' }
  | { phase: 'done' }
  | { phase: 'error'; message: string }

const CATEGORIES = [
  { slug: 'comedy',   label: 'Comedy' },
  { slug: 'music',    label: 'Music' },
  { slug: 'poetry',   label: 'Poetry' },
  { slug: 'open-jam', label: 'Open jam' },
  { slug: 'variety',  label: 'Variety' },
]

function IcoCheck() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
      className="rm-ico">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  )
}

export function WeeklyRoundupSheet({ onClose }: Props) {
  const [email,   setEmail]   = useState('')
  const [cats,    setCats]    = useState<string[]>([])
  const [state,   setState]   = useState<State>({ phase: 'form' })

  function toggleCat(slug: string) {
    setCats(prev =>
      prev.includes(slug) ? prev.filter(c => c !== slug) : [...prev, slug]
    )
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (state.phase === 'sending') return
    if (!email || !email.includes('@')) return
    setState({ phase: 'sending' })
    try {
      const res = await fetch('/api/roundup-subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          categories: cats.length > 0 ? cats : undefined,
        }),
      })
      if (!res.ok) {
        const data: { error?: string } = await res.json().catch(() => ({}))
        setState({ phase: 'error', message: data.error ?? 'Something went wrong. Please try again.' })
        return
      }
      setState({ phase: 'done' })
    } catch {
      setState({ phase: 'error', message: 'Network error. Please try again.' })
    }
  }

  if (state.phase === 'done') {
    return (
      <FeedbackSheet title="Weekly roundup" onClose={onClose}>
        <div className="rm-done">
          <span className="rm-done-ico"><IcoCheck /></span>
          <p>You&rsquo;re subscribed. We&rsquo;ll send you this week&rsquo;s open mics and jams every Sunday morning.</p>
        </div>
      </FeedbackSheet>
    )
  }

  return (
    <FeedbackSheet title="Weekly roundup" onClose={onClose}>
      <form className="rm-form" onSubmit={submit} noValidate>
        <p className="wr-desc">
          Get a Sunday morning email listing the week&rsquo;s open mics and jams in the Valley.
          Free, one email per week. Unsubscribe any time.
        </p>

        {/* ── Email ──────────────────────────────────────────────────── */}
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
            style={{ fontSize: '16px' }}
          />
        </label>

        {/* ── Category filter ────────────────────────────────────────── */}
        <fieldset className="rm-fieldset">
          <legend className="rm-label">
            Categories <span className="wr-opt">(optional — blank = all)</span>
          </legend>
          <div className="fb-chips wr-chips">
            {CATEGORIES.map(cat => (
              <button
                key={cat.slug}
                type="button"
                className={`fb-chip${cats.includes(cat.slug) ? ' on' : ''}`}
                aria-pressed={cats.includes(cat.slug)}
                onClick={() => toggleCat(cat.slug)}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </fieldset>

        {state.phase === 'error' && (
          <p className="rm-error">{state.message}</p>
        )}

        <button
          type="submit"
          className="fb-send"
          disabled={state.phase === 'sending' || !email}
        >
          {state.phase === 'sending' ? 'Subscribing…' : 'Subscribe'}
        </button>
      </form>
    </FeedbackSheet>
  )
}
