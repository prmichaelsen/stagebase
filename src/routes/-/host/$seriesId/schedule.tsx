/**
 * /host/$seriesId/schedule
 *
 * Schedule editor page for the signed-in host's mic.
 *
 * Auth: validated client-side via GET /api/host/me (same pattern as
 * /host/index.tsx). createServerFn handlers in this stack cannot read
 * the incoming request's cookies, so auth and mutations go through the
 * API handler directly.
 *
 * Mock: screens 5, 5b, 5c (cadence.png).
 */

import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState, useEffect } from 'react'
import { getHostScheduleFn } from '~/lib/host-schedule'
import { ScheduleEditor } from '~/components/ScheduleEditor'
import { IcoBack, IcoCal } from '~/components/icons'
import type { ScheduleRule } from '~/lib/schedule'

// ── Route ─────────────────────────────────────────────────────────────────────

export const Route = createFileRoute('/-/host/$seriesId/schedule')({
  loader: async ({ params }) => getHostScheduleFn({ data: { seriesId: params.seriesId } }),
  head: () => ({ meta: [{ title: 'Schedule · Stagebase' }] }),
  component: HostSchedulePage,
})

// ── Component ─────────────────────────────────────────────────────────────────

function HostSchedulePage() {
  const schedData = Route.useLoaderData()
  const { seriesId } = Route.useParams()
  const navigate = useNavigate()

  // Auth state — resolved client-side from /api/host/me
  const [authLoading, setAuthLoading] = useState(true)
  const [hostName,    setHostName]    = useState<string | null>(null)

  const [saving, setSaving] = useState(false)
  const [saved,  setSaved]  = useState(false)
  const [err,    setErr]    = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/host/me', { credentials: 'same-origin' })
      .then(async res => {
        if (res.status === 401) {
          void navigate({ to: '/-/host/signin' as never,
            search: { next: `/-/host/${seriesId}/schedule` } as never })
          return
        }
        if (res.ok) {
          const me = await res.json() as { name: string }
          setHostName(me.name)
        }
      })
      .catch(() => { /* network error — show form anyway */ })
      .finally(() => setAuthLoading(false))
  }, [navigate, seriesId])

  if (!schedData) {
    return (
      <div className="wrap page-col hc-404">
        <p>Mic not found.</p>
      </div>
    )
  }

  if (authLoading) {
    return (
      <div className="wrap page-col hc-auth">
        <p style={{ color: 'var(--muted)' }}>Loading…</p>
      </div>
    )
  }

  if (!hostName) {
    return (
      <div className="wrap page-col hc-auth">
        <p className="hc-auth-msg">Sign in to manage your mic.</p>
        <a href={`/-/host/signin?next=/-/host/${seriesId}/schedule`}
          className="pri-btn">Sign in</a>
      </div>
    )
  }

  async function handleSave(rule: ScheduleRule) {
    setSaving(true)
    setErr(null)
    try {
      const res = await fetch(`/api/host/${seriesId}/schedule`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rule }),
      })
      if (res.status === 401) {
        void navigate({ to: '/-/host/signin' as never,
          search: { next: `/-/host/${seriesId}/schedule` } as never })
        return
      }
      if (!res.ok) {
        const e = await res.json().catch(() => ({})) as { error?: string }
        throw new Error(e.error ?? `HTTP ${res.status}`)
      }
      setSaved(true)
      setTimeout(() => setSaved(false), 2500)
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Save failed.')
    } finally {
      setSaving(false)
    }
  }

  const series = schedData.series

  return (
    <>
      {/* Top nav */}
      <div className="hc-top">
        <button
          className="ib"
          aria-label="Back"
          onClick={() => void navigate({ to: '/-/e/$seriesId', params: { seriesId } })}
        >
          <IcoBack />
        </button>
        <span>Your mic · schedule</span>
      </div>

      <div className="wrap page-col">
        <h1 className="hc-title">{series.name}</h1>

        {saved && (
          <div className="hc-saved" role="status">Schedule saved.</div>
        )}
        {err && (
          <div className="hc-err" role="alert">{err}</div>
        )}

        <ScheduleEditor
          initial={schedData.rule}
          onSave={handleSave}
          saving={saving}
        />

        {/* Skip dates link */}
        <button
          type="button"
          className="hc-way"
          onClick={() => void navigate({ to: '/-/host/$seriesId/skip-dates', params: { seriesId } })}
        >
          <IcoCal />
          <div>
            <b>Skip dates</b>
            <span>Take a night off any time, as far ahead as you like.</span>
          </div>
        </button>

        {/* Mark ended */}
        <p className="hc-fine" style={{ marginBottom: 24 }}>
          Need to end the mic for good?{' '}
          <MarkEndedControl
            seriesId={seriesId}
            seriesName={series.name}
            onEnd={() => void navigate({ to: '/-/e/$seriesId', params: { seriesId } })}
            onUnauthorized={() => void navigate({ to: '/-/host/signin' as never,
              search: { next: `/-/host/${seriesId}/schedule` } as never })}
          />
        </p>
      </div>
    </>
  )
}

// ── Mark ended inline control ─────────────────────────────────────────────────

function MarkEndedControl({
  seriesId,
  seriesName,
  onEnd,
  onUnauthorized,
}: {
  seriesId: string
  seriesName: string
  onEnd: () => void
  onUnauthorized: () => void
}) {
  const [open,   setOpen]   = useState(false)
  const [note,   setNote]   = useState('')
  const [saving, setSaving] = useState(false)
  const [err,    setErr]    = useState<string | null>(null)

  async function handleEnd() {
    setSaving(true)
    setErr(null)
    try {
      const res = await fetch(`/api/host/${seriesId}/end`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note }),
      })
      if (res.status === 401) { onUnauthorized(); return }
      if (!res.ok) {
        const e = await res.json().catch(() => ({})) as { error?: string }
        throw new Error(e.error ?? `HTTP ${res.status}`)
      }
      onEnd()
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Error ending series.')
      setSaving(false)
    }
  }

  if (!open) {
    return (
      <button type="button" className="hc-link" onClick={() => setOpen(true)}>
        <b>Mark it ended</b>
      </button>
    )
  }

  return (
    <div className="hc-ended-confirm">
      <p>End <strong>{seriesName}</strong>? This notifies everyone with reminders.</p>
      <label className="hc-lab" htmlFor="end-note">
        Note to attendees<small> optional</small>
      </label>
      <textarea
        id="end-note"
        value={note}
        onChange={e => setNote(e.target.value)}
        rows={2}
        style={{ fontSize: 16, width: '100%' }}
      />
      {err && <p className="hc-err">{err}</p>}
      <div className="hc-ended-btns">
        <button
          type="button"
          className="pri-btn"
          onClick={handleEnd}
          disabled={saving}
        >
          {saving ? 'Ending…' : 'Yes, end the mic'}
        </button>
        <button
          type="button"
          className="ghost-btn"
          onClick={() => setOpen(false)}
          disabled={saving}
        >
          Cancel
        </button>
      </div>
    </div>
  )
}
