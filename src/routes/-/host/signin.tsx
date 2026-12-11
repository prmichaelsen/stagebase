/**
 * Host sign-in landing page.
 *
 * URL: /host/signin?token=<uuid>
 *
 * The one-time token is validated server-side. On success, a session
 * cookie is set and the host is redirected to their claim page.
 * On failure, a friendly error is shown.
 *
 * This page is statically rendered as a redirect shim — the real work
 * happens in the API handler at GET /api/host/signin/:token.
 */

import { createFileRoute } from '@tanstack/react-router'

// ── Route ─────────────────────────────────────────────────────────────────────

export const Route = createFileRoute('/-/host/signin')({
  validateSearch: (search: Record<string, unknown>) => ({
    token: typeof search.token === 'string' ? search.token : '',
  }),
  loader: async ({ location }) => {
    const token = (location.search as { token?: string }).token ?? ''
    if (!token) return { ok: false, claimId: null, error: 'Missing sign-in token.' }
    // Delegate to the API route which can set cookies and redirect
    return { ok: false, claimId: null, error: null, redirect: `/api/host/signin/${token}` }
  },
  head: () => ({ meta: [{ title: 'Sign in · Stagebase' }] }),
  component: HostSignInPage,
})

// ── Component ─────────────────────────────────────────────────────────────────

function HostSignInPage() {
  const data = Route.useLoaderData()

  // If we have a redirect target, bounce the browser there
  if ('redirect' in data && data.redirect) {
    if (typeof window !== 'undefined') {
      window.location.replace(data.redirect as string)
    }
    return (
      <div className="wrap det-top-pad" style={{ textAlign: 'center', paddingTop: 60 }}>
        <p style={{ color: 'var(--muted)' }}>Signing you in…</p>
      </div>
    )
  }

  if (!data.ok) {
    return (
      <div className="wrap det-top-pad">
        <a href="/" style={{ display: 'flex', alignItems: 'center', gap: 4, fontWeight: 800,
          textTransform: 'uppercase', fontSize: 14, letterSpacing: 1, textDecoration: 'none',
          color: 'var(--text)' }}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
            strokeLinecap="round" aria-hidden="true" width="20" height="20">
            <path d="m15 18-6-6 6-6" />
          </svg>
          All events
        </a>
        <p style={{ marginTop: 32, fontFamily: 'var(--font-display)', fontSize: 24,
          textTransform: 'uppercase' }}>
          {data.error ?? 'Sign-in link not valid'}
        </p>
        <p style={{ marginTop: 12, color: 'var(--muted)' }}>
          Request a new sign-in link from{' '}
          <a href="mailto:hi@stagebase.app" style={{ color: 'var(--ink1)' }}>
            hi@stagebase.app
          </a>
        </p>
      </div>
    )
  }

  if (data.claimId) {
    if (typeof window !== 'undefined') window.location.replace(`/-/host/${data.claimId}`)
  }

  return (
    <div className="wrap det-top-pad" style={{ textAlign: 'center', paddingTop: 60 }}>
      <p style={{ color: 'var(--muted)' }}>Signing you in…</p>
    </div>
  )
}
