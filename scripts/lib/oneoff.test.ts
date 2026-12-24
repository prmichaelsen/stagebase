/**
 * Unit tests for scripts/lib/oneoff.mjs: reading a one-off candidate's
 * dates, the stored rule, and the comparison with what a venue already has.
 * The fixture is the case that asked for this: the Turquoise Wine Bar
 * poetry open mic of Thursday Jan 14, 2027, 18:00, proposed while a pending
 * recurring series (FREQ=MONTHLY;BYDAY=2TH) sits at the same venue.
 */
import { describe, it, expect } from 'vitest'
import {
  parseOneoffDates, oneoffRuleJson, oneoffDatesOf, compareWithVenue,
  // @ts-expect-error plain .mjs helper, no types
} from './oneoff.mjs'
// @ts-expect-error plain .mjs helper, no types
import { scheduleMismatches } from './schedule-drift.mjs'
import { expandRule, type ScheduleRule } from '../../src/lib/schedule'

const TODAY = '2026-12-24'
const base = { name: 'Poetry Open Mic', start_time: '18:00' }

describe('parseOneoffDates', () => {
  it('no date field at all: null (the candidate is not a one-off)', () => {
    expect(parseOneoffDates({ ...base }, TODAY)).toBeNull()
    expect(parseOneoffDates({ ...base, rrule: 'FREQ=WEEKLY;BYDAY=TU' }, TODAY)).toBeNull()
  })

  it('series.dates with the Turquoise date', () => {
    expect(parseOneoffDates({ ...base, dates: ['2027-01-14'] }, TODAY)).toEqual({ dates: ['2027-01-14'] })
  })

  it('series.date as one string', () => {
    expect(parseOneoffDates({ ...base, date: '2027-01-14' }, TODAY)).toEqual({ dates: ['2027-01-14'] })
  })

  it('sorts and removes repeats', () => {
    const r = parseOneoffDates({ ...base, dates: ['2027-03-11', '2027-01-14', '2027-03-11'] }, TODAY)
    expect(r).toEqual({ dates: ['2027-01-14', '2027-03-11'] })
  })

  it('today is allowed, yesterday is refused', () => {
    expect(parseOneoffDates({ ...base, dates: [TODAY] }, TODAY)).toEqual({ dates: [TODAY] })
    expect(parseOneoffDates({ ...base, dates: ['2026-12-23'] }, TODAY).error).toMatch(/in the past/)
  })

  it('refuses dates that are not real or not YYYY-MM-DD', () => {
    for (const bad of ['2027-02-30', '2027-13-01', 'Jan 14, 2027', '2027-1-14', 20270114, null]) {
      expect(parseOneoffDates({ ...base, dates: [bad] }, TODAY).error).toMatch(/not a real YYYY-MM-DD date/)
    }
  })

  it('refuses a non-array and an empty array', () => {
    expect(parseOneoffDates({ ...base, dates: '2027-01-14' }, TODAY).error).toMatch(/must be an array/)
    expect(parseOneoffDates({ ...base, dates: [] }, TODAY).error).toMatch(/empty/)
  })

  it('a one-off needs a start time', () => {
    expect(parseOneoffDates({ name: 'x', dates: ['2027-01-14'] }, TODAY).error).toMatch(/start_time/)
    expect(parseOneoffDates({ name: 'x', dates: ['2027-01-14'], start_time: '6pm' }, TODAY).error).toMatch(/start_time/)
  })
})

