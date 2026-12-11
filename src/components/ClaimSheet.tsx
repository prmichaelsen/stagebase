/**
 * ClaimSheet — 2-step host claim bottom sheet.
 *
 * Step 1 (screen 2): name, role, email, phone, check-in channel,
 *   and proof method (code or venue email).
 * Step 2 (screen 3): generated SB-XXXX code display + optional proof URL.
 * Done (screen 4): confirmation with link to host pending page.
 *
 * Uses FeedbackSheet as the outer shell (scrim + panel + header).
 *
 * Rules:
 *   - Inputs >= 16px (iOS autozoom prevention, enforced by styles.css)
 *   - Icons are hand-rolled SVG, never emoji
 *   - Never send real email to the originator for testing
 *   - Light and dark both render correctly
 */

import { useState } from 'react'
import { FeedbackSheet } from './FeedbackSheet'

// ── Icons ─────────────────────────────────────────────────────────────────────

function IcoHash() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
      strokeLinecap="round" aria-hidden="true">
      <line x1="4" y1="9" x2="20" y2="9" />
      <line x1="4" y1="15" x2="20" y2="15" />
      <line x1="10" y1="3" x2="8" y2="21" />
      <line x1="16" y1="3" x2="14" y2="21" />
    </svg>
  )
}

function IcoMail() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2" y="4" width="20" height="16" rx="2" />
      <path d="m2 7 10 7 10-7" />
    </svg>
  )
}

function IcoCopy() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="9" width="13" height="13" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  )
}

function IcoCheck() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  )
}

// ── Types ─────────────────────────────────────────────────────────────────────

type Role    = 'host' | 'venue_staff' | 'booker'
type Channel = 'email' | 'sms' | 'both'
type Method  = 'code' | 'venue_email'

type Phase =
  | { kind: 'step1' }
  | { kind: 'step2'; claimId: string; code: string }
  | { kind: 'sending' }
  | { kind: 'done'; claimId: string }
  | { kind: 'error'; message: string }

interface Props {
  seriesId: string
  seriesName: string
  smsEnabled: boolean
  onClose: () => void
}

// ── Component ─────────────────────────────────────────────────────────────────

