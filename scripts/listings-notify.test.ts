/**
 * Integration tests: when `listings.mjs record-check` notifies a listing's
 * reminder subscribers.
 *
 * Runs the real script against local D1. A capture server on 127.0.0.1
 * stands in for the Worker's POST /api/notify-change, so each test can
 * count the calls and read what was sent. Nothing reaches stagebase.app.
 *
 * The rule under test (stagebase-validator request N2, 2026-12-24): notify
 * only when the verdict changes, comparing the new verdict with the last
 * listing_checks verdict, and send the public --source-note, never the
 * internal --source-text.
 */

import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, beforeEach, describe, it, expect } from 'vitest'
import { d1Exec, d1Query, ensureLocalSchema, runListingsArgs } from './lib/local-d1'

const VENUE = 'v_test_notify_k7m'
const SERIES = 's_test_notify_k7m'
const SOURCE_TEXT = 'INTERNAL EVIDENCE: venue page returned 403; searched three leads; nothing dated'
const SOURCE_NOTE = 'The venue page no longer lists this night. Checked Dec 24.'
const SECRET = 'test-notify-secret'

type Captured = { path: string; auth: string | undefined; body: Record<string, unknown> }
let captured: Captured[] = []
let server: Server
let apiUrl = ''

beforeAll(async () => {
  await ensureLocalSchema()
  server = createServer((req, res) => {
    let raw = ''
    req.on('data', c => { raw += c })
    req.on('end', () => {
      captured.push({ path: req.url ?? '', auth: req.headers.authorization, body: JSON.parse(raw || '{}') })
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end('{"ok":true}')
    })
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  apiUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  await d1Exec(
    `INSERT OR REPLACE INTO venues (id, name, city, source_url) ` +
    `VALUES ('${VENUE}', 'Test Notify Venue', 'Phoenix', 'https://example.com')`,
  )
}, 300_000)

afterAll(async () => {
  await new Promise<void>(resolve => server.close(() => resolve()))
  await d1Exec(`DELETE FROM listing_checks WHERE series_id = '${SERIES}'`)
  await d1Exec(`DELETE FROM series WHERE id = '${SERIES}'`)
  await d1Exec(`DELETE FROM venues WHERE id = '${VENUE}'`)
})

/** Reset the series to active with one earlier check (or none). */
async function seed(previousVerdict: string | null) {
  captured = []
  await d1Exec(`DELETE FROM listing_checks WHERE series_id = '${SERIES}'`)
  await d1Exec(
    `INSERT OR REPLACE INTO series ` +
    `(id, venue_id, name, category, tags, rrule, start_time, status, source_url) ` +
    `VALUES ('${SERIES}', '${VENUE}', 'Test Notify Mic', 'music_mic', '[]', ` +
    `'FREQ=WEEKLY;BYDAY=WE', '19:00', 'active', 'https://example.com/mic')`,
  )
  if (previousVerdict) {
    await d1Exec(
      `INSERT INTO listing_checks (id, series_id, old_status, new_status, source_url, source_text, checked_by, checked_at) ` +
      `VALUES ('chk_test_notify_prev', '${SERIES}', 'active', '${previousVerdict}', ` +
      `'https://example.com/mic', 'earlier check', 'test', unixepoch() - 86400)`,
    )
  }
}

async function recordCheck(status: string, opts: { note?: boolean; secret?: string | null } = {}) {
  const args = [
    'record-check', '--id', SERIES, '--status', status,
    '--source-url', 'https://example.com/mic', '--source-text', SOURCE_TEXT,
  ]
  if (opts.note !== false) args.push('--source-note', SOURCE_NOTE)
  const env: Record<string, string> = { STAGEBASE_API_URL: apiUrl, NOTIFY_SECRET: SECRET }
  if (opts.secret === null) env.NOTIFY_SECRET = ''
  return JSON.parse(await runListingsArgs(args, env))
}

// Each test makes several wrangler calls of 5 to 10 s each, so the 60 s
// default is too tight on a busy machine.
describe('listings.mjs record-check: subscriber notices', { timeout: 240_000 }, () => {
  beforeEach(() => { captured = [] })

  it('last verdict unverified, new check unverified: no call to /api/notify-change', async () => {
    await seed('unverified')
    const out = await recordCheck('unverified')
    expect(out.recorded).toBe(true)
    expect(out.old_status).toBe('active')          // lifecycle status, unchanged meaning
    expect(out.previous_verdict).toBe('unverified')
    expect(out.notice.sent).toBe(false)
    expect(captured).toHaveLength(0)
    // The check itself was still written.
    const rows = await d1Query(`SELECT COUNT(*) AS n FROM listing_checks WHERE series_id = '${SERIES}'`)
    expect(rows[0].n).toBe(2)
  })

  it('never checked, new check unverified: no call', async () => {
    await seed(null)
    const out = await recordCheck('unverified')
    expect(out.previous_verdict).toBe('unverified')
    expect(captured).toHaveLength(0)
  })

  it('an invalidated confirmed check is not the previous verdict: unverified after it sends nothing', async () => {
    // Valid unverified check a day ago, then a newer confirmed check that was
    // invalidated (its source did not hold up). The listing's verdict is still
    // unverified, as `list` reports it, so a new unverified check is no change.
    await seed('unverified')
    await d1Exec(
      `INSERT INTO listing_checks (id, series_id, old_status, new_status, source_url, source_text, ` +
      `checked_by, checked_at, invalid_reason) VALUES ('chk_test_notify_invalid', '${SERIES}', 'active', ` +
      `'confirmed', 'https://example.com/mic', 'bad source', 'test', unixepoch() - 3600, 'url did not resolve')`,
    )
    const out = await recordCheck('unverified')
    expect(out.previous_verdict).toBe('unverified')
    expect(out.notice.sent).toBe(false)
    expect(captured).toHaveLength(0)
  })

  it('last verdict confirmed, new check unverified: one call, note is the source note, not the source text', async () => {
    await seed('confirmed')
    const out = await recordCheck('unverified')
    expect(out.previous_verdict).toBe('confirmed')
    expect(out.notice).toEqual({ sent: true, status: 200 })
    expect(captured).toHaveLength(1)
    const call = captured[0]
    expect(call.path).toBe('/api/notify-change')
    expect(call.auth).toBe(`Bearer ${SECRET}`)
    expect(call.body.series_id).toBe(SERIES)
    expect(call.body.note).toBe(SOURCE_NOTE)
    expect(String(call.body.change)).toContain('now unverified')
    expect(JSON.stringify(call.body)).not.toContain('INTERNAL EVIDENCE')
  })

  it('a second unverified check right after the drop sends nothing more', async () => {
    const out = await recordCheck('unverified')   // previous is now the unverified check above
    expect(out.previous_verdict).toBe('unverified')
    expect(captured).toHaveLength(0)
  })

  it('last verdict likely, new check unverified with no source note: one call with a null note', async () => {
    await seed('likely')
    await recordCheck('unverified', { note: false })
    expect(captured).toHaveLength(1)
    expect(captured[0].body.note).toBeNull()
    expect(JSON.stringify(captured[0].body)).not.toContain('INTERNAL EVIDENCE')
  })

  it('a real cancellation notifies once, with the secret', async () => {
    await seed('confirmed')
    const out = await recordCheck('cancelled')
    expect(out.notice.sent).toBe(true)
    expect(captured).toHaveLength(1)
    expect(captured[0].auth).toBe(`Bearer ${SECRET}`)
    expect(captured[0].body.change).toBe('This event has been cancelled')
    expect(captured[0].body.note).toBe(SOURCE_NOTE)
  })

  it('a confirmed re-check of a confirmed listing sends nothing', async () => {
    await seed('confirmed')
    await recordCheck('confirmed')
    expect(captured).toHaveLength(0)
  })

  it('without NOTIFY_SECRET the check is recorded, nothing is sent, and the output says so', async () => {
    await seed('confirmed')
    const out = await recordCheck('unverified', { secret: null })
    expect(out.recorded).toBe(true)
    expect(out.notice).toEqual({ sent: false, reason: 'NOTIFY_SECRET is not set' })
    expect(captured).toHaveLength(0)
  })
})
