/**
 * @scry.entry
 * id: code.stagebase-listings-notify~ea658dde
 * kind: code
 * status: active
 * weight: 0.6
 * tags: ["topic:stagebase", "stagebase", "topic:listings", "listings",
 *        "topic:notifications", "notifications", "notify-change",
 *        "record-check", "NOTIFY_SECRET", "reminder-subscribers"]
 * summary: >
 *   Helpers for the notices scripts/listings.mjs sends to a listing's
 *   reminder subscribers. verdictNotice decides whether a recorded check
 *   is a real change of verdict (previous listing_checks verdict against
 *   the new one) and builds the public message from --source-note, never
 *   from --source-text. sendNotifyChange POSTs to /api/notify-change with
 *   the NOTIFY_SECRET bearer header and reports whether a notice went out.
 *   Also: record-check notify, unverified re-record, status has changed
 *   email, change notice, source note vs source text, notify secret,
 *   STAGEBASE_API_URL, subscriber notice.
 * rationale: >
 *   record-check compared the new verdict with the series lifecycle status,
 *   which never match, so every unverified check emailed subscribers "status
 *   has changed" with the validator's internal evidence text (reported by
 *   stagebase-validator 2026-12-24, unit N2,
 *   lesson.optional-secret-check-leaves-prod-endpoint-open~fad6337e).
 * applies: >
 *   changing when listings.mjs notifies subscribers, adding a command that
 *   notifies, debugging a missing or unexpected change notice
 * seeded_questions:
 *   - "When does record-check notify reminder subscribers?"
 *   - "Why did listings.mjs not send a notice?"
 *   - "listings.mjs notice field not sent NOTIFY_SECRET"
 * @scry.entry.end
 */

const NOTICE_TEXT = {
  cancelled: 'This event has been cancelled',
  unverified: 'This event status is now unverified — please check the source for the latest info',
}

/**
 * Decide whether a newly recorded verdict is a change subscribers should
 * hear about.
 *
 * @param previousVerdict  the series' last listing_checks.new_status before
 *                         this check, or null when it has never been checked
 *                         (treated as 'unverified')
 * @param newVerdict       the verdict being recorded
 * @param sourceNote       the public --source-note of this check, if any
 * @returns null (no notice) or { change, note }. `note` is the public source
 *          note or null. The internal --source-text is never part of it.
 */
export function verdictNotice({ previousVerdict, newVerdict, sourceNote = null }) {
  const previous = previousVerdict || 'unverified'
  if (newVerdict === previous) return null
  const change = NOTICE_TEXT[newVerdict]
  if (!change) return null  // confirmed and likely are not announced
  const note = typeof sourceNote === 'string' && sourceNote.trim() !== '' ? sourceNote.trim() : null
  return { change, note }
}

function isLoopback(apiUrl) {
  try { return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(apiUrl).hostname) } catch { return false }
}

/**
 * POST one change notice to the Worker. Never throws: a notice is
 * best-effort and must not undo the write that came before it.
 *
 * On a --local run nothing is sent, unless apiUrl points at this machine
 * (the integration tests run a capture server there).
 *
 * @returns {{ sent: boolean, reason?: string, status?: number }}
 */
export async function sendNotifyChange({
  apiUrl, secret, local = false, payload, fetchImpl = fetch, log = console.error,
}) {
  if (local && !isLoopback(apiUrl)) return { sent: false, reason: 'local run' }
  if (!secret) {
    log(
      '[notify-change] NOT SENT: NOTIFY_SECRET is not set, so reminder subscribers were not told.\n' +
      '  Run the script with the secret in its environment, for example:\n' +
      '  reflect secret exec ... NOTIFY_SECRET=stagebase-notify.secret -- node scripts/listings.mjs ...'
    )
    return { sent: false, reason: 'NOTIFY_SECRET is not set' }
  }
  try {
    const res = await fetchImpl(`${apiUrl}/api/notify-change`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${secret}` },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20_000),
    })
    if (!res.ok) {
      log(`[notify-change] NOT SENT: HTTP ${res.status}`)
      return { sent: false, reason: `HTTP ${res.status}`, status: res.status }
    }
    return { sent: true, status: res.status }
  } catch (e) {
    log(`[notify-change] NOT SENT: fetch failed: ${e.message}`)
    return { sent: false, reason: `fetch failed: ${e.message}` }
  }
}
