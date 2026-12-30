/**
 * RRULE expander for Stagebase.
 * Phoenix stays at UTC-7 year-round (no DST). All times stored as local.
 *
 * Supported rrule formats:
 *   FREQ=WEEKLY;BYDAY=SU|MO|TU|WE|TH|FR|SA
 *   FREQ=WEEKLY;INTERVAL=N;BYDAY=... (e.g. bi-weekly with INTERVAL=2)
 *   BYDAY can be a comma-separated list (multi-day series)
 *   FREQ=MONTHLY;BYDAY=<n><DAY>[,<n><DAY>...]  (n = 1..4 or -1 = last)
 *     e.g. FREQ=MONTHLY;BYDAY=2TH,4TH  -> every 2nd and 4th Thursday
 *
 * Anything else (MONTHLY with INTERVAL>1, BYSETPOS, 5th weekday, BYMONTHDAY)
 * generates nothing rather than a guessed schedule.
 */

import { expandRule, type MonthlyWeekdayRule } from '../lib/schedule'
import { parseInterval, parseMonthlyByDay, parseWeeklyByDay } from '../lib/rrule'
import { startTimeOn } from '../lib/seasonal.mjs'

export { parseMonthlyByDay }

/** Format a Date as YYYY-MM-DD in Phoenix local time (UTC-7, no DST). */
function toPhoenixDate(d: Date): string {
  // Phoenix = UTC - 7h. Shift the date before formatting.
  const local = new Date(d.getTime() - 7 * 60 * 60 * 1000)
  return local.toISOString().slice(0, 10)
}

/** Today's date in Phoenix local time. */
export function todayPhoenix(): string {
  return toPhoenixDate(new Date())
}

/** Add n calendar days to a YYYY-MM-DD string. */
function addDays(dateStr: string, n: number): string {
  const [y, mo, d] = dateStr.split('-').map(Number)
  const dt = new Date(Date.UTC(y, mo - 1, d + n))
  return dt.toISOString().slice(0, 10)
}

/**
 * Phoenix date + n calendar days. Use this everywhere a "window end" is
 * derived from today, so both endpoints stay in Phoenix time.
 */
export function phoenixDatePlusDays(n: number): string {
  return addDays(todayPhoenix(), n)
}

/** Day-of-week (0=Sun) for a YYYY-MM-DD string in UTC (date strings are UTC midnight). */
function dowOfDate(dateStr: string): number {
  const [y, mo, d] = dateStr.split('-').map(Number)
  return new Date(Date.UTC(y, mo - 1, d)).getUTCDay()
}

/** Dates in [from, to] for a FREQ=WEEKLY rule (with optional INTERVAL). */
function expandWeeklyDates(rrule: string, from: string, to: string): string[] {
  const targetDays = parseWeeklyByDay(rrule)
  if (targetDays.length === 0) return []

  const interval = parseInterval(rrule) // 1 = weekly, 2 = bi-weekly, etc.

  // For interval > 1 we need a stable epoch week reference so "every 2nd
  // Sunday" is consistent regardless of `from`. 2000-01-02 (a Sunday) is
  // week 0.
  const epochMs = Date.UTC(2000, 0, 2)
  const WEEK_MS = 7 * 24 * 60 * 60 * 1000

  const dates: string[] = []
  for (let cursor = from; cursor <= to; cursor = addDays(cursor, 1)) {
    if (!targetDays.includes(dowOfDate(cursor))) continue
    const [cy, cm, cd] = cursor.split('-').map(Number)
    const weeksSinceEpoch = Math.round((Date.UTC(cy, cm - 1, cd) - epochMs) / WEEK_MS)
    if (weeksSinceEpoch % interval === 0) dates.push(cursor)
  }
  return dates
}

/** Dates in [from, to] for a FREQ=MONTHLY;BYDAY=<n><DAY>,... rule. */
function expandMonthlyDates(rrule: string, from: string, to: string): string[] {
  // expandRule anchors month stepping at `from`, so INTERVAL>1 would drift
  // with the cron's window start. Only every-month rules are supported.
  if (parseInterval(rrule) !== 1) return []
  const byDay = parseMonthlyByDay(rrule)
  if (!byDay) return []
  const [fy, fm] = from.split('-').map(Number)
  const [ty, tm] = to.split('-').map(Number)
  const months = (ty - fy) * 12 + (tm - fm) + 1
  if (months < 1) return []

  const dates = new Set<string>()
  for (const [day, weeks] of byDay) {
    const rule: MonthlyWeekdayRule = {
      kind: 'monthly', everyMonths: 1, by: 'weekday', weeks, day,
      startTime: '00:00', signupTime: '00:00',
    }
    // At most weeks.length dates per month, so this count covers the window.
    for (const d of expandRule(rule, from, months * weeks.length)) {
      if (d <= to) dates.add(d)
    }
  }
  return [...dates].sort()
}

/** All occurrence dates in [from, to] for an rrule; [] when unsupported. */
export function rruleDates(rrule: string | null, from: string, to: string): string[] {
  if (!rrule) return []
  if (rrule.includes('FREQ=WEEKLY')) return expandWeeklyDates(rrule, from, to)
  if (rrule.includes('FREQ=MONTHLY')) return expandMonthlyDates(rrule, from, to)
  return []
}

export interface EventSpec {
  date: string         // YYYY-MM-DD
  series_id: string
  venue_id: string
  name: string
  category: string
  tags: string         // JSON array string
  start_time: string | null
  end_time: string | null
}

/**
 * Expand a series into event specs for the window [from, to] inclusive.
 * Returns one spec per occurrence. No DB writes — caller inserts.
 */
export function expandSeries(
  series: {
    id: string
    venue_id: string
    name: string
    category: string
    tags: string
    rrule: string | null
    start_time: string | null
    seasonal_start?: string | null
    duration_min: number | null
  },
  from: string,
  to: string,
): EventSpec[] {
  const dates = rruleDates(series.rrule, from, to)
  if (dates.length === 0) return []

  return dates.map(date => {
    const start_time = startTimeOn(date, series.start_time, series.seasonal_start)
    return {
      date,
      series_id: series.id,
      venue_id: series.venue_id,
      name: series.name,
      category: series.category,
      tags: series.tags,
      start_time,
      end_time: endTimeOf(start_time, series.duration_min),
    }
  })
}

function endTimeOf(start: string | null, durationMin: number | null): string | null {
  if (!start || !durationMin) return null
  const [hh, mm] = start.split(':').map(Number)
  const totalMin = hh * 60 + mm + durationMin
  const endH = Math.floor(totalMin / 60) % 24
  return `${String(endH).padStart(2, '0')}:${String(totalMin % 60).padStart(2, '0')}`
}
