/**
 * Tests for Phoenix-time helpers (todayPhoenix, phoenixDatePlusDays).
 *
 * Key invariant: Phoenix is UTC-7 year-round (no DST). From 5 pm Phoenix
 * time (00:00 UTC next day) onward, the UTC date is already tomorrow.
 * todayPhoenix() must return today's Phoenix date even when UTC has rolled
 * over to the next day.
 */

import { describe, it, expect, vi, afterEach } from 'vitest'
import { todayPhoenix, phoenixDatePlusDays } from './event-generator'

afterEach(() => {
  vi.useRealTimers()
})

describe('todayPhoenix', () => {
  it('returns Phoenix date at 2026-12-15T02:30:00Z (7:30 pm Dec 14 Phoenix)', () => {
    // UTC 2026-12-15T02:30Z = 2026-12-14T19:30 Phoenix (UTC-7)
    // So the Phoenix date should still be 2026-12-14, not 2026-12-15.
    vi.setSystemTime(new Date('2026-12-15T02:30:00Z'))
    expect(todayPhoenix()).toBe('2026-12-14')
  })

  it('returns Phoenix date at exactly midnight UTC (5 pm Phoenix)', () => {
    // UTC 2026-12-15T00:00Z = 2026-12-14T17:00 Phoenix — still Dec 14
    vi.setSystemTime(new Date('2026-12-15T00:00:00Z'))
    expect(todayPhoenix()).toBe('2026-12-14')
  })

  it('rolls over to next Phoenix day at 07:00 UTC (midnight Phoenix)', () => {
    // UTC 2026-12-15T07:00Z = 2026-12-15T00:00 Phoenix — now Dec 15
    vi.setSystemTime(new Date('2026-12-15T07:00:00Z'))
    expect(todayPhoenix()).toBe('2026-12-15')
  })

  it('handles midday Phoenix without issues', () => {
    // UTC 2026-12-15T18:00Z = 2026-12-15T11:00 Phoenix
    vi.setSystemTime(new Date('2026-12-15T18:00:00Z'))
    expect(todayPhoenix()).toBe('2026-12-15')
  })
})

describe('phoenixDatePlusDays', () => {
  it('adds 60 days to Phoenix today correctly', () => {
    // Phoenix date is 2026-12-14 at 02:30Z
    vi.setSystemTime(new Date('2026-12-15T02:30:00Z'))
    const result = phoenixDatePlusDays(60)
    // 2026-12-14 + 60 days = 2027-02-12
    expect(result).toBe('2027-02-12')
  })

  it('adds 14 days correctly', () => {
    vi.setSystemTime(new Date('2026-12-15T02:30:00Z'))
    // Phoenix today = 2026-12-14; +14 = 2026-12-28
    expect(phoenixDatePlusDays(14)).toBe('2026-12-28')
  })

  it('handles month boundary', () => {
    // Phoenix date is 2026-12-30 (UTC 2026-12-31T02:00Z)
    vi.setSystemTime(new Date('2026-12-31T02:00:00Z'))
    // 2026-12-30 + 3 = 2027-01-02
    expect(phoenixDatePlusDays(3)).toBe('2027-01-02')
  })
})

describe('home-page upcoming list includes tonight (regression)', () => {
  it('a Dec 14 event is still "upcoming" at 2026-12-15T02:30Z (7:30 pm Phoenix)', () => {
    // This mirrors the home page loader: today = todayPhoenix(), events are
    // fetched WHERE date >= today. At 7:30 pm Phoenix (UTC 02:30 next day),
    // today should be Dec 14, so a Dec 14 event is still included.
    vi.setSystemTime(new Date('2026-12-15T02:30:00Z'))
    const today = todayPhoenix()
    const eventDate = '2026-12-14'
    expect(eventDate >= today).toBe(true)
  })
})
