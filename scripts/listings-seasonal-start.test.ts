/**
 * Integration test on local D1: `series update --seasonal-start` retimes the
 * series' future events, a later --start-time leaves the summer months alone,
 * and drift-check counts a seasonal time as correct.
 */
import { writeFileSync, rmSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { d1Exec, d1Query, ensureLocalSchema, runListingsArgs } from './lib/local-d1'

const VENUE = 'v_test_seasonal_k7p'
const SERIES = 's_test_seasonal_k7p'
const DIR = mkdtempSync(join(tmpdir(), 'sb-seasonal-'))
const WINTER = '2031-03-07'
const SUMMER = '2031-06-06'

async function run(...args: string[]) {
  return JSON.parse(await runListingsArgs(args))
}

async function times() {
  const rows = await d1Query(
    `SELECT date, start_time, end_time FROM events WHERE series_id = '${SERIES}' ORDER BY date`)
  return rows.map(r => `${r.date} ${r.start_time}-${r.end_time}`)
}

async function driftDates(): Promise<string[]> {
  const out = await run('drift-check')
  return (out.events as { series_id: string; date: string }[])
    .filter(e => e.series_id === SERIES).map(e => e.date)
}

async function cleanup() {
  for (const t of ['events', 'series_schedule']) await d1Exec(`DELETE FROM ${t} WHERE series_id = '${SERIES}'`)
  await d1Exec(`DELETE FROM series WHERE id = '${SERIES}'`)
  await d1Exec(`DELETE FROM venues WHERE id = '${VENUE}'`)
}

beforeAll(async () => {
  await ensureLocalSchema()
  await cleanup()
  await d1Exec(`INSERT INTO venues (id, name, city, source_url) ` +
    `VALUES ('${VENUE}', 'Test Seasonal Venue', 'Carefree', 'https://example.com/s')`)
  const file = join(DIR, 'c.json')
  writeFileSync(file, JSON.stringify({
    venue: { id: VENUE },
    series: {
      id: SERIES, name: 'Test Seasonal Jam', category: 'music_mic', rrule: 'FREQ=WEEKLY;BYDAY=FR',
      start_time: '18:00', duration_min: 180, source_url: 'https://example.com/s',
    },
  }))
  await run('propose', file)
  for (const d of [WINTER, SUMMER]) {
    await d1Exec(`INSERT INTO events (id, series_id, venue_id, name, category, tags, date, start_time, ` +
      `end_time, status, source, source_url, created_at, updated_at) SELECT 'evt_${SERIES}_${d}', id, ` +
      `venue_id, name, category, tags, '${d}', '18:00', '21:00', 'likely', 'generator', source_url, 0, 0 ` +
      `FROM series WHERE id = '${SERIES}'`)
  }
}, 300_000)

afterAll(async () => {
  await cleanup()
  rmSync(DIR, { recursive: true, force: true })
}, 300_000)

describe('--seasonal-start', { timeout: 240_000 }, () => {
  it('retimes the summer events only', async () => {
    await run('series', 'update', '--id', SERIES, '--seasonal-start', '6,7,8,9=19:00')
    expect(await times()).toEqual([`${WINTER} 18:00-21:00`, `${SUMMER} 19:00-22:00`])
    expect(await driftDates()).toEqual([])
  })

  it('keeps summer times when the base start time changes', async () => {
    await run('series', 'update', '--id', SERIES, '--start-time', '17:30')
    expect(await times()).toEqual([`${WINTER} 17:30-20:30`, `${SUMMER} 19:00-22:00`])
  })

  it('drift-check --fix restores the time for the month', async () => {
    await d1Exec(`UPDATE events SET start_time = '12:00' WHERE series_id = '${SERIES}'`)
    expect(await driftDates()).toEqual([WINTER, SUMMER])
    await run('drift-check', '--fix')
    expect((await times()).map(t => t.slice(0, 16))).toEqual([`${WINTER} 17:30`, `${SUMMER} 19:00`])
  })
})
