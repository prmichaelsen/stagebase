// Shared calendar/date utilities for Stagebase UI
// Used by InfiniteStrip and MonthPicker components.

import type { Series } from './types'
import { rruleDates } from './event-generator'

export const MONTH_SHORT = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'] as const
export const MONTH_LONG  = ['January','February','March','April','May','June','July','August','September','October','November','December'] as const
export const DAY_SHORT   = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'] as const
export const DAY_LONG    = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'] as const

/** Today's date as YYYY-MM-DD in Phoenix local time (UTC-7, no DST). */
export function todayStr(): string {
  const now = new Date()
  // Phoenix stays UTC-7 year-round (no DST).
  const phoenixNow = new Date(now.getTime() - 7 * 60 * 60 * 1000)
  return phoenixNow.toISOString().slice(0, 10)
}

/** Add n days to a YYYY-MM-DD string using UTC day arithmetic. */
export function addDaysToStr(dateStr: string, n: number): string {
  const [y, mo, d] = dateStr.split('-').map(Number)
  return new Date(Date.UTC(y, mo - 1, d + n)).toISOString().slice(0, 10)
}

/** Day-of-week (0=Sun … 6=Sat) for a YYYY-MM-DD string using UTC. */
export function dowOfStr(dateStr: string): number {
  const [y, mo, d] = dateStr.split('-').map(Number)
  return new Date(Date.UTC(y, mo - 1, d)).getUTCDay()
}

/** Day-of-week (0=Sun) for year/month (0-based)/day using UTC. */
export function dowOfYmd(year: number, month: number, day: number): number {
  return new Date(Date.UTC(year, month, day)).getUTCDay()
}

/** Days in a month given year and 0-based month. */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
}

/**
 * Per-date count of active series (in the chosen category) whose rrule
 * lands in [from, to]. Used for calendar dots past the loaded event window.
 * Goes through rruleDates, so monthly rules (2nd and 4th Thursday) mark
 * only their own dates and bi-weekly rules only their own weeks.
 */
export function seriesCountsInRange(
  series: Series[], from: string, to: string, activeCat: string,
): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const s of series) {
    if (s.status !== 'active') continue
    if (activeCat !== 'all' && s.category !== activeCat) continue
    for (const d of rruleDates(s.rrule ?? null, from, to)) counts[d] = (counts[d] ?? 0) + 1
  }
  return counts
}

/** seriesCountsInRange for a single date. */
export function seriesCountForDate(series: Series[], date: string, activeCat: string): number {
  return seriesCountsInRange(series, date, date, activeCat)[date] ?? 0
}

/** Format "YYYY-MM-DD" → "December 2026". */
export function formatMonthLabel(dateStr: string): string {
  const [y, mo] = dateStr.split('-').map(Number)
  return `${MONTH_LONG[mo - 1]} ${y}`
}

/** YYYY-MM-DD from calendar year/0-based month/day. */
export function ymdToStr(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}
