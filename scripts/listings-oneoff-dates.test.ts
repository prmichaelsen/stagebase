/**
 * @scry.entry
 * id: code.stagebase-oneoff-dates-test~fc1fc66e
 * kind: code
 * status: active
 * weight: 0.3
 * tags: ["topic:stagebase", "stagebase", "topic:tests", "tests", "one-off", "dates"]
 * summary: >
 *   Integration tests on local D1 for `listings.mjs series update --dates`:
 *   adding, dropping and restoring dates of a one-off listing, and what is
 *   refused. Also: one-off dates test, --dates test.
 * rationale: Covers code.stagebase-oneoff-dates~8cadbed2.
 * applies: changing series update --dates, changing dropEvents
 * seeded_questions:
 *   - "Which test covers listings.mjs --dates?"
 * @scry.entry.end
 *
 * Dates are computed from today so the tests do not expire.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { d1Exec, d1Query, ensureLocalSchema, runListingsArgs } from './lib/local-d1'
// @ts-expect-error plain .mjs helper, no types
import { todayPhoenix } from './lib/schedule-drift.mjs'
// @ts-expect-error plain .mjs helper, no types
import { addDays } from './lib/schedule-change.mjs'

const VENUE = 'v_test_dates_q3m'
const ONEOFF = 's_test_dates_q3m'
const PENDING = 's_test_dates_pend_q3m'
const WEEKLY = 's_test_dates_wk_q3m'
const HAND = 's_test_dates_hand_q3m'
const IN_LIST = [ONEOFF, PENDING, WEEKLY, HAND].map(i => `'${i}'`).join(', ')

const TODAY: string = todayPhoenix()
const PAST: string = addDays(TODAY, -7)
const [D1, D2, D3]: string[] = [10, 17, 24].map(n => addDays(TODAY, n))
const FAR: string = addDays(TODAY, 120)   // past the 90-day window

const rule = (dates: string[]) =>
  JSON.stringify({ kind: 'oneoff', dates, startTime: '14:00', signupTime: '13:30' })

async function update(id: string, ...flags: string[]) {
  return JSON.parse(await runListingsArgs(['series', 'update', '--id', id, ...flags]))
}

async function storedRule(id: string) {
  const [r] = await d1Query(`SELECT rule_json FROM series_schedule WHERE series_id = '${id}'`)
  return JSON.parse(String(r.rule_json))
}

async function events(id: string) {
  const rows = await d1Query(
    `SELECT date, start_time, end_time, status FROM events WHERE series_id = '${id}' ORDER BY date`)
  return rows.map(r => `${r.date} ${r.start_time}-${r.end_time} ${r.status}`)
}

async function clean() {
  for (const t of ['reminders', 'events', 'listing_checks', 'series_schedule']) {
    await d1Exec(`DELETE FROM ${t} WHERE series_id IN (${IN_LIST})`)
  }
  await d1Exec(`DELETE FROM subscribers WHERE id = 'sub_test_dates_q3m'`)
  await d1Exec(`DELETE FROM series WHERE id IN (${IN_LIST})`)
  await d1Exec(`DELETE FROM venues WHERE id = '${VENUE}'`)
}

beforeAll(async () => {
  await ensureLocalSchema()
  await clean()
  await d1Exec(`INSERT INTO venues (id, name, city, source_url) ` +
    `VALUES ('${VENUE}', 'Test Dates Venue', 'Mesa', 'https://example.com')`)
  const series = (id: string, status: string, rrule: string | null) =>
    `('${id}', '${VENUE}', 'Sunday Mic', 'music_mic', '[]', ${rrule ? `'${rrule}'` : 'NULL'}, ` +
    `'14:00', 120, '${status}', 'https://example.com/mic')`
  await d1Exec(`INSERT INTO series (id, venue_id, name, category, tags, rrule, start_time, duration_min, status, source_url) VALUES ` +
    [series(ONEOFF, 'active', null), series(PENDING, 'pending', null),
      series(WEEKLY, 'active', 'FREQ=WEEKLY;BYDAY=SU'), series(HAND, 'active', null)].join(', '))
  await d1Exec(`INSERT INTO series_schedule (series_id, rule_json) VALUES ` +
    `('${ONEOFF}', '${rule([PAST, D1])}'), ('${PENDING}', '${rule([D1])}')`)
  await d1Exec(`INSERT INTO listing_checks (id, series_id, new_status, source_url, source_text, checked_by, checked_at) ` +
    `VALUES ('chk_test_dates_q3m', '${ONEOFF}', 'confirmed', 'https://example.com/mic', 'x', 'test', unixepoch())`)
  await d1Exec(`INSERT INTO events (id, series_id, venue_id, name, category, tags, date, start_time, end_time, status, source, source_url) VALUES ` +
    [PAST, D1].map(d => `('evt_${ONEOFF}_${d}', '${ONEOFF}', '${VENUE}', 'Sunday Mic', 'music_mic', '[]', ` +
      `'${d}', '14:00', '16:00', 'confirmed', 'generator', 'https://example.com/mic')`).join(', '))
}, 300_000)

afterAll(clean, 300_000)

// Each test makes several wrangler calls of 5 to 10 s each.
describe('listings.mjs series update --dates', { timeout: 240_000 }, () => {
  it('adds dates: stored times kept, rows inserted within 90 days at the check status', async () => {
    const out = await update(ONEOFF, '--dates', [PAST, D3, D1, D2, FAR].join(','))
    expect(out).toMatchObject({
      updated: true, dates: [PAST, D1, D2, D3, FAR], dates_added: [D2, D3, FAR], dates_removed: [],
      events_inserted: [D2, D3], events_deleted: [], events_cancelled: [], events_restored: [],
    })
    expect(await storedRule(ONEOFF)).toEqual({
      kind: 'oneoff', dates: [PAST, D1, D2, D3, FAR], startTime: '14:00', signupTime: '13:30',
    })
    expect(await events(ONEOFF)).toEqual([PAST, D1, D2, D3].map(d => `${d} 14:00-16:00 confirmed`))
  })

  it('drops dates: a plain row is deleted, one with a reminder is cancelled, a past row stays', async () => {
    await d1Exec(`INSERT INTO subscribers (id, email) VALUES ('sub_test_dates_q3m', 'dates-q3m@example.com')`)
    await d1Exec(`INSERT INTO reminders (id, subscriber_id, series_id, occurrence_date, unsub_token) ` +
      `VALUES ('rem_test_dates_q3m', 'sub_test_dates_q3m', '${ONEOFF}', '${D3}', 'tok_test_dates_q3m')`)
    const out = await update(ONEOFF, '--dates', D1)
    expect(out).toMatchObject({
      dates: [D1], dates_removed: [PAST, D2, D3, FAR],
      events_deleted: [D2], events_cancelled: [D3], events_inserted: [],
    })
    expect(await events(ONEOFF)).toEqual([
      `${PAST} 14:00-16:00 confirmed`, `${D1} 14:00-16:00 confirmed`, `${D3} 14:00-16:00 cancelled`,
    ])
  })

  it('restores a cancelled row when its date is added again, and takes --start-time with it', async () => {
    const out = await update(ONEOFF, '--dates', `${D1},${D2},${D3}`, '--start-time', '15:00')
    expect(out).toMatchObject({ dates_added: [D2, D3], events_restored: [D3], events_inserted: [D2] })
    expect((await events(ONEOFF)).slice(1)).toEqual([D1, D2, D3].map(d => `${d} 15:00-17:00 confirmed`))
    expect(await storedRule(ONEOFF)).toMatchObject({ startTime: '15:00', signupTime: '13:30' })
  })

  it('a pending listing stores the dates and gets no rows', async () => {
    const out = await update(PENDING, '--dates', `${D1},${D2}`)
    expect(out).toMatchObject({ dates: [D1, D2], events_inserted: [] })
    expect(await events(PENDING)).toEqual([])
  })

  it('refuses before writing anything', async () => {
    const before = await storedRule(ONEOFF)
    const rows = await events(ONEOFF)
    const refused = (id: string, dates: string, why: RegExp, ...more: string[]) =>
      expect(update(id, '--name', 'Changed', '--dates', dates, ...more)).rejects.toThrow(why)
    await refused(ONEOFF, `${addDays(TODAY, -1)},${D1}`, /in the past and not already stored/)
    await refused(WEEKLY, D1, /it repeats \(FREQ=WEEKLY;BYDAY=SU\)/)
    await refused(HAND, D1, /no one-off date list/)
    await refused(ONEOFF, `${D1},`, /no empty item/)
    await refused(ONEOFF, '2027-02-30', /not a real YYYY-MM-DD date/)
    await refused(ONEOFF, D1, /not both/, '--rrule', 'FREQ=WEEKLY;BYDAY=SU')
    expect(await storedRule(ONEOFF)).toEqual(before)
    expect(await events(ONEOFF)).toEqual(rows)
    const names = await d1Query(`SELECT DISTINCT name FROM series WHERE id IN (${IN_LIST})`)
    expect(names).toEqual([{ name: 'Sunday Mic' }])
  })
})
