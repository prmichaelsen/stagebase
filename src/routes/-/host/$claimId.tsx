/**
 * Host pending page (screen 4b).
 *
 * Shows after the host signs up:
 *   - Claim status badge (pending / approved / rejected)
 *   - SB-XXXX code display + copy button
 *   - Proof URL input + "Send for review" button
 *   - Venue-email fallback link
 *
 * Server-rendered. No session auth required — anyone with the claim ID can
 * view it. Only the host can submit the proof URL (guarded by the claim ID).
 */

import { createFileRoute } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { useState } from 'react'

// ── Server fn ─────────────────────────────────────────────────────────────────

const getClaimFn = createServerFn({ method: 'GET' })
  .validator((data: { claimId: string }) => data)
  .handler(async ({ data }): Promise<{
    claim: {
      id: string
      series_id: string
      series_name: string
      role: string
      method: string
      code: string | null
      proof_url: string | null
      status: 'pending' | 'approved' | 'rejected'
    } | null
  }> => {
    const env = globalThis.__env__
    if (!env) throw new Error('No env')
    try {
      const row = await env.DB.prepare(`
        SELECT hc.id, hc.series_id, s.name AS series_name,
               hc.role, hc.method, hc.code, hc.proof_url, hc.status
        FROM host_claims hc
        JOIN series s ON s.id = hc.series_id
        WHERE hc.id = ?
      `).bind(data.claimId).first<{
        id: string
        series_id: string
        series_name: string
        role: string
        method: string
        code: string | null
        proof_url: string | null
        status: 'pending' | 'approved' | 'rejected'
      }>()
      return { claim: row ?? null }
    } catch {
      return { claim: null }
    }
  })

// ── Route ─────────────────────────────────────────────────────────────────────

export const Route = createFileRoute('/-/host/$claimId')({
  loader: async ({ params }) => {
    return getClaimFn({ data: { claimId: params.claimId } })
  },
  head: ({ loaderData }) => ({
    meta: [{ title: loaderData?.claim?.series_name ?? 'Your mic · Stagebase' }],
  }),
  component: HostPendingPage,
})

// ── Icons ─────────────────────────────────────────────────────────────────────

function IcoBack() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m15 18-6-6 6-6" />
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

function IcoClock() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
      strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <path d="M12 6v6l4 2" />
    </svg>
  )
}

// ── Component ─────────────────────────────────────────────────────────────────

function HostPendingPage() {
  const { claim } = Route.useLoaderData()
  const [proofUrl, setProofUrl] = useState(claim?.proof_url ?? '')
  const [copied,   setCopied]   = useState(false)
  const [status,   setStatus]   = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')

  if (!claim) {
    return (
      <div className="wrap page-col det-top-pad">
        <a href="/" className="det-404-crumb"><IcoBack /> All events</a>
        <p className="det-404-msg">Claim not found</p>
      </div>
    )
  }

  async function copyCode() {
    if (!claim?.code) return
    try {
      await navigator.clipboard.writeText(claim.code)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch { /* ignore */ }
  }

  async function sendForReview(e: React.FormEvent) {
    e.preventDefault()
    if (!claim || status === 'saving') return
    setStatus('saving')
    try {
      const res = await fetch(`/api/host/claim/${claim.id}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ proof_url: proofUrl.trim() || null }),
      })
      setStatus(res.ok ? 'saved' : 'error')
    } catch {
      setStatus('error')
    }
  }

  const isHosted = claim.status === 'approved'

  return (
    <div className="wrap page-col cl-pending-pg">
      <header className="top">
        <a className="brand mis" data-t="Stagebase" href="/">Stagebase</a>
      </header>

      <nav className="det-crumb">
        <a href={`/-/e/${claim.series_id}`}>
          <IcoBack />Your mic
        </a>
      </nav>

      <h1 className="det-hero" style={{ marginBottom: 0 }}>
        <span className="det-hero-b1" aria-hidden />
        <span className="det-hero-b2" aria-hidden />
        <span style={{ position: 'relative', zIndex: 1, display: 'block' }}>
          {claim.series_name}
        </span>
      </h1>

      <div style={{ paddingTop: 16 }}>
        {isHosted ? (
          <div className="cl-pending-badge">
            <IcoCheck />
            Approved
          </div>
        ) : claim.status === 'rejected' ? (
          <div className="cl-pending-badge" style={{ borderColor: 'var(--muted)', color: 'var(--muted)' }}>
            Not approved
          </div>
        ) : (
          <div className="cl-pending-badge">
            <IcoClock />
            Claim pending
          </div>
        )}

        {claim.status === 'pending' && claim.method === 'code' && claim.code && (
          <>
            <p className="cl-pending-txt">
              Post your code somewhere public, then add the link.
              Once we&apos;ve seen it, you can edit the listing.
            </p>

            <div className="cl-code-box">
              <span className="cl-code-num" data-t={claim.code}>{claim.code}</span>
              <button type="button" className="cl-copy-btn" onClick={copyCode}
                aria-label={copied ? 'Copied' : 'Copy code'}>
                {copied ? <IcoCheck /> : <IcoCopy />}
              </button>
            </div>

            <form onSubmit={sendForReview} style={{ marginTop: 16 }}>
              <label className="cl-label" htmlFor="proof-url">Where did you post it?</label>
              <input
                id="proof-url"
                className="cl-input"
                type="url"
                inputMode="url"
                placeholder="Link to the post or page"
                value={proofUrl}
                onChange={e => setProofUrl(e.target.value)}
              />
              <button
                type="submit"
                className="pri-btn pri-btn--mt"
                disabled={status === 'saving'}
              >
                {status === 'saving' ? 'Saving…'
                  : status === 'saved' ? 'Sent for review'
                  : 'Send for review'}
              </button>
              {status === 'error' && (
                <p className="cl-pending-txt" style={{ marginTop: 8 }}>
                  Something went wrong. Please try again.
                </p>
              )}
            </form>

            <p className="cl-venue-email">
              Prefer email?{' '}
              <a href={`/api/host/venue-email?claim_id=${claim.id}`}>
                Prove it with an address at the venue&apos;s website
              </a>
            </p>
          </>
        )}

        {claim.status === 'pending' && claim.method === 'venue_email' && (
          <p className="cl-pending-txt" style={{ marginTop: 12 }}>
            We&apos;ve sent a verification link to the venue&apos;s email.
            Once verified, your claim will be reviewed.
          </p>
        )}
      </div>
    </div>
  )
}
