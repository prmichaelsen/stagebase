import { describe, it, expect } from 'vitest'
import {
  addHoursToTime,
  nextDayCompact,
  buildIcs,
  buildGcalUrl,
} from './calendar'

// ── helpers ───────────────────────────────────────────────────────────────────

describe('addHoursToTime', () => {
  it('adds 2 hours in the middle of the day', () => {
    expect(addHoursToTime('19:00', 2)).toBe('21:00')
  })
  it('preserves minutes', () => {
    expect(addHoursToTime('19:30', 2)).toBe('21:30')
  })
  it('wraps past midnight', () => {
    expect(addHoursToTime('23:00', 2)).toBe('01:00')
  })
})

describe('nextDayCompact', () => {
  it('advances to the next day', () => {
    expect(nextDayCompact('2026-12-12')).toBe('20261213')
  })
  it('handles end-of-month', () => {
    expect(nextDayCompact('2026-11-30')).toBe('20261201')
  })
  it('handles end-of-year', () => {
    expect(nextDayCompact('2026-12-31')).toBe('20270101')
  })
})

// ── shared fixtures ───────────────────────────────────────────────────────────

const STAMP = '20261212T195000Z'

const BASE = {
  name: 'Ugly Sweater Open Mic',
  date: '2026-12-12',
  venue_name: 'Rebel Lounge',
  venue_address: '2303 N. 24th St, Phoenix, AZ',
  series_description: 'Monthly comedy open mic.',
}

// ── buildIcs ──────────────────────────────────────────────────────────────────

describe('buildIcs — event with end_time', () => {
  const ics = buildIcs({ ...BASE, start_time: '19:00', end_time: '21:00' }, STAMP)

  it('uses DTSTART with TZID', () => {
    expect(ics).toContain('DTSTART;TZID=America/Phoenix:20261212T190000')
  })
  it('uses provided DTEND with TZID', () => {
    expect(ics).toContain('DTEND;TZID=America/Phoenix:20261212T210000')
  })
  it('includes UID', () => {
    expect(ics).toContain('UID:2026-12-12-ugly-sweater-open-mic@stagebase.app')
  })
  it('includes DTSTAMP', () => {
    expect(ics).toContain('DTSTAMP:' + STAMP)
  })
  it('includes VTIMEZONE block for America/Phoenix', () => {
    expect(ics).toContain('BEGIN:VTIMEZONE')
    expect(ics).toContain('TZID:America/Phoenix')
    expect(ics).toContain('END:VTIMEZONE')
  })
  it('begins with BEGIN:VCALENDAR', () => {
    expect(ics.startsWith('BEGIN:VCALENDAR')).toBe(true)
  })
  it('ends with END:VCALENDAR', () => {
    expect(ics.endsWith('END:VCALENDAR')).toBe(true)
  })
  it('uses CRLF line endings throughout', () => {
    const linesByCRLF = ics.split('\r\n')
    // After splitting on CRLF, no fragment should contain a bare \n
    expect(linesByCRLF.every(l => !l.includes('\n'))).toBe(true)
  })
})

describe('buildIcs — event without end_time (default +2 h)', () => {
  const ics = buildIcs({ ...BASE, start_time: '19:00', end_time: null }, STAMP)

  it('defaults DTEND to start + 2 hours', () => {
    expect(ics).toContain('DTEND;TZID=America/Phoenix:20261212T210000')
  })
  it('still uses DTSTART correctly', () => {
    expect(ics).toContain('DTSTART;TZID=America/Phoenix:20261212T190000')
  })
  it('is not a zero-length event', () => {
    // DTSTART and DTEND must differ
    expect(ics).not.toContain(
      'DTSTART;TZID=America/Phoenix:20261212T190000\r\nDTEND;TZID=America/Phoenix:20261212T190000',
    )
  })
})

describe('buildIcs — all-day event (no start_time)', () => {
  const ics = buildIcs({ ...BASE, start_time: null, end_time: null }, STAMP)

  it('uses VALUE=DATE for DTSTART', () => {
    expect(ics).toContain('DTSTART;VALUE=DATE:20261212')
  })
  it('uses VALUE=DATE for DTEND with exclusive next day', () => {
    expect(ics).toContain('DTEND;VALUE=DATE:20261213')
  })
  it('is not a zero-length event', () => {
    expect(ics).not.toContain('DTSTART;VALUE=DATE:20261212\r\nDTEND;VALUE=DATE:20261212')
  })
})

// ── buildGcalUrl ──────────────────────────────────────────────────────────────

describe('buildGcalUrl — event with end_time', () => {
  const url = buildGcalUrl({ ...BASE, start_time: '19:00', end_time: '21:00' })
  const p = new URL(url).searchParams

  it('sets correct dates', () => {
    expect(p.get('dates')).toBe('20261212T190000/20261212T210000')
  })
  it('sets ctz=America/Phoenix', () => {
    expect(p.get('ctz')).toBe('America/Phoenix')
  })
  it('targets calendar.google.com', () => {
    expect(url.startsWith('https://calendar.google.com/')).toBe(true)
  })
})

describe('buildGcalUrl — event without end_time (default +2 h)', () => {
  const url = buildGcalUrl({ ...BASE, start_time: '19:00', end_time: null })
  const p = new URL(url).searchParams

  it('defaults end to start + 2 hours', () => {
    expect(p.get('dates')).toBe('20261212T190000/20261212T210000')
  })
  it('is not a zero-length event', () => {
    expect(p.get('dates')).not.toBe('20261212T190000/20261212T190000')
  })
  it('still sets ctz', () => {
    expect(p.get('ctz')).toBe('America/Phoenix')
  })
})

describe('buildGcalUrl — all-day event', () => {
  const url = buildGcalUrl({ ...BASE, start_time: null, end_time: null })
  const p = new URL(url).searchParams

  it('uses exclusive next day', () => {
    expect(p.get('dates')).toBe('20261212/20261213')
  })
  it('still sets ctz', () => {
    expect(p.get('ctz')).toBe('America/Phoenix')
  })
})
