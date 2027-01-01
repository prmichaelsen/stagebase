// The queries that name a series' next date, run on the real schema.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { memoryD1 } from '../../scripts/lib/memory-d1'
import { getNextConfirmedDate } from '../utils/db'
import { nextEventLabel } from './dates'
import { listHostSeries } from './host-series'

const S = 's_nextdate'
let d1: ReturnType<typeof memoryD1>

const event = (date: string, status = 'confirmed') => d1.exec(
  `INSERT INTO events (id, series_id, venue_id, name, category, date, start_time, status, source_url)
   VALUES ('ev_${date}', '${S}', 'v_nextdate', 'Mic', 'music_mic', '${date}', '18:00', '${status}', 'https://example.com')`)
const exception = (date: string, status = 'skipped') => d1.exec(
  `INSERT INTO occurrence_exceptions (id, series_id, date, status, created_at)
   VALUES ('ox_${date}', '${S}', '${date}', '${status}', 0)`)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2027-01-01T17:00:00Z'))
  d1 = memoryD1()
  d1.exec(`
    INSERT INTO venues (id, name, city, source_url) VALUES ('v_nextdate', 'The Room', 'Mesa', 'https://example.com');
    INSERT INTO series (id, venue_id, name, category, rrule, start_time, source_url)
      VALUES ('${S}', 'v_nextdate', 'Mic', 'music_mic', 'FREQ=WEEKLY;BYDAY=TH', '18:00', 'https://example.com')`)
})
afterEach(() => { vi.useRealTimers() })

describe('getNextConfirmedDate (the page after a "Did it happen?" answer)', () => {
  it('passes over a skipped date', async () => {
    event('2026-12-31'); event('2027-01-07'); event('2027-01-14')
    exception('2027-01-07')
    expect(await getNextConfirmedDate(d1.db, S, '2026-12-31')).toEqual({ date: '2027-01-14', start_time: '18:00' })
  })

  it('does not name a past date when the answer comes weeks later', async () => {
    event('2026-12-10'); event('2026-12-17'); event('2027-01-07')
    expect((await getNextConfirmedDate(d1.db, S, '2026-12-10'))?.date).toBe('2027-01-07')
  })

  it('is null when every later date is skipped or cancelled', async () => {
    event('2027-01-07'); event('2027-01-14', 'cancelled')
    exception('2027-01-07')
    expect(await getNextConfirmedDate(d1.db, S, '2026-12-31')).toBeNull()
  })

  it('labels the date with a 12-hour time', () => {
    expect(nextEventLabel('2027-01-14', '18:30')).toBe('Thu Jan 14 · 6:30 PM')
    expect(nextEventLabel('2027-01-14', null)).toBe('Thu Jan 14')
  })
})

describe('listHostSeries (the host dashboard)', () => {
  beforeEach(() => d1.exec(`
    INSERT INTO hosts (id, name, email) VALUES ('h1', 'Sam', 'sam@example.com');
    INSERT INTO host_claims (id, host_id, series_id, role, method, status, created_at)
      VALUES ('hc1', 'h1', '${S}', 'host', 'code', 'approved', 0)`))

  it('gives the next date that is on and the next skipped date', async () => {
    event('2026-12-31'); event('2027-01-07'); event('2027-01-14')
    exception('2026-12-24'); exception('2027-01-07')
    expect(await listHostSeries(d1.db, 'h1')).toEqual([expect.objectContaining({
      series_id: S, claim_status: 'approved', venue_name: 'The Room', is_paused: 0,
      next_date: '2027-01-14', next_skip_date: '2027-01-07', reminder_count: 0,
    })])
  })

  it('marks a paused series', async () => {
    d1.exec(`INSERT INTO series_pause (series_id) VALUES ('${S}')`)
    expect(await listHostSeries(d1.db, 'h1')).toEqual([
      expect.objectContaining({ is_paused: 1, next_date: null, next_skip_date: null }),
    ])
  })
})
