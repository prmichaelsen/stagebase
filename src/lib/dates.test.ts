/**
 * Tests for src/lib/dates.ts
 *
 * Covers fmtTime (the canonical time formatter), fmtTimeParts, fmtDate,
 * and parseDateLocal. The weekday tests pin correct weekday output for
 * 2026-12-14 (a Monday) — the Phoenix/UTC boundary check that caught
 * the off-by-one bug where new Date('YYYY-MM-DD') (midnight UTC) would
 * show Sunday in Phoenix (UTC-7).
 */

import { describe, it, expect } from 'vitest'
import { fmtTime, fmtTimeParts, fmtDate, parseDateLocal } from './dates'
import { describeSchedule, type MonthlyDateRule } from './schedule'

// ── parseDateLocal / fmtDate — Phoenix timezone boundary ─────────────────────
//
// 2026-12-14 is a Monday. Without the fix, `new Date('2026-12-14')` parses as
// midnight UTC, which in Phoenix (UTC-7) is Sunday evening → getDay() returns 0
// (Sunday). With the fix (noon UTC), it always lands on Monday in Phoenix.
//
// These tests run in Vitest under Node, whose timezone matches the CI server,
// which may be UTC — the exact environment where the bug manifests.

describe('parseDateLocal — Phoenix boundary', () => {
  it('2026-12-14 is a Monday (dow=1, dayShort=Mon)', () => {
    const r = parseDateLocal('2026-12-14')
    expect(r.dow).toBe(1)
    expect(r.dayShort).toBe('Mon')
  })

  it('2026-12-13 is a Sunday (dow=0, dayShort=Sun)', () => {
    const r = parseDateLocal('2026-12-13')
    expect(r.dow).toBe(0)
    expect(r.dayShort).toBe('Sun')
  })

  it('2026-12-15 is a Tuesday (dow=2, dayShort=Tue)', () => {
    const r = parseDateLocal('2026-12-15')
    expect(r.dow).toBe(2)
    expect(r.dayShort).toBe('Tue')
  })
})

describe('fmtDate — Phoenix boundary', () => {
  it('2026-12-14 formats as "Mon Dec 14"', () => {
    expect(fmtDate('2026-12-14')).toBe('Mon Dec 14')
  })

  it('2026-12-13 formats as "Sun Dec 13"', () => {
    expect(fmtDate('2026-12-13')).toBe('Sun Dec 13')
  })
})

// ── fmtTime ───────────────────────────────────────────────────────────────────

describe('fmtTime', () => {
  it('"19:00" → "7 PM" (on the hour, no :00)', () => {
    expect(fmtTime('19:00')).toBe('7 PM')
  })

  it('"18:30" → "6:30 PM"', () => {
    expect(fmtTime('18:30')).toBe('6:30 PM')
  })

  it('"00:15" → "12:15 AM"', () => {
    expect(fmtTime('00:15')).toBe('12:15 AM')
  })

  it('"12:00" → "12 PM" (noon, no :00)', () => {
    expect(fmtTime('12:00')).toBe('12 PM')
  })

  it('"00:00" → "12 AM" (midnight)', () => {
    expect(fmtTime('00:00')).toBe('12 AM')
  })

  it('"09:05" → "9:05 AM"', () => {
    expect(fmtTime('09:05')).toBe('9:05 AM')
  })

  it('null → "TBA"', () => {
    expect(fmtTime(null)).toBe('TBA')
  })

  it('undefined → "TBA"', () => {
    expect(fmtTime(undefined)).toBe('TBA')
  })
})

// ── fmtTimeParts ─────────────────────────────────────────────────────────────

describe('fmtTimeParts', () => {
  it('"19:00" → ["7", "PM"] (no :00 in hm)', () => {
    expect(fmtTimeParts('19:00')).toEqual(['7', 'PM'])
  })

  it('"18:30" → ["6:30", "PM"]', () => {
    expect(fmtTimeParts('18:30')).toEqual(['6:30', 'PM'])
  })

  it('null → ["TBA", ""]', () => {
    expect(fmtTimeParts(null)).toEqual(['TBA', ''])
  })
})

// ── fmtDate weekday boundary ─────────────────────────────────────────────────
// 2026-12-14 is a Monday. If a date-only string is parsed as midnight UTC
// and then formatted in Phoenix time (UTC-7), it would show Sunday Dec 13.
// parseDateLocal uses T12:00:00 (noon) so the weekday is always unambiguous.

describe('fmtDate weekday output', () => {
  it('2026-12-14 is Monday, not Sunday (Phoenix/UTC boundary)', () => {
    expect(fmtDate('2026-12-14')).toBe('Mon Dec 14')
  })

  it('2026-12-13 is Sunday', () => {
    expect(fmtDate('2026-12-13')).toBe('Sun Dec 13')
  })

  it('2026-12-15 is Tuesday', () => {
    expect(fmtDate('2026-12-15')).toBe('Tue Dec 15')
  })

  it('2026-12-21 is Monday (next week)', () => {
    expect(fmtDate('2026-12-21')).toBe('Mon Dec 21')
  })
})

describe('parseDateLocal weekday output', () => {
  it('2026-12-14 dow=1 (Monday)', () => {
    expect(parseDateLocal('2026-12-14').dow).toBe(1)
  })

  it('2026-12-13 dow=0 (Sunday)', () => {
    expect(parseDateLocal('2026-12-13').dow).toBe(0)
  })

  it('2026-12-14 dayShort="Mon"', () => {
    expect(parseDateLocal('2026-12-14').dayShort).toBe('Mon')
  })

  it('2026-01-01 is a Thursday (dow=4)', () => {
    // 2026-01-01 = Thursday
    expect(parseDateLocal('2026-01-01').dow).toBe(4)
  })
})

// ── When summary (ListMicFlow integration) ────────────────────────────────────

describe('When summary sign-up time', () => {
  it('formats signup 18:30 as "Sign-up 6:30 PM" (not "Sign-up 18:30")', () => {
    const rule: MonthlyDateRule = {
      kind:        'monthly',
      everyMonths: 1,
      by:          'date',
      dates:       [1, 15, 30],
      startTime:   '19:00',
      signupTime:  '18:30',
    }
    // describeSchedule uses startTime, not signupTime — so check fmtTime directly
    // as ListMicFlow does: `Sign-up ${fmtTime(schedule.signupTime)}`
    const signupLabel = rule.signupTime ? `Sign-up ${fmtTime(rule.signupTime)}. Tap to change.` : 'Tap to change.'
    expect(signupLabel).toBe('Sign-up 6:30 PM. Tap to change.')
  })

  it('sign-up time on the hour renders without :00', () => {
    const signupLabel = `Sign-up ${fmtTime('19:00')}. Tap to change.`
    expect(signupLabel).toBe('Sign-up 7 PM. Tap to change.')
  })

  it('describeSchedule still returns "7 PM" for 19:00 start time', () => {
    const rule: MonthlyDateRule = {
      kind:        'monthly',
      everyMonths: 1,
      by:          'date',
      dates:       [1, 15, 30],
      startTime:   '19:00',
      signupTime:  '18:30',
    }
    expect(describeSchedule(rule)).toBe('The 1st, 15th, and 30th of every month, 7 PM')
  })
})
