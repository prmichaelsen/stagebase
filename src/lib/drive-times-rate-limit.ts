// Per-IP rate limit for POST /api/drive-times, on fixed windows.
//
// The counter key carries the window number (floor(epoch / window)), so
// the count starts over at every window boundary no matter how busy the
// IP is. The key's expiration is an absolute time just past the window's
// end; it is the same on every write in a window, so it never extends.
//
// The handler calls this only for requests that will call Mapbox. A
// request answered entirely from the server cache does not count.
//
// KV is eventually consistent (edge reads can lag ~60s), so this is a
// soft limit: concurrent requests can read the same count.

export interface RateLimitKV {
  get(key: string): Promise<string | null>
  put(key: string, value: string, opts: { expiration: number }): Promise<void>
}

// KV rejects an expiration less than 60s in the future.
const KV_MIN_EXPIRY_S = 60

export function rateLimitWindow(nowSec: number, windowSec: number): number {
  return Math.floor(nowSec / windowSec)
}

export function rateLimitKey(prefix: string, ip: string, nowSec: number, windowSec: number): string {
  return `${prefix}${ip}:${rateLimitWindow(nowSec, windowSec)}`
}

/** Absolute expiry (epoch seconds): window end plus KV's 60s minimum. */
export function rateLimitExpiration(nowSec: number, windowSec: number): number {
  return (rateLimitWindow(nowSec, windowSec) + 1) * windowSec + KV_MIN_EXPIRY_S
}

/**
 * Counts one request against the IP's current window.
 * Returns false (and writes nothing) when the window is already full.
 */
export async function takeRateLimitSlot(
  kv: RateLimitKV,
  opts: { prefix: string; ip: string; limit: number; windowSec: number; nowSec: number },
): Promise<boolean> {
  const { prefix, ip, limit, windowSec, nowSec } = opts
  const key = rateLimitKey(prefix, ip, nowSec, windowSec)
  const val = await kv.get(key)
  const count = val ? parseInt(val, 10) || 0 : 0
  if (count >= limit) return false
  await kv.put(key, String(count + 1), { expiration: rateLimitExpiration(nowSec, windowSec) })
  return true
}
