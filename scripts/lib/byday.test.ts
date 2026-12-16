/**
 * Tests for the BYDAY overlap rule used by listings.mjs `propose`
 * near-duplicate checks. The old check matched BYDAY=([A-Z,]+), which
 * missed ordinal forms like FREQ=MONTHLY;BYDAY=2TH,4TH entirely.
 */

import { describe, it, expect } from 'vitest'
// @ts-expect-error plain .mjs module without type declarations
import { byDayOverlaps, parseByDayTokens } from './byday.mjs'

describe('parseByDayTokens', () => {
  it('parses plain and ordinal tokens', () => {
    expect(parseByDayTokens('FREQ=WEEKLY;BYDAY=MO,WE')).toEqual([
      { ord: null, day: 'MO' }, { ord: null, day: 'WE' },
    ])
    expect(parseByDayTokens('FREQ=MONTHLY;BYDAY=2TH,4TH')).toEqual([
      { ord: 2, day: 'TH' }, { ord: 4, day: 'TH' },
    ])
    expect(parseByDayTokens('FREQ=MONTHLY;BYDAY=-1FR')).toEqual([{ ord: -1, day: 'FR' }])
  })

  it('returns [] without BYDAY', () => {
    expect(parseByDayTokens('FREQ=MONTHLY;BYMONTHDAY=1')).toEqual([])
    expect(parseByDayTokens(null)).toEqual([])
  })
})

describe('byDayOverlaps', () => {
  it.each([
    ['same monthly rule', 'FREQ=MONTHLY;BYDAY=2TH,4TH', 'FREQ=MONTHLY;BYDAY=2TH,4TH', true],
    ['shared ordinal', 'FREQ=MONTHLY;BYDAY=2TH,4TH', 'FREQ=MONTHLY;BYDAY=4TH', true],
    ['weekly vs monthly same weekday', 'FREQ=WEEKLY;BYDAY=TH', 'FREQ=MONTHLY;BYDAY=2TH,4TH', true],
    ['weekly lists sharing a day', 'FREQ=WEEKLY;BYDAY=MO,WE', 'FREQ=WEEKLY;BYDAY=WE', true],
    ['different ordinals', 'FREQ=MONTHLY;BYDAY=1TH', 'FREQ=MONTHLY;BYDAY=3TH', false],
    ['different weekdays', 'FREQ=MONTHLY;BYDAY=2TH', 'FREQ=WEEKLY;BYDAY=FR', false],
    ['existing has no BYDAY', 'FREQ=MONTHLY;BYDAY=2TH', 'FREQ=MONTHLY;BYMONTHDAY=8', false],
  ])('%s', (_label, a, b, expected) => {
    expect(byDayOverlaps(a, b)).toBe(expected)
    expect(byDayOverlaps(b, a)).toBe(expected)
  })
})
