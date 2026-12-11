/**
 * RRULE expander for StageBase — handles FREQ=WEEKLY;BYDAY=X patterns.
 * Phoenix stays at UTC-7 year-round (no DST). All times stored as local.
 *
 * Supported rrule format: FREQ=WEEKLY;BYDAY=SU|MO|TU|WE|TH|FR|SA
 * (also handles BYDAY=TU,FR for multi-day series, though none exist yet)
 */

const DAY_MAP: Record<string, number> = {
  SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6,
}

/** Parse BYDAY value → array of weekday numbers (0=Sun … 6=Sat). */
function parseByDay(rrule: string): number[] {
  const m = rrule.match(/BYDAY=([A-Z,]+)/)
  if (!m) return []
  return m[1].split(',').map(d => DAY_MAP[d]).filter(n => n !== undefined)
}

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

/** Day-of-week (0=Sun) for a YYYY-MM-DD string in UTC (date strings are UTC midnight). */
function dowOfDate(dateStr: string): number {
  const [y, mo, d] = dateStr.split('-').map(Number)
  return new Date(Date.UTC(y, mo - 1, d)).getUTCDay()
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
 * Expand a weekly series into event specs for the window [from, to] inclusive.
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
    duration_min: number | null
  },
  from: string,
  to: string,
): EventSpec[] {
  if (!series.rrule) return []
  if (!series.rrule.includes('FREQ=WEEKLY')) return []

  const targetDays = parseByDay(series.rrule)
  if (targetDays.length === 0) return []

  const events: EventSpec[] = []
  let cursor = from

  while (cursor <= to) {
    const dow = dowOfDate(cursor)
    if (targetDays.includes(dow)) {
      let end_time: string | null = null
      if (series.start_time && series.duration_min) {
        const [hh, mm] = series.start_time.split(':').map(Number)
        const totalMin = hh * 60 + mm + series.duration_min
        const endH = Math.floor(totalMin / 60) % 24
        const endM = totalMin % 60
        end_time = `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`
      }
      events.push({
        date: cursor,
        series_id: series.id,
        venue_id: series.venue_id,
        name: series.name,
        category: series.category,
        tags: series.tags,
        start_time: series.start_time,
        end_time,
      })
    }
    cursor = addDays(cursor, 1)
  }

  return events
}
