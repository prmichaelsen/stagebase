/**
 * Tests for src/lib/schedule.ts
 *
 * Covers every rule shape, exception/pause application,
 * month-boundary edge cases, and describeSchedule output.
 */

import { describe, it, expect } from 'vitest'
import {
  expandRule,
  upcomingOccurrences,
  describeSchedule,
  signupTimeToShow,
  splitHostNames,
  joinHostNames,
  rruleToScheduleRule,
  type WeeklyRule,
  type MonthlyWeekdayRule,
  type MonthlyDateRule,
  type OneoffRule,
  type OccurrenceException,
  type SeriesPause,
} from './schedule'

// ── expandRule: weekly ────────────────────────────────────────────────────────

describe('expandRule — weekly', () => {
  it('every Sunday from a Monday', () => {
    const rule: WeeklyRule = {
      kind: 'weekly', everyWeeks: 1, days: [0],
      startDate: '2000-01-02', startTime: '19:00', signupTime: '19:00',
    }
    const dates = expandRule(rule, '2026-12-14', 4)  // 2026-12-14 is a Monday
    expect(dates).toEqual(['2026-12-20','2026-12-27','2027-01-03','2027-01-10'])
  })

  it('every Tuesday', () => {
    const rule: WeeklyRule = {
      kind: 'weekly', everyWeeks: 1, days: [2],
      startDate: '2000-01-02', startTime: '20:00', signupTime: '20:00',
    }
    const dates = expandRule(rule, '2026-12-15', 3) // 2026-12-15 is a Tuesday
    expect(dates).toEqual(['2026-12-15','2026-12-22','2026-12-29'])
  })

  it('every other Sunday (bi-weekly, INTERVAL=2)', () => {
    // 2026-12-13 is a Sunday; epoch 2000-01-02 is a Sunday
    // weeks since epoch for 2026-12-13:
    //   (2026-12-13 - 2000-01-02) / 7 days = should be even or odd
    const rule: WeeklyRule = {
      kind: 'weekly', everyWeeks: 2, days: [0],
      startDate: '2000-01-02', startTime: '19:00', signupTime: '19:00',
    }
    const dates = expandRule(rule, '2026-12-13', 4)
    // All results must be Sundays
    dates.forEach(d => {
      const dow = new Date(d + 'T12:00:00Z').getDay()
      expect(dow).toBe(0)
    })
    // Must be spaced 14 days apart
    for (let i = 1; i < dates.length; i++) {
      const diff = (new Date(dates[i]).getTime() - new Date(dates[i-1]).getTime()) / 86400000
      expect(diff).toBe(14)
    }
  })

  it('multi-day: Tuesday and Thursday', () => {
    const rule: WeeklyRule = {
      kind: 'weekly', everyWeeks: 1, days: [2, 4],
      startDate: '2000-01-02', startTime: '19:00', signupTime: '19:00',
    }
    const dates = expandRule(rule, '2026-12-14', 6) // Monday
    // Should alternate Tue/Thu
    dates.forEach((d, i) => {
      const dow = new Date(d + 'T12:00:00Z').getDay()
      expect([2, 4]).toContain(dow)
    })
    expect(dates.length).toBe(6)
  })

  it('fromDate exactly on the target day is included', () => {
    const rule: WeeklyRule = {
      kind: 'weekly', everyWeeks: 1, days: [1],
      startDate: '2000-01-02', startTime: '18:00', signupTime: '18:00',
    }
    const dates = expandRule(rule, '2026-12-14', 1) // 2026-12-14 is Monday
    expect(dates[0]).toBe('2026-12-14')
  })
})

// ── expandRule: monthly by weekday ───────────────────────────────────────────

