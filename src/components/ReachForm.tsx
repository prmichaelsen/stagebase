/**
 * ReachForm — "How we reach you" form.
 *
 * Shows:
 *   - Sign-in email (read-only label)
 *   - "Same as my sign-in email" toggle (default on)
 *     When off: "Send check-ins to" email input
 *   - Phone (optional)
 *   - "Weekly check-in by" Email / Text / Both selector
 *   - Save button + caption
 *
 * Used inside both the phone bottom sheet and the desktop right panel
 * on /host.
 */

import { useState } from 'react'
import { ToggleRow } from './ToggleRow'

export interface ReachData {
  signInEmail: string
  checkinEmail: string | null    // null = same as signInEmail
  checkinEmailPending: string | null
  phone: string | null
  contactPref: 'email' | 'text' | 'both'
}

interface ReachFormProps {
  data: ReachData
  onSave?: () => void
}

type SaveState = 'idle' | 'saving' | 'saved' | 'error'

// ── Helpers ───────────────────────────────────────────────────────────────────

function reachSummary(d: ReachData): string {
  const email = d.checkinEmail ?? d.signInEmail
  const pref = d.contactPref
  if (pref === 'both' && d.phone) return `${email} · ${d.phone}`
  if (pref === 'text' && d.phone) return d.phone
  return email
}

export { reachSummary }

// ── Component ─────────────────────────────────────────────────────────────────

export function ReachForm({ data, onSave }: ReachFormProps) {
  const [sameEmail,    setSameEmail]    = useState(data.checkinEmail === null)
  const [checkinEmail, setCheckinEmail] = useState(data.checkinEmail ?? '')
  const [phone,        setPhone]        = useState(data.phone ?? '')
  const [pref,         setPref]         = useState<'email' | 'text' | 'both'>(data.contactPref)
  const [saveState,    setSaveState]    = useState<SaveState>('idle')

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    if (saveState === 'saving') return
    setSaveState('saving')
    try {
      const res = await fetch('/api/host/me/reach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: phone.trim() || null,
          contact_pref: pref,
          checkin_email_same: sameEmail,
          checkin_email: sameEmail ? null : checkinEmail.trim() || null,
        }),
        credentials: 'same-origin',
      })
      if (res.ok) {
        setSaveState('saved')
        onSave?.()
        setTimeout(() => setSaveState('idle'), 3000)
      } else {
        setSaveState('error')
      }
    } catch {
      setSaveState('error')
    }
  }

  return (
    <form onSubmit={handleSave}>
      {/* Sign-in email — read-only */}
      <label className="hm-reach-label" htmlFor="hm-signin-em">
        Your email
        <small>sign-in link</small>
      </label>
      <input
        id="hm-signin-em"
        className="hm-reach-input"
        type="email"
        value={data.signInEmail}
        disabled
        aria-readonly="true"
      />

      {/* Same as sign-in email toggle */}
      <div style={{ marginTop: 16 }}>
        <ToggleRow
          label="Same as my sign-in email"
          checked={sameEmail}
          onChange={v => {
            setSameEmail(v)
            if (v) setCheckinEmail('')
          }}
        />
      </div>

      {!sameEmail && (
        <>
          <label className="hm-reach-label" htmlFor="hm-checkin-em">
            Send check-ins to
          </label>
          <input
            id="hm-checkin-em"
            className="hm-reach-input"
            type="email"
            inputMode="email"
            placeholder="check-in@example.com"
            value={checkinEmail}
            onChange={e => setCheckinEmail(e.target.value)}
            autoComplete="email"
          />
          {data.checkinEmailPending && (
            <p className="hm-reach-pending-note">
              A confirmation was sent to{' '}
              <strong>{data.checkinEmailPending}</strong>.
              Check-ins keep going to{' '}
              {data.checkinEmail ?? data.signInEmail} until it&apos;s
              confirmed.
            </p>
          )}
        </>
      )}

      {/* Phone */}
      <label className="hm-reach-label" htmlFor="hm-phone">
        Your phone
        <small>for texts</small>
      </label>
      <input
        id="hm-phone"
        className="hm-reach-input"
        type="tel"
        inputMode="tel"
        placeholder="(602) 555-0100"
        value={phone}
        onChange={e => setPhone(e.target.value)}
        autoComplete="tel"
      />

      {/* Weekly check-in by */}
      <span className="hm-reach-label" id="hm-cby-label">
        Weekly check-in by
      </span>
      <div className="hm-reach-cby" role="group" aria-labelledby="hm-cby-label">
        {(['email', 'text', 'both'] as const).map(v => (
          <button
            key={v}
            type="button"
            aria-pressed={pref === v ? 'true' : 'false'}
            onClick={() => setPref(v)}
          >
            {v.charAt(0).toUpperCase() + v.slice(1)}
          </button>
        ))}
      </div>

      <button
        type="submit"
        className="pri-btn pri-btn--mt"
        disabled={saveState === 'saving'}
      >
        {saveState === 'saving' ? 'Saving…'
          : saveState === 'saved'   ? 'Saved'
          : saveState === 'error'   ? 'Error — try again'
          : 'Save'}
      </button>

      <p className="hm-reach-fine">
        You get this the morning after each mic.
      </p>
    </form>
  )
}
