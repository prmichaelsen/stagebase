/**
 * Stagebase schedule engine.
 *
 * Provides a typed ScheduleRule, pure date-expansion, exception/pause
 * application, and English description. All times are America/Phoenix
 * (UTC-7, no DST).
 *
 * Key exports:
 *   upcomingOccurrences(rule, exceptions, pause, fromDate, count)
 *   describeSchedule(rule)
 *   rruleToScheduleRule(rrule, startTime)   — migration helper
 */

import { fmtTime, parseDateLocal } from './dates'
import { parseWeeklyByDay } from './rrule'

// ── Types ─────────────────────────────────────────────────────────────────────

/** Weekly recurrence: every N weeks on one or more weekdays. */
export interface WeeklyRule {
  kind:       'weekly'
  everyWeeks: number          // ≥1; 1 = every week
  days:       number[]        // 0=Sun … 6=Sat; sorted ascending
  startDate:  string          // YYYY-MM-DD anchor for interval alignment
  startTime:  string          // HH:MM
  signupTime: string          // HH:MM
}

/** Monthly by weekday: 1st Sunday, 3rd Monday, Last Friday, etc. */
export interface MonthlyWeekdayRule {
  kind:        'monthly'
  everyMonths: number         // ≥1
  by:          'weekday'
  weeks:       (1|2|3|4|-1)[] // -1 = last
  day:         number          // 0=Sun … 6=Sat
  startTime:   string
  signupTime:  string
}

/** Monthly by date: 1st, 15th, Last (-1), etc. */
export interface MonthlyDateRule {
  kind:        'monthly'
  everyMonths: number
  by:          'date'
  dates:       (number|-1)[]  // -1 = last day of month
  startTime:   string
  signupTime:  string
}

/** One-off dates: standalone non-recurring dates. */
export interface OneoffRule {
  kind:       'oneoff'
  dates:      string[]        // YYYY-MM-DD[]
  startTime:  string
  signupTime: string
}

export type ScheduleRule =
  | WeeklyRule
  | MonthlyWeekdayRule
  | MonthlyDateRule
  | OneoffRule

/** Result type for upcomingOccurrences. */
export interface Occurrence {
  date:   string              // YYYY-MM-DD
  status: 'on' | 'skipped' | 'paused' | 'ended'
  note?:  string
}

/** Exception row shape from occurrence_exceptions. */
export interface OccurrenceException {
  date:   string
  status: 'skipped' | 'paused' | 'ended'
  note:   string | null
}

/** Pause row shape from series_pause. */
export interface SeriesPause {
  until: string | null   // YYYY-MM-DD, null = indefinite
  note:  string | null
}

// ── Low-level date helpers ────────────────────────────────────────────────────

/** Add n calendar days to YYYY-MM-DD. */
function addDays(d: string, n: number): string {
  const [y, m, day] = d.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, day + n))
  return dt.toISOString().slice(0, 10)
}

/** Day-of-week (0=Sun) for a YYYY-MM-DD string. */
function dow(d: string): number {
  const [y, m, day] = d.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, day)).getUTCDay()
}

/** Days in a given year+month. */
function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

/** Weeks since a known Sunday epoch. Used for interval alignment. */
function weeksSinceEpoch(dateStr: string, epochStr: string): number {
  const [ey, em, ed] = epochStr.split('-').map(Number)
  const [cy, cm, cd] = dateStr.split('-').map(Number)
  const diff = Date.UTC(cy, cm - 1, cd) - Date.UTC(ey, em - 1, ed)
  return Math.round(diff / (7 * 24 * 60 * 60 * 1000))
}

const DOW_NAME  = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']
const ORDINAL   = ['','1st','2nd','3rd','4th','Last'] as const

// ── Expand rules to raw dates (no exceptions applied) ────────────────────────

/**
 * Generate up to `count` raw dates (YYYY-MM-DD) on or after `fromDate`,
 * ignoring exceptions and pauses.
 */
export function expandRule(rule: ScheduleRule, fromDate: string, count: number): string[] {
  if (rule.kind === 'oneoff') return expandOneoff(rule, fromDate, count)
  if (rule.kind === 'weekly') return expandWeekly(rule, fromDate, count)
  // monthly
  return expandMonthly(rule, fromDate, count)
}