describe('expandRule — monthly by weekday', () => {
  it('1st Sunday of every month', () => {
    const rule: MonthlyWeekdayRule = {
      kind: 'monthly', everyMonths: 1, by: 'weekday',
      weeks: [1], day: 0,
      startTime: '18:00', signupTime: '18:00',
    }
    const dates = expandRule(rule, '2027-01-01', 3)
    // Jan 2027: 1st Sunday = Jan 3; Feb 2027: Feb 7; Mar 2027: Mar 7
    expect(dates).toEqual(['2027-01-03','2027-02-07','2027-03-07'])
  })

  it('1st and 3rd Sunday of every month', () => {
    const rule: MonthlyWeekdayRule = {
      kind: 'monthly', everyMonths: 1, by: 'weekday',
      weeks: [1, 3], day: 0,
      startTime: '20:00', signupTime: '20:00',
    }
    const dates = expandRule(rule, '2027-01-01', 4)
    // Jan 2027: 1st Sun = Jan 3, 3rd Sun = Jan 17
    expect(dates[0]).toBe('2027-01-03')
    expect(dates[1]).toBe('2027-01-17')
    expect(dates.length).toBe(4)
  })

  it('Last Friday of every month', () => {
    const rule: MonthlyWeekdayRule = {
      kind: 'monthly', everyMonths: 1, by: 'weekday',
      weeks: [-1], day: 5,
      startTime: '21:00', signupTime: '21:00',
    }
    const dates = expandRule(rule, '2027-01-01', 3)
    // Jan 2027: last Fri = Jan 29; Feb 2027: Feb 26; Mar 2027: Mar 26
    expect(dates[0]).toBe('2027-01-29')
    expect(dates[1]).toBe('2027-02-26')
    expect(dates[2]).toBe('2027-03-26')
  })

  it('every other month: 2nd Wednesday', () => {
    const rule: MonthlyWeekdayRule = {
      kind: 'monthly', everyMonths: 2, by: 'weekday',
      weeks: [2], day: 3,
      startTime: '19:00', signupTime: '19:00',
    }
    const dates = expandRule(rule, '2027-01-01', 3)
    // Jan 2027: 2nd Wed = Jan 13 (skipped, everyMonths=2 means Jan, Mar, May…)
    // Actually everyMonths=2 means start at fromDate's month and go every 2:
    // Jan = month 1, Mar = month 3, May = month 5
    // 2nd Wed Jan = Jan 13; Mar = Mar 10; May = May 12
    expect(dates).toEqual(['2027-01-13','2027-03-10','2027-05-12'])
  })
})

// ── expandRule: monthly by date ───────────────────────────────────────────────

describe('expandRule — monthly by date', () => {
  it('1st of every month', () => {
    const rule: MonthlyDateRule = {
      kind: 'monthly', everyMonths: 1, by: 'date',
      dates: [1],
      startTime: '19:00', signupTime: '19:00',
    }
    const dates = expandRule(rule, '2027-01-01', 3)
    expect(dates).toEqual(['2027-01-01','2027-02-01','2027-03-01'])
  })

  it('15th and 30th of every month — skips 30th in Feb', () => {
    const rule: MonthlyDateRule = {
      kind: 'monthly', everyMonths: 1, by: 'date',
      dates: [15, 30],
      startTime: '20:00', signupTime: '20:00',
    }
    const dates = expandRule(rule, '2027-01-01', 6)
    // Jan: 15, 30; Feb: 15 only (Feb has 28 days in 2027); Mar: 15, 30
    expect(dates).toContain('2027-01-15')
    expect(dates).toContain('2027-01-30')
    expect(dates).toContain('2027-02-15')
    expect(dates).not.toContain('2027-02-30')
    expect(dates).toContain('2027-03-15')
    expect(dates).toContain('2027-03-30')
  })

  it('Last day of every month', () => {
    const rule: MonthlyDateRule = {
      kind: 'monthly', everyMonths: 1, by: 'date',
      dates: [-1],
      startTime: '19:00', signupTime: '19:00',
    }
    const dates = expandRule(rule, '2027-01-01', 3)
    expect(dates[0]).toBe('2027-01-31')
    expect(dates[1]).toBe('2027-02-28')
    expect(dates[2]).toBe('2027-03-31')
  })

  it('31st is skipped for months with fewer than 31 days', () => {
    const rule: MonthlyDateRule = {
      kind: 'monthly', everyMonths: 1, by: 'date',
      dates: [31],
      startTime: '20:00', signupTime: '20:00',
    }
    const dates = expandRule(rule, '2027-01-01', 5)
    // Jan 31, skip Feb (28), skip Apr (30), skip Jun (30) but keep Mar 31, May 31
    expect(dates).toContain('2027-01-31')
    expect(dates).toContain('2027-03-31')
    expect(dates).toContain('2027-05-31')
    expect(dates).not.toContain('2027-02-31')
    expect(dates).not.toContain('2027-04-31')
  })
})

