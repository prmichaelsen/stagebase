// Shared calendar/date utilities for Stagebase UI
// Used by InfiniteStrip and MonthPicker components.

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

/** Parse BYDAY from an RRULE string → array of weekday numbers (0=Sun … 6=Sat). */
export function parseByday(rrule: string): number[] {
  const m = rrule.match(/BYDAY=([A-Z,]+)/)
  if (!m) return []
  const MAP: Record<string, number> = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 }
  return m[1].split(',').map(d => MAP[d]).filter((n): n is number => n !== undefined)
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
