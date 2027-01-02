/**
 * @scry.entry
 * id: code.stagebase-geocode-test~0abcd323
 * kind: code
 * status: active
 * weight: 0.4
 * tags: ["topic:stagebase", "stagebase", "topic:tests", "tests"]
 * summary: >
 *   Unit tests of the geocoder's search string, suite stripping and choice of
 *   match. Also: searchQuery test, pickMatch test.
 * rationale: Guards the Nominatim query shape.
 * applies: changing the geocoder
 * seeded_questions:
 *   - "Which test covers geocode searchQuery?"
 *   - "geocode test"
 * @scry.entry.end
 */
import { describe, expect, it } from 'vitest'
import { pickMatch, searchQuery, stripSuite } from './geocode.mjs'

describe('searchQuery', () => {
  it('names the city once when the address already ends in city, state and zip', () => {
    expect(searchQuery('3731 E Main St, Mesa, AZ 85205', 'Mesa'))
      .toBe('3731 E Main St, Mesa, AZ, USA')
  })

  it('adds the city to a street-only address', () => {
    expect(searchQuery('70 W Warner Rd', 'Chandler')).toBe('70 W Warner Rd, Chandler, AZ, USA')
  })

  it('keeps a street named after the city', () => {
    expect(searchQuery('100 W Mesa Dr', 'Mesa')).toBe('100 W Mesa Dr, Mesa, AZ, USA')
  })

  it('strips a suite number', () => {
    expect(stripSuite('1 E Main St Ste B-5, Mesa, AZ, USA')).toBe('1 E Main St, Mesa, AZ, USA')
  })
})

describe('pickMatch', () => {
  // Nominatim's answers for two Valley venues, 2027-01-02.
  const road = { class: 'highway', lat: '33.6107', lon: '-112.1687', address: { postcode: '85306' }, display_name: 'West Thunderbird Road' }
  const house = (lon: string, postcode: string) =>
    ({ class: 'place', lat: '33.42', lon, address: { postcode }, display_name: `930, East University Drive, ${postcode}` })

  it('does not take the middle of the road for a house number', () => {
    expect(pickMatch([road], '85306')).toBeNull()
  })

  it('prefers the match in the zip of the address', () => {
    const results = [house('-111.8999', '85281'), house('-111.9257', '85288')]
    expect(pickMatch(results, '85288')?.lng).toBe(-111.9257)
    expect(pickMatch(results, undefined)?.lng).toBe(-111.8999)
  })
})
