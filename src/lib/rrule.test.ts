/**
 * Tests for the shared rrule label helpers (src/lib/rrule.ts) and the
 * calendar day counts that go through rruleDates.
 *
 * Live monthly series these cover: s_a0461f9b First Friday Poetry
 * (FREQ=MONTHLY;BYDAY=1FR), s_86c61626 Yucca Tap Room Blues Jam (3SU),
 * s_598233fa Downside Up (2TH,4TH). Calendar facts: 2026-12-01 is a
 * Tuesday, so the December Thursdays are 3, 10, 17, 24 and 31.
 */

import { describe, it, expect } from 'vitest'
import {
  parseRrule, rruleRecurrenceLabel, rruleDaysPhrase, rruleDayChips, rruleCadence,
} from './rrule'
import { seriesCountForDate, seriesCountsInRange } from '../utils/calendarUtils'
import type { Series } from '../utils/types'

const DOWNSIDE = 'FREQ=MONTHLY;BYDAY=2TH,4TH'
const FIRST_FRI = 'FREQ=MONTHLY;BYDAY=1FR'

describe('parseRrule', () => {
  it('reads weekly days and interval', () => {
    expect(parseRrule('FREQ=WEEKLY;INTERVAL=2;BYDAY=SU')).toEqual({ freq: 'weekly', interval: 2, days: [0] })
  })
  it('reads monthly ordinals grouped by weekday', () => {
    expect(parseRrule(DOWNSIDE)).toEqual({ freq: 'monthly', interval: 1, byDay: [{ day: 4, weeks: [2, 4] }] })
  })
  it('strips an RRULE: prefix', () => {
    expect(parseRrule('RRULE:' + FIRST_FRI)?.freq).toBe('monthly')
  })
  it('rejects rules it does not understand', () => {
    expect(parseRrule('FREQ=MONTHLY;BYDAY=5FR')).toBeNull()
    expect(parseRrule('FREQ=MONTHLY;BYMONTHDAY=1')).toBeNull()
    expect(parseRrule('FREQ=WEEKLY;BYDAY=2TH')).toBeNull()
    expect(parseRrule('FREQ=DAILY')).toBeNull()
    expect(parseRrule(null)).toBeNull()
  })
})

describe('rruleRecurrenceLabel (series page)', () => {
  it('weekly', () => {
    expect(rruleRecurrenceLabel('FREQ=WEEKLY;BYDAY=TH')).toBe('Every Thursday')
    expect(rruleRecurrenceLabel('FREQ=WEEKLY;BYDAY=MO,FR')).toBe('Every Monday, Friday')
    expect(rruleRecurrenceLabel('FREQ=WEEKLY;INTERVAL=2;BYDAY=SU')).toBe('Every other Sunday')
  })
  it('monthly nth weekday', () => {
    expect(rruleRecurrenceLabel(FIRST_FRI)).toBe('1st Friday of every month')
    expect(rruleRecurrenceLabel(DOWNSIDE)).toBe('2nd and 4th Thursday of every month')
    expect(rruleRecurrenceLabel('FREQ=MONTHLY;BYDAY=-1FR')).toBe('Last Friday of every month')
    expect(rruleRecurrenceLabel('FREQ=MONTHLY;BYDAY=1FR,3SA'))
      .toBe('1st Friday and 3rd Saturday of every month')
  })
  it('never says just "Monthly" or guesses for an unknown rule', () => {
    expect(rruleRecurrenceLabel('FREQ=MONTHLY')).toBeNull()
    expect(rruleRecurrenceLabel('FREQ=MONTHLY;BYMONTHDAY=15')).toBeNull()
  })
})

describe('rruleDaysPhrase (host chat, host page)', () => {
  it('weekly is plural days', () => {
    expect(rruleDaysPhrase('FREQ=WEEKLY;BYDAY=TH')).toBe('Thursdays')
  })
  it('monthly names the weeks, never "weekly"', () => {
    expect(rruleDaysPhrase(DOWNSIDE)).toBe('2nd and 4th Thursdays of the month')
    expect(rruleDaysPhrase(FIRST_FRI)).toBe('1st Fridays of the month')
    expect(rruleDaysPhrase(DOWNSIDE)).not.toMatch(/weekly/i)
  })
  it('unknown → null', () => {
    expect(rruleDaysPhrase('FREQ=MONTHLY;BYMONTHDAY=1')).toBeNull()
  })
})

describe('rruleDayChips (by-venue, OG)', () => {
  it('weekly short days', () => {
    expect(rruleDayChips('FREQ=WEEKLY;BYDAY=MO,WE')).toEqual(['Mon', 'Wed'])
  })
  it('monthly is one chip per weekday, never blank', () => {
    expect(rruleDayChips(DOWNSIDE)).toEqual(['2nd & 4th Thu'])
    expect(rruleDayChips('FREQ=MONTHLY;BYDAY=3SU')).toEqual(['3rd Sun'])
  })
})

describe('rruleCadence (OG card)', () => {
  it('does not call a monthly series "Every week"', () => {
    expect(rruleCadence('FREQ=WEEKLY;BYDAY=TH')).toBe('Every week')
    expect(rruleCadence(DOWNSIDE)).toBe('2nd & 4th of the month')
    expect(rruleCadence('FREQ=MONTHLY;BYDAY=1FR,3SA')).toBe('Monthly')
    expect(rruleCadence('FREQ=MONTHLY;BYMONTHDAY=1')).toBeNull()
  })
})

function series(id: string, rrule: string, extra: Partial<Series> = {}): Series {
  return { id, rrule, status: 'active', category: 'comedy_mic', ...extra } as Series
}

describe('calendar counts (InfiniteStrip, MonthPicker)', () => {
  const list = [series('s_598233fa', DOWNSIDE), series('weekly-th', 'FREQ=WEEKLY;BYDAY=TH')]

  it('marks 2026-12-24 (4th Thu) for a 2TH,4TH series and not 2026-12-31', () => {
    expect(seriesCountForDate([list[0]], '2026-12-24', 'all')).toBe(1)
    expect(seriesCountForDate([list[0]], '2026-12-31', 'all')).toBe(0)
    expect(seriesCountForDate([list[0]], '2026-12-17', 'all')).toBe(0)
  })

  it('counts weekly and monthly together over a month', () => {
    const c = seriesCountsInRange(list, '2026-12-01', '2026-12-31', 'all')
    expect(c['2026-12-10']).toBe(2)
    expect(c['2026-12-24']).toBe(2)
    expect(c['2026-12-31']).toBe(1)
    expect(c['2026-12-30']).toBeUndefined()
  })

  it('respects bi-weekly intervals instead of every matching weekday', () => {
    const bi = [series('bi', 'FREQ=WEEKLY;INTERVAL=2;BYDAY=SU')]
    const c = seriesCountsInRange(bi, '2026-12-01', '2026-12-31', 'all')
    expect(Object.keys(c)).toHaveLength(2)
  })

  it('skips inactive series and other categories', () => {
    const l = [series('a', DOWNSIDE, { status: 'pending' } as Partial<Series>),
               series('b', DOWNSIDE, { category: 'blues_jam' })]
    expect(seriesCountForDate(l, '2026-12-24', 'all')).toBe(1)
    expect(seriesCountForDate(l, '2026-12-24', 'comedy_mic')).toBe(0)
  })
})
