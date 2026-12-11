/**
 * DescribeIt — step-2 "Just describe it" tab (screen 7d).
 *
 * Shows a textarea. While the host types, a "Things to mention" checklist
 * shows which fields the AI can already detect (via debounced keyword scan).
 * "Pull out the details" calls /api/describe-listing and hands the result
 * to the parent.
 *
 * Rules:
 *   - Textarea >= 16px (iOS autozoom)
 *   - Checklist uses simple keyword detection (debounced); no AI on each keystroke
 *   - Full AI parse happens only on the button click
 *   - Icons are hand-rolled SVG, never emoji
 */

import { useState, useEffect, useCallback } from 'react'
import { PrimaryButton } from './PrimaryButton'
import type { ListingDetails, ParsedListing } from './ListMicFlow'

function IcoCheck() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true" width="14" height="14">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  )
}

type CheckItem = {
  key: string
  label: string
  detect: (text: string) => boolean
}

function makeItems(category: string): CheckItem[] {
  const base: CheckItem[] = [
    { key: 'when',   label: 'When',         detect: t => /\b(every|monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|wed|thu|fri|sat|sun|weekly|monthly|bi-weekly)\b/i.test(t) },
    { key: 'signup', label: 'Sign-up time', detect: t => /\b(sign.?up|sign in|signup|registration|7:30|8:30|6:30|7:00|before)\b/i.test(t) },
    { key: 'cost',   label: 'Cost',         detect: t => /\b(free|cover|no cover|cover charge|pay|cash|drink|minimum|bar tab|no charge)\b/i.test(t) },
    { key: 'set',    label: 'Set length',   detect: t => /\b(\d+\s*(min|minute|minutes|songs|song)|light at|light)\b/i.test(t) },
    { key: 'desc',   label: 'What the room is like', detect: t => t.trim().length > 20 },
  ]
  if (category === 'Comedy') {
    base.push(
      { key: 'bringer', label: 'Bringer',    detect: t => /\bbringer\b/i.test(t) },
      { key: 'bucket',  label: 'Bucket mic', detect: t => /\b(bucket|lottery|draw|random)\b/i.test(t) },
      { key: 'clean',   label: 'Clean mic',  detect: t => /\b(clean|no profan|family.friend|pg)\b/i.test(t) },
      { key: 'dobetter',label: 'Do Better',  detect: t => /\b(do better|anti.racist|lgbtq|safe space)\b/i.test(t) },
    )
  }
  return base
}

interface Props {
  category: string
  basics: { name: string; venue: string; scheduleDescription: string }
  details: ListingDetails
  onParsed: (parsed: ParsedListing) => void
}

export function DescribeIt({ category, basics, details, onParsed }: Props) {
  const [text, setText] = useState(details.rawDescription ?? '')
  const [checked, setChecked] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const items = makeItems(category)

  // Debounced keyword detection
  const updateChecked = useCallback((t: string) => {
    const found = new Set<string>()
    for (const item of items) {
      if (item.detect(t)) found.add(item.key)
    }
    setChecked(found)
  }, [category]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const timer = setTimeout(() => updateChecked(text), 400)
    return () => clearTimeout(timer)
  }, [text, updateChecked])

  async function handlePull() {
    if (!text.trim()) return
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/describe-listing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          name: basics.name,
          venue: basics.venue,
          schedule_description: basics.scheduleDescription,
          description: text,
        }),
      })
      if (!res.ok) {
        const e = await res.json().catch(() => ({ error: 'Unknown error' })) as { error?: string }
        throw new Error(e.error ?? `HTTP ${res.status}`)
      }
      const parsed = await res.json() as ParsedListing
      onParsed({ ...parsed, rawDescription: text })
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="describe-it">
      <p className="describe-it__hint">
        We&apos;ll pull out the details and show you before anything is saved.
      </p>

      <p className="describe-it__checklist-label">Things to mention</p>
      <p className="describe-it__checklist-sub">checked ones we can already see</p>
      <div className="describe-it__checklist">
        {items.map(item => (
          <span
            key={item.key}
            className={`describe-it__mc${checked.has(item.key) ? ' describe-it__mc--on' : ''}`}
          >
            {checked.has(item.key) && <IcoCheck />}
            {item.label}
          </span>
        ))}
      </div>

      <label className="fb-label" htmlFor="describe-textarea">Your description</label>
      <textarea
        id="describe-textarea"
        className="fb-textarea"
        value={text}
        onChange={e => setText(e.target.value)}
        placeholder="Describe the mic — when it is, how it runs, who it's for, anything else hosts usually know."
        style={{ fontSize: '16px', minHeight: '120px' }}
      />

      {error && <p className="describe-it__error">{error}</p>}

      <PrimaryButton onClick={handlePull} disabled={loading || !text.trim()}>
        {loading ? 'Pulling…' : 'Pull out the details'}
      </PrimaryButton>
    </div>
  )
}