describe('the stored rule', () => {
  it('is a oneoff ScheduleRule that the cron expands to exactly its dates', () => {
    const json = oneoffRuleJson(['2027-01-14'], '18:00')
    expect(JSON.parse(json)).toEqual({ kind: 'oneoff', dates: ['2027-01-14'], startTime: '18:00', signupTime: '18:00' })
    // Same call the nightly cron makes (src/cron-handler.ts): no Feb 11, no Mar 11.
    expect(expandRule(JSON.parse(json) as ScheduleRule, TODAY, 90)).toEqual(['2027-01-14'])
    expect(expandRule(JSON.parse(json) as ScheduleRule, '2027-01-15', 90)).toEqual([])
  })

  it('oneoffDatesOf reads the dates back, and is null for other rules', () => {
    expect(oneoffDatesOf(oneoffRuleJson(['2027-03-11', '2027-01-14'], '18:00'))).toEqual(['2027-01-14', '2027-03-11'])
    expect(oneoffDatesOf(JSON.stringify({ kind: 'weekly', days: [2] }))).toBeNull()
    expect(oneoffDatesOf(null)).toBeNull()
    expect(oneoffDatesOf('not json')).toBeNull()
  })

  it('drift-check does not report a one-off with no rrule as a mismatch', () => {
    const rows = [{ series_id: 's_one', rrule: null, rule_json: oneoffRuleJson(['2027-01-14'], '18:00') }]
    expect(scheduleMismatches(rows)).toEqual([])
    // A one-off rule beside a recurring rrule is still a mismatch.
    const mixed = [{ series_id: 's_mix', rrule: 'FREQ=WEEKLY;BYDAY=TH', rule_json: oneoffRuleJson(['2027-01-14'], '18:00') }]
    expect(scheduleMismatches(mixed)).toHaveLength(1)
  })
})

describe('compareWithVenue', () => {
  const candidate = { dates: ['2027-01-14'], startTime: '18:00' }
  const pendingRecurring = {
    id: 's_169c97a9', name: 'Poetry Open Mic', status: 'pending',
    rrule: 'FREQ=MONTHLY;BYDAY=2TH', start_time: '18:00', rule_json: null,
  }

  it('accepts the one-off beside a pending recurring series on the same date, with a warning', () => {
    const r = compareWithVenue(candidate, [pendingRecurring])
    expect(r.duplicate).toBeNull()
    expect(r.overlaps).toEqual([{
      id: 's_169c97a9', name: 'Poetry Open Mic', status: 'pending',
      rrule: 'FREQ=MONTHLY;BYDAY=2TH', dates: ['2027-01-14'],
    }])
  })

  it('no warning when the recurring rule misses the date or the time is far off', () => {
    expect(compareWithVenue(candidate, [{ ...pendingRecurring, rrule: 'FREQ=MONTHLY;BYDAY=3TH' }]).overlaps).toEqual([])
    expect(compareWithVenue(candidate, [{ ...pendingRecurring, start_time: '21:00' }]).overlaps).toEqual([])
  })

  it('another one-off on the same date within 30 minutes is a duplicate', () => {
    const other = { id: 's_other', name: 'Poetry Night', status: 'pending', rrule: null, start_time: '18:15', rule_json: oneoffRuleJson(['2027-01-14'], '18:15') }
    expect(compareWithVenue(candidate, [other]).duplicate).toEqual({ existing_id: 's_other', existing_name: 'Poetry Night' })
  })

  it('a one-off on another date, or 30 minutes or more apart, is not a duplicate', () => {
    const otherDate = { id: 's_o', name: 'n', status: 'active', rrule: null, start_time: '18:00', rule_json: oneoffRuleJson(['2027-02-11'], '18:00') }
    const later = { id: 's_l', name: 'n', status: 'active', rrule: null, start_time: '18:30', rule_json: oneoffRuleJson(['2027-01-14'], '18:30') }
    expect(compareWithVenue(candidate, [otherDate, later]).duplicate).toBeNull()
  })

  it('a hand-made one-off (no schedule row, an event on the date) is a duplicate', () => {
    const handMade = { id: 's_hand', name: 'Ugly Sweater Open Mic', status: 'active', rrule: null, start_time: '18:00', rule_json: null }
    const r = compareWithVenue(candidate, [handMade], [{ series_id: 's_hand', date: '2027-01-14', start_time: '18:00' }])
    expect(r.duplicate).toEqual({ existing_id: 's_hand', existing_name: 'Ugly Sweater Open Mic' })
  })
})
