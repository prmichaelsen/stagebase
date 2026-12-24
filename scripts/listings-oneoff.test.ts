/**
 * Integration tests: one-off (dated, non-recurring) listings through
 * `listings.mjs propose`, `list` and `series promote`, on local D1.
 *
 * The fixture mirrors the request that asked for this (stagebase-scout,
 * 2026-12-24): a poetry open mic the host posts one date at a time, proposed
 * as a one-off while a pending recurring series at the same venue covers the
 * same date. The date is computed (three weeks out, the same weekday-of-month
 * rule as the recurring fixture) so the test does not expire.
 */

import { writeFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, it, expect } from 'vitest'
import { d1Exec, d1Query, ensureLocalSchema, runListingsArgs } from './lib/local-d1'
// @ts-expect-error plain .mjs helper, no types
import { todayPhoenix } from './lib/schedule-drift.mjs'
// @ts-expect-error plain .mjs helper, no types
import { addDays } from './lib/schedule-change.mjs'

const VENUE = 'v_test_oneoff_p4w'
const ONEOFF = 's_test_oneoff_p4w'
const RECURRING = 's_test_oneoff_rec_p4w'
const WEEKLY = 's_test_oneoff_wk_p4w'
const SERIES_IDS = [ONEOFF, RECURRING, WEEKLY, 's_test_oneoff_dup_p4w']
const IN_LIST = SERIES_IDS.map(i => `'${i}'`).join(', ')

const TODAY = todayPhoenix()
const DATE = addDays(TODAY, 21)
const DAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][new Date(`${DATE}T12:00:00Z`).getUTCDay()]
const NTH = Math.floor((Number(DATE.slice(8, 10)) - 1) / 7) + 1
// A monthly rule that lands on DATE, like FREQ=MONTHLY;BYDAY=2TH on 2027-01-14.
const COVERING_RRULE = `FREQ=MONTHLY;BYDAY=${NTH}${DAY}`

const dir = mkdtempSync(join(tmpdir(), 'sb-oneoff-'))
function candidateFile(name: string, series: Record<string, unknown>) {
  const file = join(dir, `${name}.json`)
  writeFileSync(file, JSON.stringify({
    venue: { id: VENUE },
    series: {
      name: 'Poetry Open Mic', category: 'poetry_mic', tags: '[]',
      start_time: '18:00', duration_min: 120,
      source_url: 'https://www.eventbrite.com/e/poetry-open-mic-tickets-0000000000',
      source_note: "The host's own Eventbrite page lists this one date. Checked Dec 24.",
      ...series,
    },
  }))
  return file
}

async function clean() {
  await d1Exec(`DELETE FROM events WHERE series_id IN (${IN_LIST})`)
  await d1Exec(`DELETE FROM listing_checks WHERE series_id IN (${IN_LIST})`)
  await d1Exec(`DELETE FROM series_schedule WHERE series_id IN (${IN_LIST})`)
  await d1Exec(`DELETE FROM series WHERE id IN (${IN_LIST})`)
  await d1Exec(`DELETE FROM venues WHERE id = '${VENUE}'`)
}

beforeAll(async () => {
  await ensureLocalSchema()
  await clean()
  await d1Exec(
    `INSERT INTO venues (id, name, city, source_url) ` +
    `VALUES ('${VENUE}', 'Test One-off Wine Bar', 'Phoenix', 'https://example.com')`,
  )
  // The pending recurring guess that stays at the venue, unpromoted.
  await d1Exec(
    `INSERT INTO series (id, venue_id, name, category, tags, rrule, start_time, status, source_url) ` +
    `VALUES ('${RECURRING}', '${VENUE}', 'Poetry Open Mic', 'poetry_mic', '[]', ` +
    `'${COVERING_RRULE}', '18:00', 'pending', 'https://example.com/mic')`,
  )
}, 300_000)

afterAll(clean, 120_000)

