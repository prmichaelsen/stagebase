/**
 * @scry.entry
 * id: code.stagebase-listings-signup-time-test~92cbebdd
 * kind: code
 * status: active
 * weight: 0.3
 * tags: ["topic:stagebase", "stagebase", "topic:listings", "listings",
 *        "topic:signup-time", "signup-time", "series_schedule", "test"]
 * summary: >
 *   Integration test on local D1: record-check --signup-time on a proposed
 *   weekly series makes its series_schedule row, and a series that cannot
 *   hold a sign-up time is refused before any write. Also: listings.mjs,
 *   sign-up time, signupTime, rule_json, partial write.
 * rationale: >
 *   record-check once threw after the check was already written.
 * applies: >
 *   changing listings.mjs field flags, changing how series_schedule rows
 *   are made
 * seeded_questions:
 *   - "Which test covers --signup-time in listings.mjs?"
 * @scry.entry.end
 */

import { writeFileSync, rmSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { d1Exec, d1Query, ensureLocalSchema, runListingsArgs } from './lib/local-d1'

const VENUE = 'v_test_signup_q4m'
const WEEKLY = 's_test_signup_q4m'
const MONTHLY = 's_test_signup_mo_q4m'
const URL = 'https://example.com/signup'
const DIR = mkdtempSync(join(tmpdir(), 'sb-signup-'))

async function run(...args: string[]) {
  return JSON.parse(await runListingsArgs(args))
}

async function propose(id: string, rrule: string, startTime: string) {
  const file = join(DIR, `${id}.json`)
  writeFileSync(file, JSON.stringify({
    venue: { id: VENUE },
    series: {
      id, name: 'Test Signup Mic', category: 'music_mic', rrule, start_time: startTime,
      duration_min: 180, source_url: URL,
    },
  }))
  return run('propose', file)
}

function check(id: string) {
  return run('record-check', '--id', id, '--status', 'confirmed', '--source-url', URL,
    '--source-text', 'venue page', '--signup-time', '18:00', '--hosts', 'Reckless Band')
}

async function ruleOf(id: string) {
  const [row] = await d1Query(`SELECT rule_json FROM series_schedule WHERE series_id = '${id}'`)
  return row ? JSON.parse(row.rule_json as string) : null
}

async function cleanup() {
  for (const t of ['listing_checks', 'events', 'series_schedule']) {
    await d1Exec(`DELETE FROM ${t} WHERE series_id IN ('${WEEKLY}', '${MONTHLY}')`)
  }
  await d1Exec(`DELETE FROM series WHERE venue_id = '${VENUE}'`)
  await d1Exec(`DELETE FROM venues WHERE id = '${VENUE}'`)
}

beforeAll(async () => {
  await ensureLocalSchema()
  await cleanup()
  await d1Exec(
    `INSERT INTO venues (id, name, city, source_url) ` +
    `VALUES ('${VENUE}', 'Test Signup Venue', 'Mesa', '${URL}')`)
  await propose(WEEKLY, 'FREQ=WEEKLY;BYDAY=TH', '19:00')
  await propose(MONTHLY, 'FREQ=MONTHLY;BYDAY=1MO', '19:00')
}, 300_000)

afterAll(async () => {
  await cleanup()
  rmSync(DIR, { recursive: true, force: true })
}, 300_000)

describe('--signup-time', { timeout: 240_000 }, () => {
  it('record-check makes the schedule row for a proposed weekly series', async () => {
    expect(await ruleOf(WEEKLY)).toBeNull()
    const out = await check(WEEKLY)
    expect(out.recorded).toBe(true)
    expect(out.fields_updated.schedule_updated).toBe(true)
    expect(await ruleOf(WEEKLY)).toEqual({
      kind: 'weekly', everyWeeks: 1, days: [4], startDate: '2000-01-02',
      startTime: '19:00', signupTime: '18:00',
    })
  })

  it('series update changes the time in the row it made', async () => {
    const out = await run('series', 'update', '--id', WEEKLY, '--signup-time', '18:30')
    expect(out.schedule_updated).toBe(true)
    expect((await ruleOf(WEEKLY)).signupTime).toBe('18:30')
  })

  it('refuses a series that cannot hold one, and writes nothing', async () => {
    const error = await check(MONTHLY).then(() => null, e => e as { code: number; stdout: string })
    expect(error?.code).toBe(1)
    expect(JSON.parse(error!.stdout)).toMatchObject({ refused: true, written: false, series_id: MONTHLY })
    const [series] = await d1Query(
      `SELECT host_names, last_confirmed_at FROM series WHERE id = '${MONTHLY}'`)
    expect(series).toEqual({ host_names: null, last_confirmed_at: null })
    expect(await d1Query(`SELECT id FROM listing_checks WHERE series_id = '${MONTHLY}'`)).toEqual([])
    expect(await ruleOf(MONTHLY)).toBeNull()
  })
})