export function ClaimSheet({ seriesId, seriesName, smsEnabled, onClose }: Props) {
  // Step 1 fields
  const [name,    setName]    = useState('')
  const [role,    setRole]    = useState<Role>('host')
  const [email,   setEmail]   = useState('')
  const [phone,   setPhone]   = useState('')
  const [channel, setChannel] = useState<Channel>('email')
  const [method,  setMethod]  = useState<Method>('code')

  // Step 2 fields
  const [proofUrl,  setProofUrl]  = useState('')
  const [copied,    setCopied]    = useState(false)

  const [phase, setPhase] = useState<Phase>({ kind: 'step1' })

  // ── Step 1: submit ─────────────────────────────────────────────────────────

  async function submitStep1(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim() || !email.trim()) return
    setPhase({ kind: 'sending' })
    try {
      const res = await fetch('/api/host/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          series_id: seriesId,
          name: name.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim() || null,
          role,
          channel,
          method,
        }),
      })
      if (!res.ok) {
        const data: { error?: string } = await res.json().catch(() => ({}))
        setPhase({ kind: 'error', message: data.error ?? 'Something went wrong. Please try again.' })
        return
      }
      const data: { claim_id: string; code: string | null } = await res.json()
      if (method === 'code' && data.code) {
        setPhase({ kind: 'step2', claimId: data.claim_id, code: data.code })
      } else {
        // venue_email method: skip to done
        setPhase({ kind: 'done', claimId: data.claim_id })
      }
    } catch {
      setPhase({ kind: 'error', message: 'Network error. Please try again.' })
    }
  }

  // ── Step 2: finish ─────────────────────────────────────────────────────────

  async function submitStep2(e: React.FormEvent) {
    e.preventDefault()
    const p = phase
    if (p.kind !== 'step2') return
    setPhase({ kind: 'sending' })
    try {
      const res = await fetch(`/api/host/claim/${p.claimId}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ proof_url: proofUrl.trim() || null }),
      })
      if (!res.ok) {
        const data: { error?: string } = await res.json().catch(() => ({}))
        // If submission fails, go back to step 2 with the same claim
        setPhase({ kind: 'step2', claimId: p.claimId, code: p.code })
        console.error('step2 submit failed:', data.error)
        return
      }
      setPhase({ kind: 'done', claimId: p.claimId })
    } catch {
      // restore step2 on network error
      setPhase({ kind: 'step2', claimId: p.claimId, code: (phase as { code: string }).code })
    }
  }

  // ── Copy code ─────────────────────────────────────────────────────────────

  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // ignore clipboard errors
    }
  }

  // ── Done state ────────────────────────────────────────────────────────────

  if (phase.kind === 'done') {
    const pendingUrl = `/host/${phase.claimId}`
    return (
      <FeedbackSheet title="You're signed up" onClose={onClose}>
        <div className="cl-sent">
          <div className="cl-sent-ico"><IcoCheck /></div>
          <h3>You&apos;re signed up</h3>
          <p>
            Your claim on {seriesName} is pending. Post the code when it
            suits you, then add the link from your page. We&apos;ve emailed
            you a sign-in link.
          </p>
          <a href={pendingUrl} className="pri-btn" style={{ textDecoration: 'none', display: 'block' }}>
            Go to your page
          </a>
        </div>
      </FeedbackSheet>
    )
  }

  // ── Step 2: code display ──────────────────────────────────────────────────

  if (phase.kind === 'step2') {
    const { claimId, code } = phase
    return (
      <FeedbackSheet title="Your code" onClose={onClose}>
        <p className="cl-step">Step 2 of 2</p>
        <p className="cl-sub">
          Post it whenever it suits you. Work it into a caption, a story, a bio
          or the venue&apos;s page. It only has to be public, not obvious.
        </p>

        <div className="cl-code-box">
          <span className="cl-code-num" data-t={code}>{code}</span>
          <button
            type="button"
            className="cl-copy-btn"
            onClick={() => copyCode(code)}
            aria-label={copied ? 'Copied' : 'Copy code'}
          >
            {copied
              ? <IcoCheck />
              : <IcoCopy />}
          </button>
        </div>

        <form onSubmit={submitStep2}>
          <label className="cl-label">
            Already posted it?
            <span className="cl-label-opt"> optional, you can add it later</span>
          </label>
          <input
            className="cl-input"
            type="url"
            inputMode="url"
            placeholder="Link to the post or page"
            value={proofUrl}
            onChange={e => setProofUrl(e.target.value)}
          />
          <button type="submit" className="pri-btn pri-btn--mt">
            Finish sign-up
          </button>
        </form>

        <p className="fb-fine">
          Your claim stays pending until we&apos;ve seen the code. Your code
          and this link box are also on your page.
        </p>

        <input type="hidden" value={claimId} />
      </FeedbackSheet>
    )
  }

  // ── Loading / error ───────────────────────────────────────────────────────

  if (phase.kind === 'sending') {
    return (
      <FeedbackSheet title="Claim this mic" onClose={onClose}>
        <p className="cl-sub" style={{ marginTop: 20 }}>Saving…</p>
      </FeedbackSheet>
    )
  }

  if (phase.kind === 'error') {
    return (
      <FeedbackSheet title="Claim this mic" onClose={onClose}>
        <p className="cl-sub" style={{ marginTop: 20, color: 'var(--muted)' }}>
          {phase.message}
        </p>
        <button
          type="button"
          className="pri-btn pri-btn--mt"
          onClick={() => setPhase({ kind: 'step1' })}
        >
          Try again
        </button>
      </FeedbackSheet>
    )
  }

  // ── Step 1 ────────────────────────────────────────────────────────────────

  return (
    <FeedbackSheet title="Claim this mic" onClose={onClose}>
      <p className="cl-step">Step 1 of 2</p>
      <p className="cl-sub">
        For {seriesName}. Once you&apos;re confirmed, you can edit it any time.
      </p>

      <form onSubmit={submitStep1}>
        {/* Name */}
        <label className="cl-label" htmlFor="cl-name">Your name</label>
        <input
          id="cl-name"
          className="cl-input"
          type="text"
          autoComplete="name"
          placeholder="Dana R."
          value={name}
          onChange={e => setName(e.target.value)}
          required
        />

        {/* Role */}
        <span className="cl-label">You are the</span>
        <div className="cl-chips" role="group" aria-label="Your role">
          {(['host', 'venue_staff', 'booker'] as Role[]).map(r => (
            <button
              key={r}
              type="button"
              className="cl-chip"
              aria-pressed={role === r ? 'true' : 'false'}
              onClick={() => setRole(r)}
            >
              {r === 'venue_staff' ? 'Venue staff' : r.charAt(0).toUpperCase() + r.slice(1)}
            </button>
          ))}
        </div>

        {/* Email */}
        <label className="cl-label" htmlFor="cl-email">
          Your email
          <span className="cl-hint"> we send your sign-in link here</span>
        </label>
        <input
          id="cl-email"
          className="cl-input"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={e => setEmail(e.target.value)}
          required
        />

        {/* Phone */}
        <label className="cl-label" htmlFor="cl-phone">
          Your phone
          <span className="cl-label-opt"> optional, for texts</span>
        </label>
        <input
          id="cl-phone"
          className="cl-input"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="(602) 555-0100"
          value={phone}
          onChange={e => setPhone(e.target.value)}
        />

        {/* Weekly check-in channel */}
        <span className="cl-label">Weekly check-in by</span>
        <div className="cl-chips" role="group" aria-label="Check-in channel">
          {(['email', ...(smsEnabled ? ['sms', 'both'] : [])] as Channel[]).map(ch => (
            <button
              key={ch}
              type="button"
              className="cl-chip"
              aria-pressed={channel === ch ? 'true' : 'false'}
              onClick={() => setChannel(ch)}
            >
              {ch === 'sms' ? 'Text' : ch.charAt(0).toUpperCase() + ch.slice(1)}
            </button>
          ))}
        </div>

        {/* Proof method */}
        <span className="cl-label">Prove it&apos;s yours</span>
        <div className="cl-methods" role="group" aria-label="Verification method">
          <button
            type="button"
            className="cl-method"
            aria-pressed={method === 'code' ? 'true' : 'false'}
            onClick={() => setMethod('code')}
          >
            <span className="cl-method-ico"><IcoHash /></span>
            <span className="cl-method-body">
              <span className="cl-method-name">Post a code</span>
              <span className="cl-method-desc">
                Put a short code on the mic&apos;s Instagram, Facebook, X,
                Bluesky or website.
              </span>
            </span>
          </button>
          <button
            type="button"
            className="cl-method"
            aria-pressed={method === 'venue_email' ? 'true' : 'false'}
            onClick={() => setMethod('venue_email')}
          >
            <span className="cl-method-ico"><IcoMail /></span>
            <span className="cl-method-body">
              <span className="cl-method-name">Email from the venue</span>
              <span className="cl-method-desc">
                We send a link to an address at the venue&apos;s own website.
              </span>
            </span>
          </button>
        </div>

        <button type="submit" className="pri-btn pri-btn--mt">
          Next
        </button>
      </form>
    </FeedbackSheet>
  )
}
