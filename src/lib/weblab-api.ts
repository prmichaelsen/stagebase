/// <reference types="@cloudflare/workers-types" />
/**
 * Weblab v2 API handlers for Stagebase.
 *
 * GET /api/weblab/features
 *   Returns the visitor's feature bundle evaluated server-side.
 *   Reads/sets the sb_vid visitor cookie. Used by useWeblab.ts.
 *
 * Anonymous visitor bucketing:
 *   Every visitor gets a persistent sb_vid UUID cookie (HttpOnly, 1 year).
 *   The UUID is their entity ID for feature evaluation (step 5: ramp).
 *
 * Developer overrides:
 *   Use the ?wl= URL parameter to test flags without a secret or login.
 *   See useWeblab.ts for the full ?wl= protocol.
 *   The signed /api/weblab/claim endpoint has been removed; ?wl= replaces it.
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

// handleWeblabClaim (signed override-link endpoint) has been removed.
// Developer overrides are now done client-side via the ?wl= URL parameter.
// See useWeblab.ts for the full ?wl= protocol.
