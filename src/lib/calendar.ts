// Pure calendar helpers — no I/O, no Worker deps.
// Used by api-handler.ts for ICS download and Google Calendar links.

export interface CalendarEvent {
  name: string
  date: string              // YYYY-MM-DD
  start_time: string | null // HH:MM or null for all-day
  end_time: string | null   // HH:MM or null
  venue_name?: string
  venue_address?: string | null
  series_description?: string | null
}

/** Add N hours to an "HH:MM" time string. Wraps around midnight. */
export function addHoursToTime(timeStr: string, hours: number): string {
  const [h, m] = timeStr.split(':').map(Number)
  const totalMinutes = h * 60 + m + hours * 60
  const newH = Math.floor(totalMinutes / 60) % 24
  const newM = totalMinutes % 60
  return `${String(newH).padStart(2, '0')}:${String(newM).padStart(2, '0')}`
}

/** Next calendar day for a "YYYY-MM-DD" string; returned as "YYYYMMDD". */
export function nextDayCompact(dateStr: string): string {
  const [y, mo, d] = dateStr.split('-').map(Number)
  const next = new Date(Date.UTC(y, mo - 1, d + 1))
  const ny = next.getUTCFullYear()
  const nm = String(next.getUTCMonth() + 1).padStart(2, '0')
  const nd = String(next.getUTCDate()).padStart(2, '0')
  return `${ny}${nm}${nd}`
}

/** Escape text per RFC 5545 §3.3.11. */
function escapeIcs(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n')
}

// America/Phoenix — MST, no DST, UTC-7 always.
const VTIMEZONE_LINES = [
  'BEGIN:VTIMEZONE',
  'TZID:America/Phoenix',
  'BEGIN:STANDARD',
  'DTSTART:19700101T000000',
  'TZOFFSETFROM:-0700',
  'TZOFFSETTO:-0700',
  'TZNAME:MST',
  'END:STANDARD',
  'END:VTIMEZONE',
]

/**
 * Build an RFC 5545 iCalendar string for a single event.
 * Pass `dtstamp` (format: "YYYYMMDDTHHMMSSz") to get deterministic
 * output in tests; omit to use the current time.
 */
export function buildIcs(event: CalendarEvent, dtstamp?: string): string {
  const stamp =
    dtstamp ??
    new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')

  const uid =
    `${event.date}-${event.name.replace(/\s+/g, '-').toLowerCase()}@stagebase.app`
  const datePart = event.date.replace(/-/g, '')

  let dtstart: string
  let dtend: string

  if (event.start_time) {
    // Timed event: default end = start + 2 h when end_time is absent.
    const endTime = event.end_time ?? addHoursToTime(event.start_time, 2)
    dtstart = `DTSTART;TZID=America/Phoenix:${datePart}T${event.start_time.replace(':', '')}00`
    dtend   = `DTEND;TZID=America/Phoenix:${datePart}T${endTime.replace(':', '')}00`
  } else {
    // All-day: VALUE=DATE, exclusive end = next calendar day.
    dtstart = `DTSTART;VALUE=DATE:${datePart}`
    dtend   = `DTEND;VALUE=DATE:${nextDayCompact(event.date)}`
  }

  const location = [event.venue_name, event.venue_address]
    .filter(Boolean)
    .join(', ')
  const description = event.series_description ?? ''

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Stagebase//EN',
    'CALSCALE:GREGORIAN',
    ...VTIMEZONE_LINES,
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${stamp}`,
    dtstart,
    dtend,
    `SUMMARY:${escapeIcs(event.name)}`,
    location   ? `LOCATION:${escapeIcs(location)}`     : '',
    description ? `DESCRIPTION:${escapeIcs(description)}` : '',
    'END:VEVENT',
    'END:VCALENDAR',
  ]

  return lines.filter(l => l !== '').join('\r\n')
}

/**
 * Build a Google Calendar "Add event" redirect URL.
 * - ctz=America/Phoenix so floating local times land correctly.
 * - end defaults to start + 2 h when end_time is absent.
 * - All-day uses exclusive next day as end.
 */
export function buildGcalUrl(event: CalendarEvent): string {
  const datePart = event.date.replace(/-/g, '')

  let dates: string
  if (event.start_time) {
    const endTime = event.end_time ?? addHoursToTime(event.start_time, 2)
    dates = `${datePart}T${event.start_time.replace(':', '')}00/${datePart}T${endTime.replace(':', '')}00`
  } else {
    dates = `${datePart}/${nextDayCompact(event.date)}`
  }

  const p = new URLSearchParams({
    action:   'TEMPLATE',
    text:     event.name,
    dates,
    ctz:      'America/Phoenix',
    details:  event.series_description ?? '',
    location: [event.venue_name, event.venue_address].filter(Boolean).join(', '),
  })
  return `https://calendar.google.com/calendar/event?${p.toString()}`
}
