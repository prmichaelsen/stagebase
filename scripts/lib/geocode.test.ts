/**
 * @scry.entry
 * id: code.stagebase-geocode-test~0abcd323
 * kind: code
 * status: active
 * weight: 0.4
 * tags: ["topic:stagebase", "stagebase", "topic:tests", "tests"]
 * summary: >
 *   Unit tests of the geocoder's search string and suite stripping.
 *   Also: searchQuery test.
 * rationale: Guards the Nominatim query shape.
 * applies: changing the geocoder
 * seeded_questions:
 *   - "Which test covers geocode searchQuery?"
 *   - "geocode test"
 * @scry.entry.end
 */
import { describe, expect, it } from 'vitest'
import { searchQuery, stripSuite } from './geocode.mjs'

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
