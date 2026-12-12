/**
 * Tests for src/lib/dates.ts
 *
 * Covers fmtTime (the canonical time formatter) and fmtTimeParts.
 */

import { describe, it, expect } from 'vitest'
import { fmtTime, fmtTimeParts } from './dates'
import { describeSchedule, type MonthlyDateRule } from './schedule'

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
