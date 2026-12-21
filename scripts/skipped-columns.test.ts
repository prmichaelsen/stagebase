/**
 * The skipped-date columns for the events queries, run against the local D1.
 * A date a series skipped keeps its event row; SKIPPED_COLUMNS_SQL marks it with
 * the public note and the next date that is not skipped, and NOT_SKIPPED_SQL
 * still hides it.
 */
import { afterAll, beforeAll, describe, it, expect } from 'vitest'
import { d1Exec, d1Query, ensureLocalSchema } from './lib/local-d1'
import { NOT_SKIPPED_SQL, SKIPPED_COLUMNS_SQL, skippedFields } from '../src/lib/skipped'

beforeAll(ensureLocalSchema, 300_000)

const V = 'v_test_skipcols_k4m'
const S = 's_test_skipcols_k4m'
const D1 = '2098-12-30', D2 = '2099-01-06', D3 = '2099-01-13'

const ev = (id: string, date: string, status = 'confirmed') =>
  d1Exec(
    `INSERT OR REPLACE INTO events (id, series_id, venue_id, name, category, tags, date, start_time, status, source_url) ` +
    `VALUES ('${id}', '${S}', '${V}', 'Skip Cols Mic', 'comedy_mic', '[]', '${date}', '19:00', '${status}', 'https://example.com')`,
  )

async function seed() {
  await d1Exec(`INSERT OR REPLACE INTO venues (id, name, city, source_url) VALUES ('${V}', 'Skip Cols Venue', 'Phoenix', 'https://example.com')`)
  await d1Exec(
    `INSERT OR REPLACE INTO series (id, venue_id, name, category, tags, rrule, start_time, source_url) ` +
    `VALUES ('${S}', '${V}', 'Skip Cols Mic', 'comedy_mic', '[]', 'FREQ=WEEKLY;BYDAY=WE', '19:00', 'https://example.com')`,
  )
  await ev('ev_skipcols_1', D1)
  await ev('ev_skipcols_2', D2, 'cancelled')
  await ev('ev_skipcols_3', D3)
  await d1Exec(
    `INSERT OR REPLACE INTO occurrence_exceptions (id, series_id, date, status, note, created_by, created_at) ` +
    `VALUES ('ox_skipcols_1', '${S}', '${D1}', 'skipped', 'Holiday break', 'test', 0)`,
  )
}

async function clean() {
  await d1Exec(`DELETE FROM occurrence_exceptions WHERE series_id = '${S}'`)
  await d1Exec(`DELETE FROM events WHERE series_id = '${S}'`)
  await d1Exec(`DELETE FROM series WHERE id = '${S}'`)
  await d1Exec(`DELETE FROM venues WHERE id = '${V}'`)
}

describe('skipped columns', () => {
  beforeAll(async () => { await clean(); await seed() })
  afterAll(clean)

  it('marks the skipped date with its note and the next date that is neither skipped nor cancelled', async () => {
    const rows = await d1Query(
      `SELECT e.id, ${SKIPPED_COLUMNS_SQL} FROM events e WHERE e.series_id = '${S}' ORDER BY e.date`,
    )
    expect(skippedFields(rows[0] as never)).toEqual({ skipped: true, skipped_note: 'Holiday break', next_date: D3 })
    expect(skippedFields(rows[1] as never)).toEqual({ skipped: false, skipped_note: null, next_date: null })
    expect(skippedFields(rows[2] as never)).toEqual({ skipped: false, skipped_note: null, next_date: null })
  })

  it('NOT_SKIPPED_SQL still hides the skipped date', async () => {
    const rows = await d1Query(`SELECT e.id FROM events e WHERE e.series_id = '${S}' ${NOT_SKIPPED_SQL} ORDER BY e.date`)
    expect(rows.map(r => r.id)).toEqual(['ev_skipcols_2', 'ev_skipcols_3'])
  })
})