function expandWeekly(rule: WeeklyRule, fromDate: string, count: number): string[] {
  const results: string[] = []
  let cursor = fromDate
  // scan up to 2 years to avoid infinite loops
  const horizon = addDays(fromDate, 730)

  while (results.length < count && cursor <= horizon) {
    const d = dow(cursor)
    if (rule.days.includes(d)) {
      const weeks = weeksSinceEpoch(cursor, rule.startDate)
      if (weeks % rule.everyWeeks === 0) {
        results.push(cursor)
      }
    }
    cursor = addDays(cursor, 1)
  }
  return results
}

function expandMonthly(rule: MonthlyWeekdayRule | MonthlyDateRule, fromDate: string, count: number): string[] {
  const results: string[] = []
  const [fy, fm] = fromDate.split('-').map(Number)

  // Start one month before to catch dates that fall within fromDate's month
  let year = fy
  let month = fm

  // Scan up to 24 months (2 years) ahead
  const maxIter = count * 12 + 24
  let iter = 0

  while (results.length < count && iter < maxIter) {
    iter++
    const monthDates = getDatesForMonth(rule, year, month)
    for (const d of monthDates) {
      if (d >= fromDate && results.length < count) {
        results.push(d)
      }
    }
    // Advance by everyMonths
    month += rule.everyMonths
    while (month > 12) { month -= 12; year++ }
  }
  return results
}

/** Get all dates in a given year+month that match a monthly rule. */
function getDatesForMonth(rule: MonthlyWeekdayRule | MonthlyDateRule, year: number, month: number): string[] {
  const pad = (n: number) => String(n).padStart(2, '0')
  const results: string[] = []

  if (rule.by === 'weekday') {
    const totalDays = daysInMonth(year, month)
    for (const week of rule.weeks) {
      let date: string | null = null
      if (week === -1) {
        // Last occurrence of `day` in month
        for (let d = totalDays; d >= 1; d--) {
          const ds = `${year}-${pad(month)}-${pad(d)}`
          if (dow(ds) === rule.day) { date = ds; break }
        }
      } else {
        // Nth occurrence
        let count = 0
        for (let d = 1; d <= totalDays; d++) {
          const ds = `${year}-${pad(month)}-${pad(d)}`
          if (dow(ds) === rule.day) {
            count++
            if (count === week) { date = ds; break }
          }
        }
      }
      if (date) results.push(date)
    }
  } else {
    // by date
    const totalDays = daysInMonth(year, month)
    for (const dateNum of rule.dates) {
      const d = dateNum === -1 ? totalDays : dateNum
      if (d >= 1 && d <= totalDays) {
        results.push(`${year}-${pad(month)}-${pad(d)}`)
      }
    }
  }
  return results.sort()
}

function expandOneoff(rule: OneoffRule, fromDate: string, count: number): string[] {
  return rule.dates
    .filter(d => d >= fromDate)
    .sort()
    .slice(0, count)
}

// ── upcomingOccurrences ───────────────────────────────────────────────────────

/**
 * Return up to `count` upcoming occurrences starting at `fromDate`,
 * with exceptions and pause applied.
 *
 * A paused occurrence is included in the result (with status 'paused'),
 * not skipped, so callers can show that the event will return.
 * An 'ended' exception stops the stream after that date.
 */
export function upcomingOccurrences(
  rule: ScheduleRule,
  exceptions: OccurrenceException[],
  pause: SeriesPause | null,
  fromDate: string,
  count: number,
): Occurrence[] {
  // Build an exception map keyed by date
  const exMap = new Map<string, OccurrenceException>()
  for (const ex of exceptions) exMap.set(ex.date, ex)

  // We may need more raw dates than `count` if some are skipped
  // Fetch a generous batch and filter
  const rawDates = expandRule(rule, fromDate, count * 4 + 10)

  const results: Occurrence[] = []
  for (const date of rawDates) {
    if (results.length >= count) break

    const ex = exMap.get(date)

    if (ex) {
      if (ex.status === 'ended') {
        // ended: stop the stream here (don't include ended date)
        break
      }
      results.push({
        date,
        status: ex.status,
        note:   ex.note ?? undefined,
      })
      continue
    }

    // Check series-level pause
    if (pause) {
      const pausedOnDate = pause.until === null || date <= pause.until
      if (pausedOnDate) {
        results.push({
          date,
          status: 'paused',
          note:   pause.note ?? undefined,
        })
        continue
      }
    }

    results.push({ date, status: 'on' })
  }
  return results
}

// ── describeSchedule ──────────────────────────────────────────────────────────

