/**
 * wl-cookie — parse the sb_wl weblab override cookie.
 *
 * Visiting any page with ?wl=flag:T1 stores { flag: 'T1' } in the sb_wl
 * cookie (see useWeblab.ts). The client hook reads it from document.cookie;
 * server gates (POST /api/drive-times) read it from the Cookie header. One
 * parser keeps both sides agreeing on what a visitor has overridden.
 *
 * Pure: no DOM, no D1. Safe to import from client and Worker code.
 */

export const WL_OVERRIDE_COOKIE = 'sb_wl'

/** Cookie string (document.cookie or a Cookie header) → { flag: treatment }. */
export function parseWlCookie(cookie: string | null | undefined): Record<string, string> {
  if (!cookie) return {}
  const m = cookie.match(/(?:^|;\s*)sb_wl=([^;]+)/)
  if (!m) return {}
  try {
    const parsed = JSON.parse(decodeURIComponent(m[1])) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const out: Record<string, string> = {}
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'string') out[k] = v
    }
    return out
  } catch {
    return {}
  }
}
