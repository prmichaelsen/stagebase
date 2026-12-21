/**
 * Integration tests for listings.mjs field-cascade and drift-check commands.
 * Runs against the local D1 database using --local mode.
 *
 * Tests verify:
 *   - `series update --id <id> --category <cat>` updates the series and all
 *     future events, leaving past events unchanged.
 *   - `drift-check` finds series whose future events disagree on a copied field.
 *   - `drift-check --fix` brings events into line with their series.
 */

import { afterAll, beforeAll, describe, it, expect } from 'vitest'
import { d1Exec, d1Query, ensureLocalSchema, runListings, runListingsArgs } from './lib/local-d1'
import { todayPhoenix } from './lib/schedule-drift.mjs'
import { NOT_SKIPPED_SQL } from '../src/lib/skipped'

beforeAll(ensureLocalSchema, 300_000)

// ── Test fixtures ──────────────────────────────────────────────────────────

// Use IDs unlikely to collide with real data
const TEST_VENUE = 'v_test_cascade_x9q'
const TEST_SERIES = 's_test_cascade_x9q'
const EVT_PAST = 'ev_tc_past_x9q'
const EVT_FUT1 = 'ev_tc_fut1_x9q'
const EVT_FUT2 = 'ev_tc_fut2_x9q'

async function seedFixtures() {
  await d1Exec(
    `INSERT OR REPLACE INTO venues (id, name, city, source_url) ` +
    `VALUES ('${TEST_VENUE}', 'Test Cascade Venue', 'Phoenix', 'https://example.com')`,
  )
  await d1Exec(
    `INSERT OR REPLACE INTO series ` +
    `(id, venue_id, name, category, tags, rrule, start_time, source_url) ` +
    `VALUES ('${TEST_SERIES}', '${TEST_VENUE}', 'Test Music Mic', 'music_mic', '[]', ` +
    `'FREQ=WEEKLY;BYDAY=WE', '19:00', 'https://example.com/mic')`,
  )
  // Past event — must NOT be updated by field cascade
  await d1Exec(
    `INSERT OR REPLACE INTO events ` +
    `(id, series_id, venue_id, name, category, tags, date, start_time, status, source_url) ` +
    `VALUES ('${EVT_PAST}', '${TEST_SERIES}', '${TEST_VENUE}', 'Test Music Mic', ` +
    `'music_mic', '[]', '2020-01-01', '19:00', 'unverified', 'https://example.com/mic')`,
  )
  // Future events — must be updated by field cascade
  await d1Exec(
    `INSERT OR REPLACE INTO events ` +
    `(id, series_id, venue_id, name, category, tags, date, start_time, status, source_url) ` +
    `VALUES ('${EVT_FUT1}', '${TEST_SERIES}', '${TEST_VENUE}', 'Test Music Mic', ` +
    `'music_mic', '[]', '2099-01-07', '19:00', 'unverified', 'https://example.com/mic')`,
  )
  await d1Exec(
    `INSERT OR REPLACE INTO events ` +
    `(id, series_id, venue_id, name, category, tags, date, start_time, status, source_url) ` +
    `VALUES ('${EVT_FUT2}', '${TEST_SERIES}', '${TEST_VENUE}', 'Test Music Mic', ` +
    `'music_mic', '[]', '2099-01-14', '19:00', 'unverified', 'https://example.com/mic')`,
  )
}

async function cleanFixtures() {
  await d1Exec(`DELETE FROM events WHERE id IN ('${EVT_PAST}', '${EVT_FUT1}', '${EVT_FUT2}')`)
  await d1Exec(`DELETE FROM series  WHERE id = '${TEST_SERIES}'`)
  await d1Exec(`DELETE FROM venues  WHERE id = '${TEST_VENUE}'`)
}

// ── Tests ──────────────────────────────────────────────────────────────────

describe('listings.mjs: series update field cascade', () => {
  beforeAll(seedFixtures)
  afterAll(cleanFixtures)

  it('category change via series update updates all future events', async () => {
    const out = await runListings(`series update --id ${TEST_SERIES} --category comedy_mic`)
    const result = JSON.parse(out)

    expect(result.updated).toBe(true)
    expect(result.series_id).toBe(TEST_SERIES)
    expect(result.fields.category).toBe('comedy_mic')
    expect(result.events_updated).toBe(2)

    // Future events changed
    const futRows = await d1Query(
      `SELECT id, category FROM events WHERE id IN ('${EVT_FUT1}', '${EVT_FUT2}')`,
    )
    for (const row of futRows) {
      expect(row.category).toBe('comedy_mic')
    }
  })

  it('category change leaves past events unchanged', async () => {
    const pastRows = await d1Query(`SELECT id, category FROM events WHERE id = '${EVT_PAST}'`)
    // Past event was seeded with music_mic and must not have been updated
    expect(pastRows[0]?.category).toBe('music_mic')
  })
})

