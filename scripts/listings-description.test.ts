/**
 * Integration test: `series update --description` on local D1, and the
 * warning when the public text names a day the series does not run on.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { d1Exec, d1Query, ensureLocalSchema, runListingsArgs } from './lib/local-d1'

const VENUE = 'v_test_desc_k7w'
const SERIES = 's_test_desc_k7w'
const URL = 'https://example.com/desc'

async function update(...args: string[]) {
  return JSON.parse(await runListingsArgs(['series', 'update', '--id', SERIES, ...args]))
}

async function description() {
  const rows = await d1Query(`SELECT description FROM series WHERE id = '${SERIES}'`)
  return rows[0]?.description
}

beforeAll(async () => {
  await ensureLocalSchema()
  await d1Exec(
    `INSERT OR REPLACE INTO venues (id, name, city, source_url) ` +
    `VALUES ('${VENUE}', 'Test Desc Venue', 'Chandler', '${URL}')`)
  await d1Exec(
    `INSERT OR REPLACE INTO series (id, venue_id, name, category, tags, description, rrule, start_time, ` +
    `status, source_url) VALUES ('${SERIES}', '${VENUE}', 'Test Desc Mic', 'music_mic', '[]', ` +
    `'Tuesday open mic.', 'FREQ=WEEKLY;BYDAY=TU', '19:00', 'paused', '${URL}')`)
}, 300_000)

afterAll(async () => {
  await d1Exec(`DELETE FROM events WHERE series_id = '${SERIES}'`)
  await d1Exec(`DELETE FROM series WHERE id = '${SERIES}'`)
  await d1Exec(`DELETE FROM venues WHERE id = '${VENUE}'`)
})

describe('series update --description', { timeout: 240_000 }, () => {
  it('warns when an rrule change leaves the old day in the description', async () => {
    const out = await update('--rrule', 'FREQ=WEEKLY;BYDAY=SU')
    expect(out.warnings).toEqual([
      'description says "Tuesday" but the series runs on Sunday (FREQ=WEEKLY;BYDAY=SU)',
    ])
    expect(await description()).toBe('Tuesday open mic.')
  })

  it('writes the text, apostrophe included, with no warning for the right day', async () => {
    const text = "Sunday open mic and artist showcase at Good Time Charli's."
    const out = await update('--description', text)
    expect(out.updated).toBe(true)
    expect(out.warnings).toBeUndefined()
    expect(await description()).toBe(text)
  })

  it('an empty string clears it', async () => {
    await update('--description', '')
    expect(await description()).toBeNull()
  })
})