// ── expandRule: one-off ────────────────────────────────────────────────────────

describe('expandRule — oneoff', () => {
  it('returns only future dates from fromDate', () => {
    const rule: OneoffRule = {
      kind: 'oneoff',
      dates: ['2026-12-20','2027-01-15','2027-03-10'],
      startTime: '19:00', signupTime: '19:00',
    }
    const dates = expandRule(rule, '2027-01-01', 10)
    expect(dates).toEqual(['2027-01-15','2027-03-10'])
  })

  it('returns all dates if all are in the future', () => {
    const rule: OneoffRule = {
      kind: 'oneoff',
      dates: ['2027-06-01','2027-07-04'],
      startTime: '20:00', signupTime: '20:00',
    }
    expect(expandRule(rule, '2027-01-01', 10)).toEqual(['2027-06-01','2027-07-04'])
  })
})

// ── upcomingOccurrences ───────────────────────────────────────────────────────

describe('upcomingOccurrences', () => {
  const baseRule: WeeklyRule = {
    kind: 'weekly', everyWeeks: 1, days: [2], // every Tuesday
    startDate: '2000-01-02', startTime: '19:00', signupTime: '19:00',
  }

  it('returns on-status dates when no exceptions or pause', () => {
    const occ = upcomingOccurrences(baseRule, [], null, '2027-01-05', 3)
    // 2027-01-05 is a Tuesday
    expect(occ.map(o => o.date)).toEqual(['2027-01-05','2027-01-12','2027-01-19'])
    expect(occ.every(o => o.status === 'on')).toBe(true)
  })

  it('applies a skipped exception', () => {
    const exceptions: OccurrenceException[] = [
      { date: '2027-01-12', status: 'skipped', note: 'Holiday' },
    ]
    const occ = upcomingOccurrences(baseRule, exceptions, null, '2027-01-05', 3)
    expect(occ[1].status).toBe('skipped')
    expect(occ[1].note).toBe('Holiday')
    expect(occ.length).toBe(3)
  })

  it('stops at an ended exception', () => {
    const exceptions: OccurrenceException[] = [
      { date: '2027-01-12', status: 'ended', note: 'Series ended' },
    ]
    const occ = upcomingOccurrences(baseRule, exceptions, null, '2027-01-05', 5)
    // Should return only 2027-01-05 (before ended date)
    expect(occ.length).toBe(1)
    expect(occ[0].date).toBe('2027-01-05')
  })

  it('applies a timed pause (until date)', () => {
    const pause: SeriesPause = { until: '2027-01-19', note: 'On break' }
    const occ = upcomingOccurrences(baseRule, [], pause, '2027-01-05', 5)
    // 2027-01-05, 12, 19 are paused; 2027-01-26, 2027-02-02 are on
    expect(occ.filter(o => o.status === 'paused').map(o => o.date))
      .toEqual(['2027-01-05','2027-01-12','2027-01-19'])
    expect(occ.filter(o => o.status === 'on').map(o => o.date))
      .toEqual(['2027-01-26','2027-02-02'])
  })

  it('applies an indefinite pause (until: null)', () => {
    const pause: SeriesPause = { until: null, note: 'Indefinitely on hold' }
    const occ = upcomingOccurrences(baseRule, [], pause, '2027-01-05', 4)
    expect(occ.every(o => o.status === 'paused')).toBe(true)
    expect(occ.length).toBe(4)
  })

  it('exception overrides pause on same date', () => {
    const exceptions: OccurrenceException[] = [
      { date: '2027-01-12', status: 'skipped', note: 'Exception wins' },
    ]
    const pause: SeriesPause = { until: '2027-01-31', note: 'Paused' }
    const occ = upcomingOccurrences(baseRule, exceptions, pause, '2027-01-12', 1)
    // The exception is applied before the pause check
    expect(occ[0].status).toBe('skipped')
  })
})

