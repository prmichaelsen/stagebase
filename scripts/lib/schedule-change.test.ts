// Unit tests for scripts/lib/schedule-change.mjs
// (code.stagebase-listings-schedule-change~3ba239b4).
import { describe, it, expect } from 'vitest'
import {
  parseWeeklyRrule, weeklyRuleJson, ruleJsonWithStartTime, ruleJsonWithSignupTime, weeklyDates,
  endTime, urlGuardApplies,
} from './schedule-change.mjs'
import { validateFields } from './field-changes.mjs'

describe('parseWeeklyRrule', () => {
  it('parses weekly and biweekly rules', () => {
    expect(parseWeeklyRrule('FREQ=WEEKLY;BYDAY=SU')).toEqual({ everyWeeks: 1, days: [0] })
    expect(parseWeeklyRrule('FREQ=WEEKLY;INTERVAL=2;BYDAY=TH,MO')).toEqual({ everyWeeks: 2, days: [1, 4] })
    expect(parseWeeklyRrule('freq=weekly;byday=su')).toEqual({ everyWeeks: 1, days: [0] })
  })
  it('refuses monthly, ordinal and malformed rules', () => {
    expect(parseWeeklyRrule('FREQ=MONTHLY;BYDAY=3SU').error).toMatch(/WEEKLY/)
    expect(parseWeeklyRrule('FREQ=WEEKLY;BYDAY=3SU').error).toMatch(/plain weekday/)
    expect(parseWeeklyRrule('FREQ=WEEKLY').error).toMatch(/BYDAY/)
    expect(parseWeeklyRrule('FREQ=WEEKLY;INTERVAL=0;BYDAY=SU').error).toMatch(/INTERVAL/)
    expect(parseWeeklyRrule('FREQ=WEEKLY;COUNT=3;BYDAY=SU').error).toMatch(/COUNT/)
  })
})

describe('weeklyRuleJson', () => {
  const old = JSON.stringify({ kind: 'weekly', everyWeeks: 2, days: [0], startDate: '2000-01-09', startTime: '20:00', signupTime: '20:00' })
  it('sets the new interval, days and time and keeps the anchor', () => {
    expect(JSON.parse(weeklyRuleJson(old, { everyWeeks: 1, days: [0] }, '19:00'))).toEqual({
      kind: 'weekly', everyWeeks: 1, days: [0], startDate: '2000-01-09', startTime: '19:00', signupTime: '19:00',
    })
  })
  it('keeps a signup time that differed from the start time', () => {
    const o = JSON.stringify({ kind: 'weekly', everyWeeks: 1, days: [2], startDate: '2000-01-02', startTime: '20:00', signupTime: '19:30' })
    expect(JSON.parse(weeklyRuleJson(o, { everyWeeks: 1, days: [2] }, '21:00')).signupTime).toBe('19:30')
  })
  it('replaces a monthly rule with a weekly one on the epoch anchor', () => {
    const m = JSON.stringify({ kind: 'monthly', everyMonths: 1, by: 'weekday', weeks: [3], day: 0, startTime: '18:00', signupTime: '18:00' })
    expect(JSON.parse(weeklyRuleJson(m, { everyWeeks: 1, days: [0] }, '18:00')).startDate).toBe('2000-01-02')
  })
})

describe('ruleJsonWithStartTime', () => {
  it('moves start time and a signup time that tracked it', () => {
    const r = JSON.stringify({ kind: 'weekly', everyWeeks: 1, days: [0], startDate: '2000-01-02', startTime: '20:00', signupTime: '20:00' })
    const out = JSON.parse(ruleJsonWithStartTime(r, '19:00')!)
    expect(out.startTime).toBe('19:00')
    expect(out.signupTime).toBe('19:00')
  })
})

describe('weeklyDates', () => {
  it('weekly Sunday gives every Sunday (Dec 20 and Dec 27, 2026)', () => {
    expect(weeklyDates({ everyWeeks: 1, days: [0] }, '2026-12-19', '2027-01-03'))
      .toEqual(['2026-12-20', '2026-12-27', '2027-01-03'])
  })
  it('biweekly Sunday on the epoch anchor skips alternate weeks, like the cron', () => {
    const d = weeklyDates({ everyWeeks: 2, days: [0] }, '2027-02-01', '2027-03-10')
    expect(d).toEqual(['2027-02-07', '2027-02-21', '2027-03-07'])
  })
})

describe('endTime', () => {
  it('adds duration and wraps midnight', () => {
    expect(endTime('19:00', 180)).toBe('22:00')
    expect(endTime('23:30', 90)).toBe('01:00')
    expect(endTime(null, 60)).toBeNull()
  })
})

describe('urlGuardApplies', () => {
  it('applies to confirmed and likely unless browser-verified', () => {
    expect(urlGuardApplies('confirmed', false)).toBe(true)
    expect(urlGuardApplies('likely', false)).toBe(true)
    expect(urlGuardApplies('confirmed', true)).toBe(false)
    expect(urlGuardApplies('unverified', false)).toBe(false)
    expect(urlGuardApplies('cancelled', false)).toBe(false)
  })
})

describe('validateFields', () => {
  it('checks time, duration and rrule', () => {
    expect(validateFields({ start_time: '19:00', duration_min: '180', rrule: 'FREQ=WEEKLY;BYDAY=SU' })).toBeNull()
    expect(validateFields({ start_time: '7pm' })).toMatch(/HH:MM/)
    expect(validateFields({ duration_min: '0' })).toMatch(/duration/)
    expect(validateFields({ rrule: 'FREQ=DAILY' })).toMatch(/--rrule/)
  })
})

describe('ruleJsonWithSignupTime', () => {
  it('sets the sign-up time and leaves the start time', () => {
    const r = JSON.stringify({ kind: 'weekly', everyWeeks: 1, days: [2], startDate: '2000-01-02', startTime: '19:30', signupTime: '19:30' })
    const out = JSON.parse(ruleJsonWithSignupTime(r, '19:00')!)
    expect(out.signupTime).toBe('19:00')
    expect(out.startTime).toBe('19:30')
  })
  it('returns null for unreadable JSON', () => {
    expect(ruleJsonWithSignupTime('not json', '19:00')).toBeNull()
  })
})

describe('validateFields — signup time and hosts', () => {
  it('accepts HH:MM and rejects other shapes', () => {
    expect(validateFields({ signup_time: '19:00' })).toBeNull()
    expect(validateFields({ signup_time: '7pm' })).toMatch(/--signup-time/)
  })
  it('accepts host names and an empty value, rejects over 200 characters', () => {
    expect(validateFields({ hosts: 'Kris Kerb, Derek McDannald' })).toBeNull()
    expect(validateFields({ hosts: '' })).toBeNull()
    expect(validateFields({ hosts: 'x'.repeat(201) })).toMatch(/--hosts/)
  })
})
