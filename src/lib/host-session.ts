/**
 * Host session management — STUB for host-build-d.
 *
 * B (host sign-in + claiming) owns the real implementation.
 * This file exposes the same interface so D can compile
 * before B lands. B replaces the insides; the exports stay.
 */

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

/** Returns the signed-in host from session cookie, or null. */
export async function requireHost(
  request: Request,
  db: D1Database,
): Promise<Host | null> {
  void request; void db
  // Stub — B replaces this.
  return null
}

/** True if the host has an approved claim on the given series. */
export async function hostCanEdit(
  host: Host,
  seriesId: string,
  db: D1Database,
): Promise<boolean> {
  void seriesId; void db
  // Stub — B replaces this.
  return false
}