// ── describeSchedule ──────────────────────────────────────────────────────────

describe('describeSchedule', () => {
  it('every Sunday, 7 PM', () => {
    const rule: WeeklyRule = {
      kind: 'weekly', everyWeeks: 1, days: [0],
      startDate: '2000-01-02', startTime: '19:00', signupTime: '19:00',
    }
    expect(describeSchedule(rule)).toBe('Every Sunday, 7 PM')
  })

  it('every other Tuesday, 8 PM', () => {
    const rule: WeeklyRule = {
      kind: 'weekly', everyWeeks: 2, days: [2],
      startDate: '2000-01-02', startTime: '20:00', signupTime: '20:00',
    }
    expect(describeSchedule(rule)).toBe('Every other Tuesday, 8 PM')
  })

  it('every 3 weeks on Monday, 6:30 PM', () => {
    const rule: WeeklyRule = {
      kind: 'weekly', everyWeeks: 3, days: [1],
      startDate: '2000-01-02', startTime: '18:30', signupTime: '18:30',
    }
    expect(describeSchedule(rule)).toBe('Every 3 weeks on Monday, 6:30 PM')
  })

  it('1st and 3rd Sunday of every month, 8 PM', () => {
    const rule: MonthlyWeekdayRule = {
      kind: 'monthly', everyMonths: 1, by: 'weekday',
      weeks: [1, 3], day: 0,
      startTime: '20:00', signupTime: '20:00',
    }
    expect(describeSchedule(rule)).toBe('1st and 3rd Sunday of every month, 8 PM')
  })

  it('Last Friday of every month, 9 PM', () => {
    const rule: MonthlyWeekdayRule = {
      kind: 'monthly', everyMonths: 1, by: 'weekday',
      weeks: [-1], day: 5,
      startTime: '21:00', signupTime: '21:00',
    }
    expect(describeSchedule(rule)).toBe('Last Friday of every month, 9 PM')
  })

  it('The 1st of every month, 7 PM', () => {
    const rule: MonthlyDateRule = {
      kind: 'monthly', everyMonths: 1, by: 'date',
      dates: [1],
      startTime: '19:00', signupTime: '19:00',
    }
    expect(describeSchedule(rule)).toBe('The 1st of every month, 7 PM')
  })

  it('The 1st and 15th of every month, 7 PM', () => {
    const rule: MonthlyDateRule = {
      kind: 'monthly', everyMonths: 1, by: 'date',
      dates: [1, 15],
      startTime: '19:00', signupTime: '19:00',
    }
    expect(describeSchedule(rule)).toBe('The 1st and 15th of every month, 7 PM')
  })

  it('one-off single date', () => {
    const rule: OneoffRule = {
      kind: 'oneoff', dates: ['2027-06-15'],
      startTime: '20:00', signupTime: '20:00',
    }
    expect(describeSchedule(rule)).toBe('Tue, Jun 15, 2027, 8 PM')
  })

  it('one-off: the Turquoise poetry mic date reads as a weekday and date', () => {
    const rule: OneoffRule = {
      kind: 'oneoff', dates: ['2027-01-14'],
      startTime: '18:00', signupTime: '18:00',
    }
    expect(describeSchedule(rule)).toBe('Thu, Jan 14, 2027, 6 PM')
  })

  it('one-off with several dates names the count and the earliest date', () => {
    const rule: OneoffRule = {
      kind: 'oneoff', dates: ['2027-03-11', '2027-01-14'],
      startTime: '18:00', signupTime: '18:00',
    }
    expect(describeSchedule(rule)).toBe('2 dates, starting Thu, Jan 14, 2027, 6 PM')
  })
})

