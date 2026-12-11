/**
 * Host session management for Stagebase.
 *
 * Implements one-time-link sign-in and session cookies.
 * Sessions are stored in D1 (host_session_tokens).
 *
 * Cookie: __Host-sb-host (SameSite=Lax, HttpOnly, Secure)
 * Session TTL: 30 days
 * Sign-in link TTL: 1 hour
 */

// ── Types ─────────────────────────────────────────────────────────────────────

export interface Host {
  id: string
  name: string
  email: string
  phone: string | null
  created_at: number
}

export interface HostClaim {
  id: string
  host_id: string
  series_id: string
  role: 'host' | 'venue_staff' | 'booker'
  method: 'code' | 'venue_email'
  code: string | null
  proof_url: string | null
  status: 'pending' | 'approved' | 'rejected'
  created_at: number
  decided_at: number | null
}

// ── Constants ─────────────────────────────────────────────────────────────────

const COOKIE_NAME = '__Host-sb-host'
const SESSION_TTL_S = 30 * 24 * 60 * 60       // 30 days
const SIGNIN_LINK_TTL_S = 60 * 60              // 1 hour

// ── UUID (crypto) ─────────────────────────────────────────────────────────────

function uuid(): string {
  return crypto.randomUUID()
}

// ── Token generation ──────────────────────────────────────────────────────────

/**
 * Create a one-time sign-in token for the given host.
 * Returns the token id (used as the opaque link token).
 */
export async function createSigninToken(
  db: D1Database,
  hostId: string,
): Promise<string> {
  const id = uuid()
  const expiresAt = Math.floor(Date.now() / 1000) + SIGNIN_LINK_TTL_S
  await db.prepare(`
    INSERT INTO host_session_tokens (id, host_id, kind, expires_at)
    VALUES (?, ?, 'signin', ?)
  `).bind(id, hostId, expiresAt).run()
  return id
}

/**
 * Redeem a sign-in token: validate it, mark it used, create a session token,
 * and return { sessionToken, host }.
 * Returns null if the token is invalid, expired, or already used.
 */
export async function redeemSigninToken(
  db: D1Database,
  token: string,
): Promise<{ sessionToken: string; host: Host } | null> {
  const now = Math.floor(Date.now() / 1000)
  const row = await db.prepare(`
    SELECT t.id, t.host_id, t.expires_at, t.used_at,
           h.id AS h_id, h.name, h.email, h.phone, h.created_at
    FROM host_session_tokens t
    JOIN hosts h ON h.id = t.host_id
    WHERE t.id = ? AND t.kind = 'signin'
  `).bind(token).first<{
    id: string
    host_id: string
    expires_at: number
    used_at: number | null
    h_id: string
    name: string
    email: string
    phone: string | null
    created_at: number
  }>()

  if (!row) return null
  if (row.used_at !== null) return null
  if (row.expires_at < now) return null

  // Mark signin token used
  await db.prepare(`
    UPDATE host_session_tokens SET used_at = ? WHERE id = ?
  `).bind(now, token).run()

  // Create session token
  const sessionId = uuid()
  const sessionExpires = now + SESSION_TTL_S
  await db.prepare(`
    INSERT INTO host_session_tokens (id, host_id, kind, expires_at)
    VALUES (?, ?, 'session', ?)
  `).bind(sessionId, row.host_id, sessionExpires).run()

  return {
    sessionToken: sessionId,
    host: {
      id: row.h_id,
      name: row.name,
      email: row.email,
      phone: row.phone,
      created_at: row.created_at,
    },
  }
}

/**
 * Build a Set-Cookie header value for a session token.
 */
export function sessionCookieHeader(token: string, maxAgeSec: number): string {
  return `${COOKIE_NAME}=${token}; Max-Age=${maxAgeSec}; Path=/; HttpOnly; Secure; SameSite=Lax`
}

/**
 * Build a cookie-clearing header value.
 */
export function clearSessionCookieHeader(): string {
  return `${COOKIE_NAME}=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax`
}

/**
 * Extract the session cookie value from a Request.
 */
function extractSessionCookie(request: Request): string | null {
  const cookieHeader = request.headers.get('Cookie') ?? ''
  for (const part of cookieHeader.split(';')) {
    const [name, ...rest] = part.trim().split('=')
    if (name.trim() === COOKIE_NAME) return rest.join('=').trim()
  }
  return null
}

/**
 * Validate a session cookie and return the authenticated host, or null.
 */
export async function requireHost(
  request: Request,
  db: D1Database,
): Promise<Host | null> {
  const token = extractSessionCookie(request)
  if (!token) return null

  const now = Math.floor(Date.now() / 1000)
  const row = await db.prepare(`
    SELECT t.expires_at, t.used_at,
           h.id, h.name, h.email, h.phone, h.created_at
    FROM host_session_tokens t
    JOIN hosts h ON h.id = t.host_id
    WHERE t.id = ? AND t.kind = 'session'
  `).bind(token).first<{
    expires_at: number
    used_at: number | null
    id: string
    name: string
    email: string
    phone: string | null
    created_at: number
  }>()

  if (!row) return null
  if (row.expires_at < now) return null

  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    created_at: row.created_at,
  }
}

/**
 * Returns true if the host has an approved claim on the given series.
 */
export async function hostCanEdit(
  host: Host,
  seriesId: string,
  db: D1Database,
): Promise<boolean> {
  const row = await db.prepare(`
    SELECT 1 FROM host_claims
    WHERE host_id = ? AND series_id = ? AND status = 'approved'
    LIMIT 1
  `).bind(host.id, seriesId).first()
  return row !== null
}

export { SESSION_TTL_S, SIGNIN_LINK_TTL_S }
