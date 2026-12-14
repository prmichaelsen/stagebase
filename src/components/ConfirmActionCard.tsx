/**
 * ConfirmActionCard — inline chat card for host confirm-before-write actions.
 *
 * Renders when an assistant message carries an `action` from Ask Stagebase.
 * Phase 1: only confirm_skip is supported.
 *
 * Flow:
 *   1. Card shows: "Skip <series> on <date>?  Add a reason (opt.)  [Confirm] [Cancel]"
 *   2. Confirm → POST /api/host/<series_id>/skip-dates { date, note }
 *   3. Success → "Done — skipped <series> on <date>. <N> subscriber(s).  [Undo]"
 *   4. Undo    → DELETE /api/host/<series_id>/skip-dates/<date>
 *   5. Undo OK → "Undone — back on."
 *
 * Per the design doc: same REST endpoints as the skip-dates page.
 * The session cookie provides host auth; no hostId needed in the request body.
 *
 * Design: design.stagebase-host-chat-skip-flow~d92b0143
 */

import { useState } from 'react'
import type { ChatAction } from '../utils/parse-chat-response'

type State =
  | { phase: 'pending'; note: string }
  | { phase: 'saving' }
  | { phase: 'done'; reminderCount: number }
  | { phase: 'undoing' }
  | { phase: 'undone' }
  | { phase: 'cancelled' }
  | { phase: 'error'; msg: string }

interface Props {
  action: ChatAction
}

export function ConfirmActionCard({ action }: Props) {
  const [state, setState] = useState<State>({ phase: 'pending', note: '' })

  if (action.type !== 'confirm_skip') return null

  const { series_id, series_name, date, date_label } = action

  async function handleConfirm() {
    if (state.phase !== 'pending') return
    const note = state.note
    setState({ phase: 'saving' })
    try {
      const res = await fetch(`/api/host/${series_id}/skip-dates`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date, note }),
      })
      if (!res.ok) {
        const e = await res.json().catch(() => ({})) as { error?: string }
        throw new Error(e.error ?? `HTTP ${res.status}`)
      }
      const data = await res.json() as { reminder_count?: number }
      setState({ phase: 'done', reminderCount: data.reminder_count ?? 0 })
    } catch (e) {
      setState({ phase: 'error', msg: e instanceof Error ? e.message : 'Error' })
    }
  }

  async function handleUndo() {
    setState({ phase: 'undoing' })
    try {
      const res = await fetch(`/api/host/${series_id}/skip-dates/${date}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      })
      if (!res.ok) {
        const e = await res.json().catch(() => ({})) as { error?: string }
        throw new Error(e.error ?? `HTTP ${res.status}`)
      }
      setState({ phase: 'undone' })
    } catch (e) {
      setState({ phase: 'error', msg: e instanceof Error ? e.message : 'Undo failed' })
    }
  }

  // ── Cancelled state ──────────────────────────────────────────────────────
  if (state.phase === 'cancelled') {
    return (
      <div className="cac cac-cancelled">
        Cancelled.
      </div>
    )
  }

  // ── Undone state ─────────────────────────────────────────────────────────
  if (state.phase === 'undone') {
    return (
      <div className="cac cac-done">
        Undone — {series_name} is back on for {date_label}.
      </div>
    )
  }

  // ── Done state (with Undo) ───────────────────────────────────────────────
  if (state.phase === 'done') {
    const { reminderCount } = state
    return (
      <div className="cac cac-done">
        <p className="cac-done-text">
          Done — skipped {series_name} on {date_label}.
          {reminderCount > 0 && (
            <> {reminderCount} {reminderCount === 1 ? 'person' : 'people'} with reminders will get a heads-up.</>
          )}
        </p>
        <button
          type="button"
          className="cac-undo"
          onClick={handleUndo}
          disabled={state.phase !== 'done'}
        >
          Undo
        </button>
      </div>
    )
  }

  // ── Undoing state ────────────────────────────────────────────────────────
  if (state.phase === 'undoing') {
    return (
      <div className="cac cac-done">
        <p className="cac-done-text">Undoing…</p>
      </div>
    )
  }

  // ── Error state ──────────────────────────────────────────────────────────
  if (state.phase === 'error') {
    return (
      <div className="cac cac-error">
        {state.msg}
      </div>
    )
  }

  // ── Pending / saving state (the confirm card) ────────────────────────────
  const saving = state.phase === 'saving'
  const note = state.phase === 'pending' ? state.note : ''

  return (
    <div className="cac">
      <p className="cac-title">Skip {series_name} on {date_label}?</p>

      <label className="cac-label" htmlFor="cac-note">
        Reason <span className="cac-opt">(optional)</span>
      </label>
      <input
        id="cac-note"
        type="text"
        className="cac-input"
        placeholder="e.g. Private event that night."
        value={note}
        onChange={e => {
          if (state.phase === 'pending') {
            setState({ phase: 'pending', note: e.target.value })
          }
        }}
        disabled={saving}
        style={{ fontSize: 16 }}
      />

      <div className="cac-btns">
        <button
          type="button"
          className="cac-btn-confirm"
          onClick={handleConfirm}
          disabled={saving}
        >
          {saving ? 'Skipping…' : 'Confirm'}
        </button>
        <button
          type="button"
          className="cac-btn-cancel"
          onClick={() => setState({ phase: 'cancelled' })}
          disabled={saving}
        >
          Cancel
        </button>
      </div>
    </div>
  )
}