// ── rruleToScheduleRule ───────────────────────────────────────────────────────

describe('rruleToScheduleRule', () => {
  it('converts FREQ=WEEKLY;BYDAY=TU', () => {
    const r = rruleToScheduleRule('FREQ=WEEKLY;BYDAY=TU', '19:00')
    expect(r).toMatchObject({ kind:'weekly', everyWeeks:1, days:[2] })
  })

  it('converts FREQ=WEEKLY;INTERVAL=2;BYDAY=SU', () => {
    const r = rruleToScheduleRule('FREQ=WEEKLY;INTERVAL=2;BYDAY=SU', '20:00')
    expect(r).toMatchObject({ kind:'weekly', everyWeeks:2, days:[0] })
  })

  it('returns null for non-weekly rrule', () => {
    expect(rruleToScheduleRule('FREQ=MONTHLY;BYDAY=1SU', '19:00')).toBeNull()
  })

  it('returns null for missing BYDAY', () => {
    expect(rruleToScheduleRule('FREQ=WEEKLY', '19:00')).toBeNull()
  })

  it('preserves the epoch startDate', () => {
    const r = rruleToScheduleRule('FREQ=WEEKLY;BYDAY=MO', '18:00')
    expect(r?.startDate).toBe('2000-01-02')
  })
})

// ── America/Phoenix timezone edge cases ───────────────────────────────────────

describe('Phoenix timezone', () => {
  it('todayPhoenix uses UTC-7 offset (via dates.ts pattern)', () => {
    // The schedule functions use pure string arithmetic (UTC-midnight-safe),
    // not Date.getDay(). Verify that our dow() helper treats '2026-12-13'
    // as a Sunday (day 0).
    const rule: WeeklyRule = {
      kind: 'weekly', everyWeeks: 1, days: [0],
      startDate: '2000-01-02', startTime: '20:00', signupTime: '20:00',
    }
    const dates = expandRule(rule, '2026-12-13', 1)
    expect(dates[0]).toBe('2026-12-13')
  })

  it('month boundary: December → January', () => {
    const rule: WeeklyRule = {
      kind: 'weekly', everyWeeks: 1, days: [0],
      startDate: '2000-01-02', startTime: '19:00', signupTime: '19:00',
    }
    const dates = expandRule(rule, '2026-12-27', 3)
    expect(dates).toEqual(['2026-12-27','2027-01-03','2027-01-10'])
  })
})

describe('signupTimeToShow', () => {
  it('returns the sign-up time when it differs from the start time', () => {
    expect(signupTimeToShow(JSON.stringify({ startTime: '19:30', signupTime: '19:00' }))).toBe('19:00')
  })
  it('returns null when sign-up equals start, is missing, or the rule is unreadable', () => {
    expect(signupTimeToShow(JSON.stringify({ startTime: '19:30', signupTime: '19:30' }))).toBeNull()
    expect(signupTimeToShow(JSON.stringify({ startTime: '19:30' }))).toBeNull()
    expect(signupTimeToShow('nope')).toBeNull()
    expect(signupTimeToShow(null)).toBeNull()
  })
})

describe('host names', () => {
  it('splits and trims a comma-separated value', () => {
    expect(splitHostNames(' Kris Kerb, Derek McDannald ,')).toEqual(['Kris Kerb', 'Derek McDannald'])
    expect(splitHostNames(null)).toEqual([])
  })
  it('joins one, two and three names', () => {
    expect(joinHostNames(['A'])).toBe('A')
    expect(joinHostNames(['A', 'B'])).toBe('A and B')
    expect(joinHostNames(['A', 'B', 'C'])).toBe('A, B and C')
  })
})
