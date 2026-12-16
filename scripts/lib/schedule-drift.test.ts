/**
 * Tests for the drift-check schedule checks (scripts/lib/schedule-drift.mjs).
 * Fixtures mirror real incidents: Fatso's Pizza (rrule BYDAY=TH, rule_json
 * still days [3], Wednesday rows generated nightly) and Yucca Blues Jam
 * (FREQ=MONTHLY;BYDAY=3SU with events on Mondays 2027-01-18 / 2027-02-15).
 */

import { describe, it, expect } from 'vitest'
import {
  scheduleMismatches, weekdayOrphans, dateFitsByDay, todayPhoenix,
  // @ts-expect-error plain .mjs module without type declarations
} from './schedule-drift.mjs'

const weekly = (days: number[]) => JSON.stringify({ kind: 'weekly', everyWeeks: 1, days, startDate: '2026-01-01' })
const monthly = (weeks: number[], day: number) =>
  JSON.stringify({ kind: 'monthly', everyMonths: 1, by: 'weekday', weeks, day })

describe('scheduleMismatches', () => {
  it('flags rrule BYDAY=TH with rule_json days [3]', () => {
    const out = scheduleMismatches([
      { series_id: 's_thu', rrule: 'FREQ=WEEKLY;BYDAY=TH', rule_json: weekly([3]) },
    ])
    expect(out).toHaveLength(1)
    expect(out[0].series_id).toBe('s_thu')
    expect(out[0].problem).toMatch(/BYDAY=TH vs rule_json days \[3\]/)
  })

  it('flags a monthly rrule paired with a weekly rule_json', () => {
    const out = scheduleMismatches([
      { series_id: 's_kind', rrule: 'FREQ=MONTHLY;BYDAY=3SU', rule_json: weekly([0]) },
    ])
    expect(out).toHaveLength(1)
    expect(out[0].problem).toMatch(/kind mismatch/)
  })

  it('flags a monthly rule_json whose weeks differ from the rrule', () => {
    const out = scheduleMismatches([
      { series_id: 's_m', rrule: 'FREQ=MONTHLY;BYDAY=2TH,4TH', rule_json: monthly([2], 4) },
    ])
    expect(out).toHaveLength(1)
  })

  it('does not flag matching data', () => {
    expect(scheduleMismatches([
      { series_id: 'a', rrule: 'FREQ=WEEKLY;BYDAY=TH', rule_json: weekly([4]) },
      { series_id: 'b', rrule: 'FREQ=WEEKLY;BYDAY=MO,WE', rule_json: weekly([3, 1]) },
      { series_id: 'c', rrule: 'FREQ=MONTHLY;BYDAY=3SU', rule_json: monthly([3], 0) },
      { series_id: 'd', rrule: 'FREQ=MONTHLY;BYDAY=-1FR', rule_json: monthly([-1], 5) },
      { series_id: 'e', rrule: 'FREQ=WEEKLY;BYDAY=TH', rule_json: null },
    ])).toEqual([])
  })
})

describe('weekdayOrphans', () => {
  const ev = (event_id: string, rrule: string, date: string) =>
    ({ event_id, series_id: 's', rrule, date, status: 'likely', source: 'generator' })

  it('flags a Wednesday event for a BYDAY=TH series', () => {
    const out = weekdayOrphans([ev('e_wed', 'FREQ=WEEKLY;BYDAY=TH', '2026-12-23')])
    expect(out).toHaveLength(1)
    expect(out[0]).toMatchObject({ event_id: 'e_wed', weekday: 'Wednesday', status: 'likely', source: 'generator' })
  })

  it('flags a Monday 2027-01-18 event for a 3SU series', () => {
    const out = weekdayOrphans([ev('e_mon', 'FREQ=MONTHLY;BYDAY=3SU', '2027-01-18')])
    expect(out).toHaveLength(1)
    expect(out[0].weekday).toBe('Monday')
  })

  it('flags a Sunday that is not the 3rd Sunday for a 3SU series', () => {
    // 2027-01-10 is the 2nd Sunday of January 2027.
    expect(weekdayOrphans([ev('e_2su', 'FREQ=MONTHLY;BYDAY=3SU', '2027-01-10')])).toHaveLength(1)
  })

  it('does not flag matching data', () => {
    expect(weekdayOrphans([
      ev('a', 'FREQ=WEEKLY;BYDAY=TH', '2026-12-24'),        // Thursday
      ev('b', 'FREQ=MONTHLY;BYDAY=3SU', '2027-01-17'),      // 3rd Sunday
      ev('c', 'FREQ=MONTHLY;BYDAY=2TH,4TH', '2027-01-28'),  // 4th Thursday
      ev('d', 'FREQ=MONTHLY;BYDAY=-1FR', '2027-01-29'),     // last Friday
      ev('e', 'FREQ=MONTHLY;BYMONTHDAY=1', '2027-01-05'),   // no BYDAY: skipped
    ])).toEqual([])
  })
})

describe('dateFitsByDay', () => {
  it('rejects a Friday that is not the last of its month for -1FR', () => {
    expect(dateFitsByDay('FREQ=MONTHLY;BYDAY=-1FR', '2027-01-22')).toBe(false)
  })
})

describe('todayPhoenix', () => {
  it('stays on the Phoenix date after 5 pm local (00:00Z next day)', () => {
    expect(todayPhoenix(new Date('2026-12-17T03:00:00Z'))).toBe('2026-12-16')
    expect(todayPhoenix(new Date('2026-12-17T07:00:00Z'))).toBe('2026-12-17')
  })
})
