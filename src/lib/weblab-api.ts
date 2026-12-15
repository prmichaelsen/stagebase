/// <reference types="@cloudflare/workers-types" />
/**
 * Weblab v2 API handlers for Stagebase.
 *
 * GET /api/weblab/features
 *   Returns the visitor's feature bundle evaluated server-side.
 *   Reads/sets the sb_vid visitor cookie. Used by useWeblab.ts.
 *
 * GET /api/weblab/claim
 *   Override-link endpoint. Validates a signed token from the admin CLI,
 *   inserts a D1 entity grant for the visitor's sb_vid, redirects to /.
 *   Sets sb_vid if not present. Requires WEBLAB_OVERRIDE_SECRET.
 *
 * Anonymous visitor bucketing:
 *   Every visitor gets a persistent sb_vid UUID cookie (HttpOnly, 1 year).
 *   The UUID is their entity ID for feature evaluation (step 5: ramp).
 *   Override links (step 4: entity_grant) insert a grant keyed to sb_vid.
 */

import { buildClientBundle, FEATURE_KEYS_FOR_CLIENT } from '../weblab'

// Visitor cookie name and TTL
const SB_VID_COOKIE  = 'sb_vid'
const SB_VID_MAX_AGE = 365 * 24 * 60 * 60  // 1 year in seconds

/** Extract sb_vid from Cookie header, or null if absent. */
export function getVisitorId(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null
  const m = cookieHeader.match(/(?:^|;\s*)sb_vid=([^;]+)/)
  return m ? m[1] : null
}

/** Build the Set-Cookie string for sb_vid. */
function visitorIdCookie(id: string, secure: boolean): string {
  return [
    `${SB_VID_COOKIE}=${id}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SB_VID_MAX_AGE}`,
    secure ? 'Secure' : '',
  ].filter(Boolean).join('; ')
}

/** GET /api/weblab/features — returns client bundle + sets sb_vid cookie */
export async function handleWeblabFeatures(
  request: Request,
  env: { DB: D1Database },
  ctx: ExecutionContext,
): Promise<Response> {
  const cookie = request.headers.get('Cookie')
  let visitorId = getVisitorId(cookie)
  let isNew = false
  if (!visitorId) {
    visitorId = crypto.randomUUID()
    isNew = true
  }

  const bundle = await buildClientBundle(
    env.DB,
    {
      userId: visitorId,
      businessId: null,
      email: null,
      featureKeys: FEATURE_KEYS_FOR_CLIENT,
    },
    ctx,
  )

  const isSecure = request.url.startsWith('https://')
  const h = new Headers({
    'Content-Type': 'application/json',
    'Cache-Control': 'private, no-store',
  })
  if (isNew) {
    h.set('Set-Cookie', visitorIdCookie(visitorId, isSecure))
  }
  return new Response(JSON.stringify(bundle), { status: 200, headers: h })
}

// ---------------------------------------------------------------------------
// Signed override-link support
// ---------------------------------------------------------------------------

/**
 * Verify HMAC-SHA256 signature. Returns true if valid.
 * Input: `key:treatment:exp` signed with WEBLAB_OVERRIDE_SECRET.
 */
async function verifyOverrideSig(
  key: string, treatment: string, exp: string, sig: string, secret: string,
): Promise<boolean> {
  try {
    const enc = new TextEncoder()
    const ck = await crypto.subtle.importKey(
      'raw', enc.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false, ['verify'],
    )
    const data = enc.encode(`${key}:${treatment}:${exp}`)
    const sigBytes = Uint8Array.from(sig.match(/.{1,2}/g)!.map(b => parseInt(b, 16)))
    return crypto.subtle.verify('HMAC', ck, sigBytes, data)
  } catch {
    return false
  }
}

/**
 * GET /api/weblab/claim?key=…&treatment=…&exp=…&sig=…
 *
 * Validates the signed token from `scripts/weblab.ts override link`.
 * Reads/generates the visitor's sb_vid. Inserts an entity grant in D1.
 * Redirects to / with sb_vid cookie set (if new).
 */
export async function handleWeblabClaim(
  request: Request,
  url: URL,
  env: { DB: D1Database; WEBLAB_OVERRIDE_SECRET?: string },
): Promise<Response> {
  const secret = env.WEBLAB_OVERRIDE_SECRET
  if (!secret) {
    return new Response('WEBLAB_OVERRIDE_SECRET not configured', { status: 500 })
  }

  const key       = url.searchParams.get('key') ?? ''
  const treatment = url.searchParams.get('treatment') ?? ''
  const exp       = url.searchParams.get('exp') ?? ''
  const sig       = url.searchParams.get('sig') ?? ''

  if (!key || !treatment || !exp || !sig) {
    return new Response('Bad request: missing params', { status: 400 })
  }

  // Check expiry
  if (Date.now() / 1000 > parseInt(exp, 10)) {
    return new Response('Override link expired', { status: 410 })
  }

  // Verify signature
  const valid = await verifyOverrideSig(key, treatment, exp, sig, secret)
  if (!valid) {
    return new Response('Invalid signature', { status: 403 })
  }

  // Read or generate visitor ID
  const cookie = request.headers.get('Cookie')
  let visitorId = getVisitorId(cookie)
  let isNew = false
  if (!visitorId) {
    visitorId = crypto.randomUUID()
    isNew = true
  }

  // Insert entity grant (upsert: if exists, update treatment)
  const grantId = crypto.randomUUID()
  try {
    await env.DB.prepare(
      `INSERT INTO weblab_entity_grants
         (id, feature_key, entity_type, entity_id, treatment, created_by, created_at)
       VALUES (?, ?, 'user', ?, ?, 'override-link', datetime('now'))
       ON CONFLICT (feature_key, entity_type, entity_id) WHERE revoked_at IS NULL
       DO UPDATE SET treatment = excluded.treatment, created_at = excluded.created_at`,
    ).bind(grantId, key, visitorId, treatment).run()
  } catch (err) {
    console.error('[weblab/claim] D1 error:', err)
    return new Response('Internal error', { status: 500 })
  }

  const isSecure = request.url.startsWith('https://')
  const h = new Headers({ Location: '/' })
  h.set('Cache-Control', 'no-store')
  if (isNew) {
    h.set('Set-Cookie', visitorIdCookie(visitorId, isSecure))
  }
  return new Response(null, { status: 302, headers: h })
}
