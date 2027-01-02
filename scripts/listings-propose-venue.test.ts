/**
 * @scry.entry
 * id: code.stagebase-propose-venue-test~278d1be8
 * kind: code
 * status: active
 * weight: 0.4
 * tags: ["topic:stagebase", "stagebase", "topic:tests", "tests", "topic:geocoding", "geocoding"]
 * summary: >
 *   Integration test on local D1: `listings.mjs propose` with a new venue stores
 *   its coordinates, and still saves the listing when geocoding fails. The
 *   geocoder is a stub server on localhost.
 *   Also: propose new venue test, lat lng, STAGEBASE_GEOCODER_URL.
 * rationale: Without coordinates a venue's listings show no distance.
 * applies: changing propose, changing how new venues get coordinates
 * seeded_questions:
 *   - "Which test covers propose geocoding a new venue?"
 *   - "propose venue coordinates test"
 * @scry.entry.end
 */
import { mkdtempSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { d1Exec, d1Query, ensureLocalSchema, runListingsArgs } from './lib/local-d1'

const NAME = 'Test Propose Geocode Bar'
const dir = mkdtempSync(join(tmpdir(), 'sb-propose-venue-'))

let server: Server
let url: string
let reply: { status: number, body: unknown }

async function propose(address?: string) {
  const file = join(dir, 'candidate.json')
  writeFileSync(file, JSON.stringify({
    venue: { name: NAME, address, city: 'Mesa' },
    series: {
      name: 'Test Open Mic', category: 'music_mic', rrule: 'FREQ=WEEKLY;BYDAY=TU',
      start_time: '19:00', source_url: 'https://example.com/open-mic',
    },
  }))
  return JSON.parse(await runListingsArgs(['propose', file], { STAGEBASE_GEOCODER_URL: url }))
}

async function saved(out: { venue_id: string, series_id: string }) {
  const [row] = await d1Query(
    `SELECT v.address, v.lat, v.lng, s.status FROM venues v JOIN series s ON s.venue_id = v.id ` +
    `WHERE v.id = '${out.venue_id}' AND s.id = '${out.series_id}'`)
  return row
}

async function clean() {
  await d1Exec(`DELETE FROM series WHERE venue_id IN (SELECT id FROM venues WHERE name = '${NAME}')`)
  await d1Exec(`DELETE FROM venues WHERE name = '${NAME}'`)
}

beforeAll(async () => {
  server = createServer((_req, res) => {
    res.writeHead(reply.status, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(reply.body))
  })
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done))
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/search`
  await ensureLocalSchema()
  await clean()
}, 300_000)

afterAll(async () => {
  server.close()
  await clean()
}, 120_000)

describe('propose with a new venue', { timeout: 240_000 }, () => {
  it('stores the coordinates of its address', async () => {
    const matched = '9 E Main St, Mesa, 85201'
    reply = {
      status: 200,
      body: [{ class: 'building', lat: '33.415', lon: '-111.831', display_name: matched }],
    }
    const out = await propose('9 E Main St, Mesa, AZ 85201')
    expect(out).toMatchObject({ proposed: true, venue_coords: { lat: 33.415, lng: -111.831, matched } })
    expect(out.warning).toBeUndefined()
    expect(await saved(out)).toEqual(
      { address: '9 E Main St, Mesa, AZ 85201', lat: 33.415, lng: -111.831, status: 'pending' })
  })

  it('warns and still saves the listing when the geocoder fails', async () => {
    reply = { status: 503, body: {} }
    const out = await propose('9 E Main St, Mesa, AZ 85201')
    expect(out.proposed).toBe(true)
    expect(out.warning).toContain('Nominatim HTTP 503')
    expect(out.warning).toContain(`venue update --id ${out.venue_id}`)
    expect(await saved(out)).toMatchObject({ lat: null, lng: null, status: 'pending' })
  })

  it('warns when the address is not found, or there is none', async () => {
    reply = { status: 200, body: [] }
    const notFound = await propose('9 E Main St, Mesa, AZ 85201')
    expect(notFound.warning).toContain('address not found')
    expect(await saved(notFound)).toMatchObject({ lat: null, lng: null })
    const none = await propose()
    expect(none.warning).toContain('no address')
    expect(await saved(none)).toMatchObject({ address: null, lat: null, lng: null })
  })
})