describe('listings.mjs: drift-check', () => {
  beforeAll(async () => {
    await seedFixtures()
    // Plant a mismatch: set series to comedy_mic but events still have music_mic
    await d1Exec(`UPDATE series SET category = 'comedy_mic' WHERE id = '${TEST_SERIES}'`)
  })
  afterAll(cleanFixtures)

  it('drift-check finds planted category mismatch', async () => {
    const out = await runListings('drift-check')
    const result = JSON.parse(out)

    expect(result.drift).toBe(true)
    expect(result.count).toBeGreaterThan(0)
    const drifting = result.events.filter(
      (e: { series_id: string }) => e.series_id === TEST_SERIES,
    )
    expect(drifting.length).toBe(2) // two future events seeded
    const categoryDrift = drifting[0].drift.find(
      (d: { field: string }) => d.field === 'category',
    )
    expect(categoryDrift).toBeTruthy()
    expect(categoryDrift.event).toBe('music_mic')
    expect(categoryDrift.series).toBe('comedy_mic')
  })

  it('drift-check --fix clears the mismatch', async () => {
    await runListings('drift-check --fix')

    // After fix: drift-check should report no drift for this series
    const out = await runListings('drift-check')
    const result = JSON.parse(out)
    const stillDrifting = result.drift
      ? result.events.filter((e: { series_id: string }) => e.series_id === TEST_SERIES)
      : []
    expect(stillDrifting.length).toBe(0)

    // Events should now have comedy_mic
    const rows = await d1Query(
      `SELECT id, category FROM events ` +
      `WHERE series_id = '${TEST_SERIES}' AND date >= date('now')`,
    )
    for (const row of rows) {
      expect(row.category).toBe('comedy_mic')
    }
  })
})

// ── series update --rrule, --duration-min; record-check --browser-verified ──

const SCH_SERIES = 's_test_sched_x9q'
const SCH_WED = 'evt_s_test_sched_x9q_2099-01-07'   // Wednesday: not in new rule
const SCH_WED_REF = 'evt_s_test_sched_x9q_2099-01-14' // Wednesday, has a check

async function seedSchedule() {
  await seedFixtures()  // provides TEST_VENUE
  await d1Exec(
    `INSERT OR REPLACE INTO series (id, venue_id, name, category, tags, rrule, start_time, ` +
    `duration_min, status, source_url) VALUES ('${SCH_SERIES}', '${TEST_VENUE}', 'Test Sunday Mic', ` +
    `'music_mic', '[]', 'FREQ=WEEKLY;INTERVAL=2;BYDAY=WE', '20:00', 120, 'active', 'https://example.com/sun')`,
  )
  await d1Exec(
    `INSERT OR REPLACE INTO series_schedule (series_id, rule_json) VALUES ('${SCH_SERIES}', ` +
    `'{"kind":"weekly","everyWeeks":2,"days":[3],"startDate":"2000-01-02","startTime":"20:00","signupTime":"20:00"}')`,
  )
  for (const [id, date] of [[SCH_WED, '2099-01-07'], [SCH_WED_REF, '2099-01-14']]) {
    await d1Exec(
      `INSERT OR REPLACE INTO events (id, series_id, venue_id, name, category, tags, date, ` +
      `start_time, end_time, status, source, source_url) VALUES ('${id}', '${SCH_SERIES}', ` +
      `'${TEST_VENUE}', 'Test Sunday Mic', 'music_mic', '[]', '${date}', '20:00', '22:00', ` +
      `'unverified', 'generator', 'https://example.com/sun')`,
    )
  }
  await d1Exec(
    `INSERT OR REPLACE INTO listing_checks (id, series_id, event_id, new_status, source_url, ` +
    `checked_by) VALUES ('chk_test_sched_x9q', '${SCH_SERIES}', '${SCH_WED_REF}', 'unverified', ` +
    `'https://example.com/sun', 'test')`,
  )
}

async function cleanSchedule() {
  await d1Exec(`DELETE FROM listing_checks WHERE series_id = '${SCH_SERIES}'`)
  await d1Exec(`DELETE FROM events WHERE series_id = '${SCH_SERIES}'`)
  await d1Exec(`DELETE FROM series_schedule WHERE series_id = '${SCH_SERIES}'`)
  await d1Exec(`DELETE FROM series WHERE id = '${SCH_SERIES}'`)
  await cleanFixtures()
}