/** "2027-01-14" → "Thu, Jan 14, 2027": a one-off's date as a person reads it. */
function fmtOneoffDate(date: string): string {
  const { dayShort, monthShort, day } = parseDateLocal(date)
  return `${dayShort}, ${monthShort} ${day}, ${date.slice(0, 4)}`
}

/**
 * Human-readable description of a schedule rule, e.g.:
 *   "Every Sunday, 6:30 PM"
 *   "Every other Tuesday, 7 PM"
 *   "1st and 3rd Sunday of every month, 8 PM"
 *   "The 1st of every month, 7 PM"
 */
export function describeSchedule(rule: ScheduleRule): string {
  const time = fmtTime(rule.startTime)

  if (rule.kind === 'oneoff') {
    const dates = [...rule.dates].sort()
    if (dates.length === 0) return time
    if (dates.length === 1) return `${fmtOneoffDate(dates[0])}, ${time}`
    return `${dates.length} dates, starting ${fmtOneoffDate(dates[0])}, ${time}`
  }

  if (rule.kind === 'weekly') {
    const dayNames = rule.days.map(d => DOW_NAME[d])
    const daysStr  = listJoin(dayNames)
    const freqStr  =
      rule.everyWeeks === 1 ? 'Every' :
      rule.everyWeeks === 2 ? 'Every other' :
      `Every ${rule.everyWeeks} weeks on`
    return `${freqStr} ${daysStr}, ${time}`
  }

  // monthly
  if (rule.by === 'weekday') {
    const weekLabels = rule.weeks.map(w => w === -1 ? 'Last' : ORDINAL[w])
    const weeksStr   = listJoin(weekLabels)
    const dayName    = DOW_NAME[rule.day]
    const every      = rule.everyMonths === 1 ? 'every month' : `every ${rule.everyMonths} months`
    return `${weeksStr} ${dayName} of ${every}, ${time}`
  }

  // monthly by date
  const dateLabels = rule.dates.map(d => d === -1 ? 'Last' : ordinal(d))
  const datesStr   = listJoin(dateLabels)
  const every      = rule.everyMonths === 1 ? 'every month' : `every ${rule.everyMonths} months`
  return `The ${datesStr} of ${every}, ${time}`
}

function ordinal(n: number): string {
  if (n >= 11 && n <= 13) return `${n}th`
  const s = ['th','st','nd','rd']
  const v = n % 100
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`
}

function listJoin(items: string[]): string {
  if (items.length === 0) return ''
  if (items.length === 1) return items[0]
  if (items.length === 2) return `${items[0]} and ${items[1]}`
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`
}

// ── Migration helpers ─────────────────────────────────────────────────────────

/**
 * Convert an iCal FREQ=WEEKLY rrule string to a WeeklyRule.
 * Returns null if the rrule is unrecognised.
 */
export function rruleToScheduleRule(
  rrule: string,
  startTime: string,
): WeeklyRule | null {
  if (!rrule.includes('FREQ=WEEKLY')) return null

  const days = parseWeeklyByDay(rrule)
  if (days.length === 0) return null

  const intervalMatch = rrule.match(/INTERVAL=(\d+)/)
  const everyWeeks    = intervalMatch ? Math.max(1, parseInt(intervalMatch[1], 10)) : 1

  return {
    kind:       'weekly',
    everyWeeks,
    days:       days.sort(),
    startDate:  '2000-01-02',  // epoch Sunday, matches event-generator.ts
    startTime,
    signupTime: startTime,
  }
}

/**
 * Sign-up time to show on an event page, or null. Shown only when the rule
 * records a sign-up time that differs from the start time: rules made from
 * a bare start time carry signupTime equal to startTime, which is an
 * unknown, not a fact.
 */
export function signupTimeToShow(ruleJson: string | null | undefined): string | null {
  if (!ruleJson) return null
  try {
    const r = JSON.parse(ruleJson) as { startTime?: string; signupTime?: string }
    if (r.signupTime && r.signupTime !== r.startTime) return r.signupTime
  } catch { /* unreadable rule: show nothing */ }
  return null
}

/** Split a comma-separated host_names value into trimmed names. */
export function splitHostNames(raw: string | null | undefined): string[] {
  return (raw ?? '').split(',').map(n => n.trim()).filter(Boolean)
}

/** "A", "A and B", "A, B and C". */
export function joinHostNames(names: string[]): string {
  if (names.length <= 1) return names.join('')
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}
