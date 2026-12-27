/**
 * @scry.entry
 * id: code.stagebase-venue-update-test~b5ade671
 * kind: code
 * status: active
 * weight: 0.4
 * tags: ["topic:stagebase", "stagebase", "topic:tests", "tests"]
 * summary: >
 *   Integration test of `listings.mjs venue update` on local D1.
 *   Also: venue address test.
 * rationale: Guards the venue write path.
 * applies: changing venue update
 * seeded_questions:
 *   - "Which test covers venue update?"
 *   - "venue update test"
 * @scry.entry.end
 */
/** Integration test: `venue update` on local D1. */

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { d1Exec, d1Query, ensureLocalSchema, runListingsArgs } from './lib/local-d1'

const VENUE = 'v_test_venue_q3m'

async function update(...args: string[]) {
  return JSON.parse(await runListingsArgs(['venue', 'update', '--id', VENUE, ...args]))
}

async function venue() {
  const rows = await d1Query(`SELECT address, lat, lng FROM venues WHERE id = '${VENUE}'`)
  return rows[0]
}

beforeAll(async () => {
  await ensureLocalSchema()
  await d1Exec(
    `INSERT OR REPLACE INTO venues (id, name, city) VALUES ('${VENUE}', 'Test Edit Venue', 'Mesa')`)
}, 300_000)

afterAll(async () => {
  await d1Exec(`DELETE FROM venues WHERE id = '${VENUE}'`)
})

describe('venue update', { timeout: 240_000 }, () => {
  it('writes the address and the given coordinates, apostrophe included', async () => {
    const out = await update('--address', "1 O'Neil St, Mesa, AZ 85205", '--lat', '33.4', '--lng', '-111.7')
    expect(out.updated).toBe(true)
    expect(out.warnings).toBeUndefined()
    expect(await venue()).toEqual({ address: "1 O'Neil St, Mesa, AZ 85205", lat: 33.4, lng: -111.7 })
  })

  it('clears the old coordinates when a new address has none', async () => {
    const out = await update('--address', '3731 E Main St, Mesa, AZ 85205')
    expect(out.warnings).toHaveLength(1)
    expect(await venue()).toEqual({ address: '3731 E Main St, Mesa, AZ 85205', lat: null, lng: null })
  })

  it('refuses a missing address and an unknown venue', async () => {
    await expect(update()).rejects.toThrow('needs --address')
    await expect(runListingsArgs(['venue', 'update', '--id', 'v_nope', '--address', '1 A St']))
      .rejects.toThrow('no venue with id v_nope')
  })
})