describe('listings.mjs: series update --rrule and --browser-verified', () => {
  beforeAll(seedSchedule)
  afterAll(cleanSchedule)

  it('--rrule changes rrule, rule_json, and regenerates future events', async () => {
    const out = JSON.parse(await runListingsArgs([
      'series', 'update', '--id', SCH_SERIES, '--rrule', 'FREQ=WEEKLY;BYDAY=SU',
      '--start-time', '19:00', '--duration-min', '180',
    ]))
    expect(out.updated).toBe(true)
    expect(out.events_deleted).toEqual(['2099-01-07'])
    expect(out.events_cancelled).toEqual(['2099-01-14'])
    expect(out.events_inserted.length).toBeGreaterThanOrEqual(12)

    const [s] = await d1Query(
      `SELECT s.rrule, s.start_time, s.duration_min, ss.rule_json FROM series s ` +
      `JOIN series_schedule ss ON ss.series_id = s.id WHERE s.id = '${SCH_SERIES}'`)
    expect(s.rrule).toBe('FREQ=WEEKLY;BYDAY=SU')
    expect(s.start_time).toBe('19:00')
    expect(s.duration_min).toBe(180)
    const rule = JSON.parse(String(s.rule_json))
    expect(rule).toMatchObject({ kind: 'weekly', everyWeeks: 1, days: [0], startTime: '19:00' })

    const evs = await d1Query(
      `SELECT id, date, start_time, end_time, status FROM events ` +
      `WHERE series_id = '${SCH_SERIES}' AND date >= '${todayPhoenix()}' ORDER BY date`)
    const live = evs.filter(e => e.status !== 'cancelled')
    for (const e of live) {
      expect(new Date(`${e.date}T00:00:00Z`).getUTCDay()).toBe(0)
      expect(e.start_time).toBe('19:00')
      expect(e.end_time).toBe('22:00')
    }
    // Consecutive Sundays, no gaps
    for (let i = 1; i < out.events_inserted.length; i++) {
      const gap = Date.parse(out.events_inserted[i]) - Date.parse(out.events_inserted[i - 1])
      expect(gap).toBe(7 * 86400000)
    }
    expect(evs.find(e => e.id === SCH_WED)).toBeUndefined()
    expect(evs.find(e => e.id === SCH_WED_REF)?.status).toBe('cancelled')
  })

  it('--rrule refuses a monthly rule and changes nothing', async () => {
    await expect(runListingsArgs([
      'series', 'update', '--id', SCH_SERIES, '--rrule', 'FREQ=MONTHLY;BYDAY=3SU',
    ])).rejects.toThrow(/only FREQ=WEEKLY/)
    const [s] = await d1Query(`SELECT rrule FROM series WHERE id = '${SCH_SERIES}'`)
    expect(s.rrule).toBe('FREQ=WEEKLY;BYDAY=SU')
  })

  it('record-check --browser-verified stores browser_verified = 1', async () => {
    const out = JSON.parse(await runListingsArgs([
      'record-check', '--id', SCH_SERIES, '--status', 'confirmed', '--browser-verified',
      '--source-url', 'https://example.com/sun',
      '--source-text', 'Open Mic 7pm to 10p, Sundays (loaded in headless Chromium)',
    ]))
    expect(out.recorded).toBe(true)
    expect(out.browser_verified).toBe(true)
    const [c] = await d1Query(`SELECT browser_verified FROM listing_checks WHERE id = '${out.check_id}'`)
    expect(c.browser_verified).toBe(1)
  })

  it('--signup-time and --hosts set rule_json.signupTime and series.host_names', async () => {
    const out = JSON.parse(await runListingsArgs([
      'series', 'update', '--id', SCH_SERIES, '--signup-time', '18:30',
      '--hosts', 'Kris Kerb, Derek McDannald',
    ]))
    expect(out.updated).toBe(true)
    const [s] = await d1Query(
      `SELECT s.host_names, s.start_time, ss.rule_json FROM series s ` +
      `JOIN series_schedule ss ON ss.series_id = s.id WHERE s.id = '${SCH_SERIES}'`)
    expect(s.host_names).toBe('Kris Kerb, Derek McDannald')
    const rule = JSON.parse(String(s.rule_json))
    expect(rule.signupTime).toBe('18:30')
    expect(rule.startTime).toBe(s.start_time)
    // An empty --hosts clears the names.
    await runListingsArgs(['series', 'update', '--id', SCH_SERIES, '--hosts', ''])
    const [c] = await d1Query(`SELECT host_names FROM series WHERE id = '${SCH_SERIES}'`)
    expect(c.host_names).toBeNull()
  })

  it('record-check without the flag stores browser_verified = 0', async () => {
    const out = JSON.parse(await runListingsArgs([
      'record-check', '--id', SCH_SERIES, '--status', 'likely',
      '--source-url', 'https://example.com/sun', '--source-text', 'venue page',
    ]))
    const [c] = await d1Query(`SELECT browser_verified FROM listing_checks WHERE id = '${out.check_id}'`)
    expect(c.browser_verified).toBe(0)
  })
})

