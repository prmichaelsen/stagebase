import { describe, expect, it } from 'vitest'
import { MAX_DESCRIPTION, validateDescription, weekdayWarnings } from './description.mjs'

describe('validateDescription', () => {
  it('accepts text, an empty string and no flag', () => {
    expect(validateDescription("Sunday open mic at Charli's.")).toBeNull()
    expect(validateDescription('')).toBeNull()
    expect(validateDescription(null)).toBeNull()
  })

  it('refuses long text and aggregator domains', () => {
    expect(validateDescription('a'.repeat(MAX_DESCRIPTION + 1))).toMatch(/500/)
    expect(validateDescription('Listed on Badslava.com', ['badslava.com'])).toMatch(/aggregator/)
  })
})

describe('weekdayWarnings', () => {
  it('warns when the text names a day the rrule does not run on', () => {
    expect(weekdayWarnings('FREQ=WEEKLY;BYDAY=SU', { description: 'Tuesday open mic.' }))
      .toEqual(['description says "Tuesday" but the series runs on Sunday (FREQ=WEEKLY;BYDAY=SU)'])
    expect(weekdayWarnings('FREQ=WEEKLY;BYDAY=SU', { name: 'Taco Tuesdays' })).toHaveLength(1)
  })

  it('is quiet for the right day, monthly rules, one-offs and no text', () => {
    expect(weekdayWarnings('FREQ=WEEKLY;BYDAY=SU', { description: 'Sunday open mic.' })).toEqual([])
    expect(weekdayWarnings('FREQ=MONTHLY;BYDAY=2TH,4TH', { description: 'Thursdays' })).toEqual([])
    expect(weekdayWarnings(null, { description: 'Tuesday' })).toEqual([])
    expect(weekdayWarnings('FREQ=WEEKLY;BYDAY=SU', { description: null })).toEqual([])
  })
})
