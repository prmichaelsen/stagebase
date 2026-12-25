/**
 * Integration test: a series' latest valid listing check sets the status of
 * its future generator/crawler events, in record-check, reapply-verdicts and
 * the nightly cron (stagebase-validator request, 2026-12-25: The Chill Room
 * stayed 'likely' after two later 'unverified' checks).
 *
 * record-check runs as the real script against local D1; the cron runs as
 * runCron() against the same local D1 through wrangler's platform proxy.
 */

import { afterAll, beforeAll, beforeEach, describe, it, expect } from 'vitest'
import { getPlatformProxy } from 'wrangler'
import { runCron } from '../src/cron-handler'
import { d1Exec, d1Query, ensureLocalSchema, runListingsArgs } from './lib/local-d1'

const VENUE = 'v_test_latest_q4p'
const SERIES = 's_test_latest_q4p'
const URL = 'https://example.com/latest'

async function cron() {
  const proxy = await getPlatformProxy<Env>()
  try {
    await runCron(proxy.env)
  } finally {
    await proxy.dispose()
  }
}

async function addCheck(id: string, verdict: string, ageDays: number, invalid: string | null = null) {
  await d1Exec(
    `INSERT INTO listing_checks (id, series_id, new_status, source_url, checked_by, checked_at, invalid_reason) ` +
    `VALUES ('${id}', '${SERIES}', '${verdict}', '${URL}', 'test', unixepoch() - ${ageDays * 86400}, ` +
    `${invalid ? `'${invalid}'` : 'NULL'})`,
  )
}

/** Future events: two from the generator, one crawler, one hand-seeded. */
async function seedEvents(status: string) {
  for (const [id, date, source] of [
    ['evt_latest_g1', '2099-03-04', 'generator'],
    ['evt_latest_g2', '2099-03-11', 'generator'],
    ['evt_latest_cr', '2099-03-18', 'crawler'],
    ['evt_latest_sd', '2099-03-25', 'seed'],
  ]) {
    await d1Exec(
      `INSERT OR REPLACE INTO events (id, series_id, venue_id, name, category, tags, date, status, source, source_url) ` +
      `VALUES ('${id}', '${SERIES}', '${VENUE}', 'Test Latest Mic', 'music_mic', '[]', '${date}', ` +
      `'${status}', '${source}', '${URL}')`,
    )
  }
}

async function statuses(): Promise<Record<string, unknown>> {
  const rows = await d1Query(
    `SELECT id, status FROM events WHERE series_id = '${SERIES}' AND id LIKE 'evt_latest_%'`)
  return Object.fromEntries(rows.map(r => [String(r.id).slice('evt_latest_'.length), r.status]))
}

/** Statuses of the events the cron generated itself (every Wednesday). */
async function generated(): Promise<unknown[]> {
  const rows = await d1Query(
    `SELECT DISTINCT status FROM events WHERE series_id = '${SERIES}' AND id NOT LIKE 'evt_latest_%'`)
  return rows.map(r => r.status)
}

async function clean() {
  await d1Exec(`DELETE FROM listing_checks WHERE series_id = '${SERIES}'`)
  await d1Exec(`DELETE FROM events WHERE series_id = '${SERIES}'`)
}

beforeAll(async () => {
  await ensureLocalSchema()
  await d1Exec(
    `INSERT OR REPLACE INTO venues (id, name, city, source_url) ` +
    `VALUES ('${VENUE}', 'Test Latest Venue', 'Tempe', '${URL}')`)
  await d1Exec(
    `INSERT OR REPLACE INTO series (id, venue_id, name, category, tags, rrule, start_time, status, source_url) ` +
    `VALUES ('${SERIES}', '${VENUE}', 'Test Latest Mic', 'music_mic', '[]', ` +
    `'FREQ=WEEKLY;BYDAY=WE', '19:00', 'active', '${URL}')`)
}, 300_000)

afterAll(async () => {
  await clean()
  await d1Exec(`DELETE FROM series WHERE id = '${SERIES}'`)
  await d1Exec(`DELETE FROM venues WHERE id = '${VENUE}'`)
})

describe('the latest valid check sets future event status', { timeout: 240_000 }, () => {
  beforeEach(clean)

  it('unverified after a fresh likely lowers events at once, and the cron keeps them there', async () => {
    await addCheck('chk_latest_old', 'likely', 6)
    await seedEvents('likely')

    const out = JSON.parse(await runListingsArgs([
      'record-check', '--id', SERIES, '--status', 'unverified',
      '--source-url', URL, '--source-text', 'venue page lists Wednesday only',
    ]))
    expect(out.events_updated).toBe(3)
    const lowered = { g1: 'unverified', g2: 'unverified', cr: 'unverified', sd: 'likely' }
    expect(await statuses()).toEqual(lowered)

    await cron()
    expect(await statuses()).toEqual(lowered)
    expect(await generated()).toEqual(['unverified'])
  })

  it('the cron lowers events left likely by an earlier unverified check', async () => {
    await addCheck('chk_latest_old', 'likely', 6)
    await addCheck('chk_latest_new', 'unverified', 1)
    await seedEvents('likely')
    await cron()
    expect(await statuses()).toEqual({ g1: 'unverified', g2: 'unverified', cr: 'unverified', sd: 'likely' })
  })

  it('an invalidated check does not count', async () => {
    await addCheck('chk_latest_old', 'unverified', 6)
    await addCheck('chk_latest_bad', 'confirmed', 1, 'url did not resolve')
    await seedEvents('likely')
    await cron()
    expect((await statuses()).g1).toBe('unverified')
    expect(await generated()).toEqual(['unverified'])
  })

  it('a later likely lowers confirmed; a later confirmed raises likely', async () => {
    await addCheck('chk_latest_old', 'confirmed', 6)
    await addCheck('chk_latest_new', 'likely', 1)
    await seedEvents('confirmed')
    await cron()
    expect((await statuses()).g1).toBe('likely')

    await addCheck('chk_latest_top', 'confirmed', 0)
    const out = JSON.parse(await runListingsArgs(['reapply-verdicts']))
    expect(out.events_upgraded).toBeGreaterThanOrEqual(3)
    expect((await statuses()).g1).toBe('confirmed')
  })

  it("a host's happening answer newer than the check keeps that date", async () => {
    await addCheck('chk_latest_new', 'unverified', 3)
    await seedEvents('likely')
    await d1Exec(
      `UPDATE events SET status = 'confirmed', confirmed_at = unixepoch() WHERE id = 'evt_latest_g1'`)
    await cron()
    expect(await statuses()).toEqual({ g1: 'confirmed', g2: 'unverified', cr: 'unverified', sd: 'likely' })
  })
})
