/**
 * Tests for the rrule expander behind the nightly event generator.
 *
 * Monthly nth-weekday support was added for Downside Up Open Mic Night
 * (s_598233fa, "every 2nd and 4th Thursday", stored as
 * FREQ=MONTHLY;BYDAY=2TH,4TH). Before it, any non-WEEKLY rrule produced
 * no events. Calendar facts used below: 2026-12-01 is a Tuesday, so the
 * December Thursdays are 3, 10, 17, 24 and 31.
 */

import { describe, it, expect } from 'vitest'
import { expandSeries, parseMonthlyByDay, rruleDates } from './event-generator'

describe('rruleDates — FREQ=MONTHLY;BYDAY nth weekday', () => {
  it('expands 2nd and 4th Thursday over a 90-day window', () => {
    expect(rruleDates('FREQ=MONTHLY;BYDAY=2TH,4TH', '2026-12-16', '2027-03-16')).toEqual([
      '2026-12-24',
      '2027-01-14', '2027-01-28',
      '2027-02-11', '2027-02-25',
      '2027-03-11',
    ])
  })

  it('never lands on a 5th Thursday (what INTERVAL=2 would get wrong)', () => {
    const dates = rruleDates('FREQ=MONTHLY;BYDAY=2TH,4TH', '2026-12-01', '2026-12-31')
    expect(dates).toEqual(['2026-12-10', '2026-12-24'])
    expect(dates).not.toContain('2026-12-31')
  })

  it('includes the window endpoints', () => {
    expect(rruleDates('FREQ=MONTHLY;BYDAY=2TH', '2026-12-10', '2026-12-10')).toEqual(['2026-12-10'])
  })

  it('expands first Friday across a year boundary', () => {
    expect(rruleDates('FREQ=MONTHLY;BYDAY=1FR', '2026-12-05', '2027-02-28')).toEqual([
      '2027-01-01', '2027-02-05',
    ])
  })

  it('expands -1 as the last weekday of the month', () => {
    expect(rruleDates('FREQ=MONTHLY;BYDAY=-1FR', '2026-12-01', '2026-12-31')).toEqual(['2026-12-25'])
  })

  it('handles mixed weekdays and an RRULE: prefix', () => {
    // Dec 2026: 1st Monday = 7th, 3rd Wednesday = 16th
    expect(rruleDates('RRULE:FREQ=MONTHLY;BYDAY=1MO,3WE', '2026-12-01', '2026-12-31')).toEqual([
      '2026-12-07', '2026-12-16',
    ])
  })

  it('accepts a leading + on the ordinal', () => {
    expect(rruleDates('FREQ=MONTHLY;BYDAY=+2TH', '2026-12-01', '2026-12-31')).toEqual(['2026-12-10'])
  })

  it.each([
    ['5th weekday', 'FREQ=MONTHLY;BYDAY=5TH'],
    ['bare weekday', 'FREQ=MONTHLY;BYDAY=TH'],
    ['INTERVAL>1', 'FREQ=MONTHLY;INTERVAL=2;BYDAY=1FR'],
    ['BYMONTHDAY', 'FREQ=MONTHLY;BYMONTHDAY=15'],
    ['one bad token', 'FREQ=MONTHLY;BYDAY=2TH,XX'],
  ])('generates nothing for unsupported %s', (_label, rrule) => {
    expect(rruleDates(rrule, '2026-12-01', '2027-03-01')).toEqual([])
  })
})

describe('rruleDates — FREQ=WEEKLY unchanged', () => {
  it('expands a weekly rule', () => {
    expect(rruleDates('FREQ=WEEKLY;BYDAY=WE', '2026-12-16', '2026-12-30')).toEqual([
      '2026-12-16', '2026-12-23', '2026-12-30',
    ])
  })

  it('INTERVAL=2 gives every other week, independent of the window start', () => {
    const a = rruleDates('FREQ=WEEKLY;INTERVAL=2;BYDAY=SU', '2026-12-01', '2027-01-31')
    const b = rruleDates('FREQ=WEEKLY;INTERVAL=2;BYDAY=SU', '2026-12-08', '2027-01-31')
    expect(a.length).toBeGreaterThanOrEqual(4)
    for (let i = 1; i < a.length; i++) {
      const gap = (Date.parse(a[i]) - Date.parse(a[i - 1])) / 86_400_000
      expect(gap).toBe(14)
    }
    expect(b).toEqual(a.filter(d => d >= '2026-12-08'))
  })

  it('returns nothing for a null or unknown rrule', () => {
    expect(rruleDates(null, '2026-12-01', '2026-12-31')).toEqual([])
    expect(rruleDates('FREQ=DAILY', '2026-12-01', '2026-12-31')).toEqual([])
  })
})

describe('parseMonthlyByDay', () => {
  it('groups ordinals by weekday', () => {
    const m = parseMonthlyByDay('FREQ=MONTHLY;BYDAY=2TH,4TH')
    expect(m && [...m.entries()]).toEqual([[4, [2, 4]]])
  })

  it('returns null without BYDAY', () => {
    expect(parseMonthlyByDay('FREQ=MONTHLY;BYMONTHDAY=1')).toBeNull()
  })
})

describe('expandSeries — monthly series', () => {
  it('builds event specs for Downside Up (2nd and 4th Thursday, 8 PM, 180 min)', () => {
    const specs = expandSeries({
      id: 's_598233fa', venue_id: 'v_d163b632', name: 'Downside Up Open Mic Night',
      category: 'music_mic', tags: '[]', rrule: 'FREQ=MONTHLY;BYDAY=2TH,4TH',
      start_time: '20:00', duration_min: 180,
    }, '2026-12-16', '2027-01-31')
    expect(specs.map(s => s.date)).toEqual(['2026-12-24', '2027-01-14', '2027-01-28'])
    expect(specs[0]).toMatchObject({ series_id: 's_598233fa', start_time: '20:00', end_time: '23:00' })
  })
})