// Each test makes several wrangler calls of 5 to 10 s each.
describe('listings.mjs: one-off listings', { timeout: 240_000 }, () => {
  it('a candidate with neither rrule nor dates is refused, naming both forms', async () => {
    const run = runListingsArgs(['propose', candidateFile('neither', { id: ONEOFF })])
    await expect(run).rejects.toThrow(/series\.rrule[\s\S]*series\.dates/)
    expect(await d1Query(`SELECT id FROM series WHERE id = '${ONEOFF}'`)).toHaveLength(0)
  })

  it('a candidate with both rrule and dates is refused', async () => {
    const run = runListingsArgs(['propose', candidateFile('both', { id: ONEOFF, rrule: 'FREQ=WEEKLY;BYDAY=TH', dates: [DATE] })])
    await expect(run).rejects.toThrow(/not both/)
  })

  it('a past date is refused', async () => {
    const run = runListingsArgs(['propose', candidateFile('past', { id: ONEOFF, dates: [addDays(TODAY, -1)] })])
    await expect(run).rejects.toThrow(/in the past/)
    expect(await d1Query(`SELECT id FROM series WHERE id = '${ONEOFF}'`)).toHaveLength(0)
  })

  it('a dated candidate with no rrule is proposed while a pending recurring series covers the date', async () => {
    const out = JSON.parse(await runListingsArgs(['propose', candidateFile('oneoff', { id: ONEOFF, dates: [DATE] })]))
    expect(out.proposed).toBe(true)
    expect(out.series_id).toBe(ONEOFF)
    expect(out.kind).toBe('oneoff')
    expect(out.dates).toEqual([DATE])
    // The overlap is a warning, not a refusal.
    expect(out.overlaps_recurring).toEqual([
      { id: RECURRING, name: 'Poetry Open Mic', status: 'pending', rrule: COVERING_RRULE, dates: [DATE] },
    ])

    const [row] = await d1Query(
      `SELECT s.rrule, s.status, s.start_time, s.duration_min, ss.rule_json FROM series s ` +
      `LEFT JOIN series_schedule ss ON ss.series_id = s.id WHERE s.id = '${ONEOFF}'`)
    expect(row.rrule).toBeNull()
    expect(row.status).toBe('pending')
    expect(JSON.parse(String(row.rule_json))).toEqual({
      kind: 'oneoff', dates: [DATE], startTime: '18:00', signupTime: '18:00',
    })
    // A pending listing has no events.
    expect(await d1Query(`SELECT id FROM events WHERE series_id = '${ONEOFF}'`)).toHaveLength(0)
  })

  it('list shows the one-off with its date, and a recurring series with dates null', async () => {
    const rows = JSON.parse(await runListingsArgs(['list'])) as Record<string, unknown>[]
    const one = rows.find(r => r.id === ONEOFF)!
    expect(one.rrule).toBeNull()
    expect(one.dates).toEqual([DATE])
    expect(one).not.toHaveProperty('schedule_rule_json')
    expect(rows.find(r => r.id === RECURRING)!.dates).toBeNull()
  })

  it('the same date within 30 minutes at the venue is reported as a duplicate', async () => {
    const out = JSON.parse(await runListingsArgs([
      'propose', candidateFile('dup', { id: 's_test_oneoff_dup_p4w', dates: [DATE], start_time: '18:20' }),
    ]))
    expect(out).toEqual({ duplicate: true, existing_id: ONEOFF, existing_name: 'Poetry Open Mic' })
    expect(await d1Query(`SELECT id FROM series WHERE id = 's_test_oneoff_dup_p4w'`)).toHaveLength(0)
  })

  it('after a likely check and promote, the series has an event on that date and no other', async () => {
    await runListingsArgs([
      'record-check', '--id', ONEOFF, '--status', 'likely',
      '--source-url', 'https://www.eventbrite.com/e/poetry-open-mic-tickets-0000000000',
      '--source-text', 'Eventbrite page lists the one date',
    ])
    const out = JSON.parse(await runListingsArgs(['series', 'promote', '--id', ONEOFF]))
    expect(out.promoted).toBe(true)
    expect(out.kind).toBe('oneoff')
    expect(out.events_inserted).toEqual([DATE])

    const events = await d1Query(
      `SELECT id, date, start_time, end_time, status, source FROM events WHERE series_id = '${ONEOFF}'`)
    expect(events).toEqual([{
      id: `evt_${ONEOFF}_${DATE}`, date: DATE, start_time: '18:00', end_time: '20:00',
      status: 'likely', source: 'generator',
    }])
    // The recurring guess was not touched and has no events.
    const [rec] = await d1Query(`SELECT status FROM series WHERE id = '${RECURRING}'`)
    expect(rec.status).toBe('pending')
    expect(await d1Query(`SELECT id FROM events WHERE series_id = '${RECURRING}'`)).toHaveLength(0)
  })

  it('a recurring candidate is proposed as before: an rrule, no schedule row, no dates', async () => {
    const out = JSON.parse(await runListingsArgs([
      'propose', candidateFile('weekly', { id: WEEKLY, name: 'Weekly Mic', rrule: 'FREQ=WEEKLY;BYDAY=MO', start_time: '21:00' }),
    ]))
    expect(out).toEqual({ proposed: true, series_id: WEEKLY, venue_id: VENUE })
    const [row] = await d1Query(
      `SELECT s.rrule, s.status, ss.rule_json FROM series s ` +
      `LEFT JOIN series_schedule ss ON ss.series_id = s.id WHERE s.id = '${WEEKLY}'`)
    expect(row).toEqual({ rrule: 'FREQ=WEEKLY;BYDAY=MO', status: 'pending', rule_json: null })
  })
})