// ── series skip-date / unskip-date ──────────────────────────────────────────

describe('listings.mjs: series skip-date and unskip-date', () => {
  const OTHER = 'evt_s_test_sched_x9q_2099-01-21'
  beforeAll(async () => {
    await seedSchedule()
    await d1Exec(
      `INSERT OR REPLACE INTO events (id, series_id, venue_id, name, category, tags, date, ` +
      `start_time, end_time, status, source, source_url) VALUES ('${OTHER}', '${SCH_SERIES}', ` +
      `'${TEST_VENUE}', 'Test Sunday Mic', 'music_mic', '[]', '2099-01-21', '20:00', '22:00', ` +
      `'likely', 'generator', 'https://example.com/sun')`,
    )
  })
  afterAll(async () => {
    await d1Exec(`DELETE FROM occurrence_exceptions WHERE series_id = '${SCH_SERIES}'`)
    await cleanSchedule()
  })

  const skip = (date: string, note = 'Holiday break') =>
    runListingsArgs(['series', 'skip-date', '--id', SCH_SERIES, '--date', date, '--note', note])
  const feed = () => d1Query(
    `SELECT e.id FROM events e WHERE e.series_id = '${SCH_SERIES}' AND e.status != 'cancelled' ` +
    `${NOT_SKIPPED_SQL} ORDER BY e.date`)

  it('writes a skipped row with the note and does not cancel the event', async () => {
    const out = JSON.parse(await skip('2099-01-07'))
    expect(out.skipped).toBe(true)
    const [x] = await d1Query(
      `SELECT status, note FROM occurrence_exceptions WHERE series_id = '${SCH_SERIES}' AND date = '2099-01-07'`)
    expect(x).toEqual({ status: 'skipped', note: 'Holiday break' })
    const [e] = await d1Query(`SELECT status FROM events WHERE id = '${SCH_WED}'`)
    expect(e.status).toBe('unverified')
  })

  it('hides the skipped date from feeds and leaves other dates and the series alone', async () => {
    const ids = (await feed()).map(r => r.id)
    expect(ids).not.toContain(SCH_WED)
    expect(ids).toContain(SCH_WED_REF)
    expect(ids).toContain(OTHER)
    const [s] = await d1Query(`SELECT status FROM series WHERE id = '${SCH_SERIES}'`)
    expect(s.status).toBe('active')
  })

  it('is safe to run twice and updates the note', async () => {
    await skip('2099-01-07', 'Closed for the holiday.')
    const rows = await d1Query(
      `SELECT note FROM occurrence_exceptions WHERE series_id = '${SCH_SERIES}' AND date = '2099-01-07'`)
    expect(rows).toEqual([{ note: 'Closed for the holiday.' }])
  })

  it('refuses a past date, a bad date, a missing note and an unknown series', async () => {
    await expect(skip('2020-01-01')).rejects.toThrow(/in the past/)
    await expect(skip('2099-13-45')).rejects.toThrow(/not a real date|YYYY-MM-DD/)
    await expect(runListingsArgs(['series', 'skip-date', '--id', SCH_SERIES, '--date', '2099-02-04']))
      .rejects.toThrow(/--note is required/)
    await expect(runListingsArgs(['series', 'skip-date', '--id', 's_nope_x9q', '--date', '2099-02-04', '--note', 'x']))
      .rejects.toThrow(/Series not found/)
  })

  it('refuses an aggregator --source-url', async () => {
    await expect(runListingsArgs(['series', 'skip-date', '--id', SCH_SERIES, '--date', '2099-02-04',
      '--note', 'x', '--source-url', 'https://badslava.com/foo'])).rejects.toThrow(/aggregator/)
  })

  it('unskip-date removes the skip row and the date is back in the feed', async () => {
    const out = JSON.parse(await runListingsArgs(['series', 'unskip-date', '--id', SCH_SERIES, '--date', '2099-01-07']))
    expect(out.unskipped).toBe(true)
    expect((await feed()).map(r => r.id)).toContain(SCH_WED)
    await expect(runListingsArgs(['series', 'unskip-date', '--id', SCH_SERIES, '--date', '2099-01-07']))
      .rejects.toThrow(/No skip on record/)
  })
})
