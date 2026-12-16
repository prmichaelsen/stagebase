/**
 * The one place Stagebase reads BYDAY out of a series rrule and turns it
 * into words. Every display surface (series page, by-venue page, host page,
 * host chat, OG card) and the event generator go through here, so weekly
 * and monthly nth-weekday rules read the same everywhere.
 *
 * Supported:
 *   FREQ=WEEKLY[;INTERVAL=N];BYDAY=MO,TH
 *   FREQ=MONTHLY[;INTERVAL=N];BYDAY=2TH,4TH   (n = 1..4 or -1 = last)
 *
 * Anything else parses to null, and the label helpers return null or []
 * rather than guess a schedule the source never gave.
 */

import { DAY_LONG, DAY_SHORT } from './labels'

export type WeekOrdinal = 1 | 2 | 3 | 4 | -1

export type ParsedRrule =
  | { freq: 'weekly'; interval: number; days: number[] }
  | { freq: 'monthly'; interval: number; byDay: { day: number; weeks: WeekOrdinal[] }[] }

const DAY_MAP: Record<string, number> = {
  SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6,
}

const ORDINAL: Record<WeekOrdinal, string> = {
  1: '1st', 2: '2nd', 3: '3rd', 4: '4th', [-1]: 'Last',
}

function bydayTokens(rrule: string): string[] | null {
  const m = rrule.match(/BYDAY=([-+0-9A-Z,]+)/)
  return m ? m[1].split(',').filter(Boolean) : null
}

/** INTERVAL value, default 1. */
export function parseInterval(rrule: string): number {
  const m = rrule.match(/INTERVAL=(\d+)/)
  return m ? Math.max(1, parseInt(m[1], 10)) : 1
}

/** Weekly BYDAY → weekday numbers (0=Sun … 6=Sat); [] if any token is ordinal or unknown. */
export function parseWeeklyByDay(rrule: string): number[] {
  const toks = bydayTokens(rrule)
  if (!toks) return []
  const days: number[] = []
  for (const t of toks) {
    const d = DAY_MAP[t]
    if (d === undefined) return []
    if (!days.includes(d)) days.push(d)
  }
  return days
}

/**
 * Ordinal BYDAY tokens (2TH, -1FR, +1SU) → weekday → week ordinals, in the
 * order the days first appear. Null when BYDAY is missing or any token is
 * not a supported ordinal form, so a half-understood rule is never used.
 */
export function parseMonthlyByDay(rrule: string): Map<number, WeekOrdinal[]> | null {
  const toks = bydayTokens(rrule)
  if (!toks) return null
  const out = new Map<number, WeekOrdinal[]>()
  for (const tok of toks) {
    const t = tok.match(/^([+-]?\d)([A-Z]{2})$/)
    if (!t) return null
    const n = parseInt(t[1], 10)
    const day = DAY_MAP[t[2]]
    if (day === undefined) return null
    if (n !== -1 && (n < 1 || n > 4)) return null
    const weeks = out.get(day) ?? []
    if (!weeks.includes(n as WeekOrdinal)) weeks.push(n as WeekOrdinal)
    out.set(day, weeks)
  }
  return out.size > 0 ? out : null
}

/** Parse a series rrule into a weekly or monthly-by-weekday shape; null if unsupported. */
export function parseRrule(rrule: string | null | undefined): ParsedRrule | null {
  if (!rrule) return null
  const r = rrule.replace(/^RRULE:/, '')
  const interval = parseInterval(r)
  if (r.includes('FREQ=WEEKLY')) {
    const days = parseWeeklyByDay(r)
    return days.length ? { freq: 'weekly', interval, days } : null
  }
  if (r.includes('FREQ=MONTHLY')) {
    const m = parseMonthlyByDay(r)
    if (!m) return null
    const byDay = [...m].map(([day, weeks]) => ({
      day,
      weeks: [...weeks].sort((a, b) => (a === -1 ? 5 : a) - (b === -1 ? 5 : b)),
    }))
    return { freq: 'monthly', interval, byDay }
  }
  return null
}

function listJoin(items: string[], and = 'and'): string {
  if (items.length <= 1) return items[0] ?? ''
  if (items.length === 2) return `${items[0]} ${and} ${items[1]}`
  return `${items.slice(0, -1).join(', ')}, ${and} ${items[items.length - 1]}`
}

function weeksLabel(weeks: WeekOrdinal[], and = 'and'): string {
  return listJoin(weeks.map(w => ORDINAL[w]), and)
}

/**
 * Sentence label for the series page.
 *   "Every Thursday", "Every other Sunday", "Every Monday, Friday",
 *   "2nd and 4th Thursday of every month", "Last Friday of every 2 months".
 */
export function rruleRecurrenceLabel(rrule: string | null | undefined): string | null {
  const p = parseRrule(rrule)
  if (!p) return null
  if (p.freq === 'weekly') {
    const days = p.days.map(d => DAY_LONG[d]).join(', ')
    if (p.interval === 1) return `Every ${days}`
    if (p.interval === 2) return `Every other ${days}`
    return `Every ${p.interval} weeks on ${days}`
  }
  const every = p.interval === 1 ? 'every month' : `every ${p.interval} months`
  const parts = p.byDay.map(b => `${weeksLabel(b.weeks)} ${DAY_LONG[b.day]}`)
  return `${listJoin(parts)} of ${every}`
}

/**
 * Plural day phrase for host-facing text.
 *   "Thursdays", "Mondays, Fridays", "2nd and 4th Thursdays of the month".
 * Null when the rule is not understood (callers say "schedule unknown").
 */
export function rruleDaysPhrase(rrule: string | null | undefined): string | null {
  const p = parseRrule(rrule)
  if (!p) return null
  if (p.freq === 'weekly') {
    const days = p.days.map(d => `${DAY_LONG[d]}s`).join(', ')
    if (p.interval === 1) return days
    if (p.interval === 2) return `Every other ${p.days.map(d => DAY_LONG[d]).join(', ')}`
    return `Every ${p.interval} weeks on ${p.days.map(d => DAY_LONG[d]).join(', ')}`
  }
  const parts = p.byDay.map(b => `${weeksLabel(b.weeks)} ${DAY_LONG[b.day]}s`)
  const of = p.interval === 1 ? 'of the month' : `every ${p.interval} months`
  return `${listJoin(parts)} ${of}`
}

/**
 * Compact day chips: weekly → ["Mon", "Thu"]; monthly → ["2nd & 4th Thu"].
 * Used by the by-venue rows and the OG card.
 */
export function rruleDayChips(rrule: string | null | undefined): string[] {
  const p = parseRrule(rrule)
  if (!p) return []
  if (p.freq === 'weekly') return p.days.map(d => DAY_SHORT[d])
  return p.byDay.map(b => `${weeksLabel(b.weeks, '&')} ${DAY_SHORT[b.day]}`)
}

/**
 * Short cadence line for the OG card, under the day and time.
 *   "Every week", "Every other week", "2nd & 4th of the month",
 *   "Monthly" (several monthly days). Null when the rule is not understood.
 */
export function rruleCadence(rrule: string | null | undefined): string | null {
  const p = parseRrule(rrule)
  if (!p) return null
  if (p.freq === 'weekly') {
    if (p.interval === 1) return 'Every week'
    if (p.interval === 2) return 'Every other week'
    return `Every ${p.interval} weeks`
  }
  if (p.interval !== 1) return `Every ${p.interval} months`
  if (p.byDay.length === 1) return `${weeksLabel(p.byDay[0].weeks, '&')} of the month`
  return 'Monthly'
}
