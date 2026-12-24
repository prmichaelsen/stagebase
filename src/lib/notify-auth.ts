/**
 * @scry.entry
 * id: code.stagebase-notify-auth~3bd69bee
 * kind: code
 * status: active
 * weight: 0.6
 * tags: ["topic:stagebase", "stagebase", "topic:security", "security",
 *        "topic:auth", "auth", "NOTIFY_SECRET", "notify-change",
 *        "bsky-test-post", "fail-closed"]
 * summary: >
 *   The credential check for Stagebase's script-only endpoints
 *   (POST /api/notify-change, POST /api/admin/bsky-test-post). It fails
 *   closed: when the Worker has no NOTIFY_SECRET the request is refused
 *   with 503, and when the Authorization header is missing or wrong it is
 *   refused with 401. Also: NOTIFY_SECRET, shared secret, bearer token,
 *   fail closed, secret unset, optional auth, dev mode skip, admin
 *   endpoint auth, notify subscribers endpoint.
 * rationale: >
 *   Both endpoints used "check only if the secret is set", and production
 *   never had the secret, so anyone could email a listing's reminder
 *   subscribers or publish a Bluesky post (found by stagebase-validator
 *   2026-12-24, lesson.optional-secret-check-leaves-prod-endpoint-open~fad6337e).
 * applies: >
 *   adding a script-only or admin endpoint to Stagebase, reviewing auth on
 *   notify-change, changing how listings.mjs calls the Worker
 * seeded_questions:
 *   - "How do Stagebase's admin endpoints check their credential?"
 *   - "What happens when NOTIFY_SECRET is not set on the Worker?"
 *   - "notify-change 401 503"
 * @scry.entry.end
 */

export type NotifyAuthResult =
  | { ok: true }
  | { ok: false; status: 401 | 503; message: string }

/** Compare two strings without stopping at the first different character. */
function sameString(a: string, b: string): boolean {
  const enc = new TextEncoder()
  const x = enc.encode(a)
  const y = enc.encode(b)
  let diff = x.length ^ y.length
  const n = Math.max(x.length, y.length)
  for (let i = 0; i < n; i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0)
  return diff === 0
}

/**
 * Decide whether a request may use a NOTIFY_SECRET-protected endpoint.
 *
 * - No secret in the Worker's environment: refuse with 503. The endpoint
 *   is not usable until the deploy step that sets the secret is done.
 * - Header missing or not `Bearer <secret>`: refuse with 401.
 *
 * Call this before reading the request body or doing any work.
 */
export function checkNotifySecret(
  secret: string | undefined | null,
  authHeader: string | null,
): NotifyAuthResult {
  if (typeof secret !== 'string' || secret.trim() === '') {
    return { ok: false, status: 503, message: 'Not configured' }
  }
  if (!authHeader || !sameString(authHeader, `Bearer ${secret}`)) {
    return { ok: false, status: 401, message: 'Unauthorized' }
  }
  return { ok: true }
}
