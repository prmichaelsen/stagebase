// Which date a host check-in asks about, run on the real schema.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { memoryD1 } from '../../scripts/lib/memory-d1'
import { runHostCheckinSweep } from './host-checkins'
import { sendEmail } from './mandrill'

vi.mock('./mandrill', () => ({ sendEmail: vi.fn(async () => ({ ok: true })) }))

const S = 's_checkin'
let d1: ReturnType<typeof memoryD1>

const event = (date: string, status = 'confirmed') => d1.exec(
  `INSERT INTO events (id, series_id, venue_id, name, category, date, start_time, status, source_url)
   VALUES ('ev_${date}', '${S}', 'v_checkin', 'Mic', 'music_mic', '${date}', '18:00', '${status}', 'https://example.com')`)
const skip = (date: string) => d1.exec(
  `INSERT INTO occurrence_exceptions (id, series_id, date, status, created_at)
   VALUES ('ox_${date}', '${S}', '${date}', 'skipped', 0)`)

/** Run the daily sweep at 7 AM Phoenix; return the subjects sent and the tokens made. */
async function sweep(day: string) {
  vi.setSystemTime(new Date(`${day}T14:00:00Z`))
  vi.mocked(sendEmail).mockClear()
  await runHostCheckinSweep({ DB: d1.db, MANDRILL_API_KEY: 'test' } as unknown as Env)
  const { results } = await d1.db.prepare(
    'SELECT kind, occurrence_date, expires_at FROM host_checkin_tokens ORDER BY rowid').all<{
      kind: string; occurrence_date: string; expires_at: number }>()
  return { subjects: vi.mocked(sendEmail).mock.calls.map(c => c[1].subject), tokens: results }
}

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.useFakeTimers({ toFake: ['Date'] })
  d1 = memoryD1()
  d1.exec(`
    INSERT INTO venues (id, name, city, source_url) VALUES ('v_checkin', 'The Room', 'Mesa', 'https://example.com');
    INSERT INTO series (id, venue_id, name, category, start_time, source_url, status)
      VALUES ('${S}', 'v_checkin', 'Mic', 'music_mic', '18:00', 'https://example.com', 'active');
    INSERT INTO hosts (id, name, email) VALUES ('h1', 'Sam', 'sam@example.com');
    INSERT INTO host_claims (id, host_id, series_id, role, method, status, created_at)
      VALUES ('hc1', 'h1', '${S}', 'host', 'code', 'approved', 0)`)
})
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

describe('a weekly Thursday mic', () => {
  beforeEach(() => { for (const d of ['2027-01-07', '2027-01-14', '2027-01-21', '2027-01-28']) event(d) })

  it('asks on Friday about the next Thursday, and the link is for that date', async () => {
    const { subjects, tokens } = await sweep('2027-01-08')
    expect(subjects).toEqual(['Is Mic on for Thu Jan 14?'])
    expect(tokens).toMatchObject([{ kind: 'morning_after', occurrence_date: '2027-01-14' }])
  })

  it('gets one email a week', async () => {
    const all: string[] = []
    for (let d = 8; d <= 21; d++) all.push(...(await sweep(`2027-01-${String(d).padStart(2, '0')}`)).subjects)
    expect(all).toEqual(['Is Mic on for Thu Jan 14?', 'Is Mic on for Thu Jan 21?'])
  })

  it('passes over a skipped and a cancelled date', async () => {
    skip('2027-01-14')
    d1.exec(`UPDATE events SET status = 'cancelled' WHERE date = '2027-01-21'`)
    expect((await sweep('2027-01-08')).subjects).toEqual(['Is Mic on for Thu Jan 28?'])
  })

  it('sends nothing the morning after a skipped date', async () => {
    skip('2027-01-07')
    expect((await sweep('2027-01-08')).subjects).toEqual([])
  })

  it('does not send twice when the cron runs again', async () => {
    await sweep('2027-01-08')
    expect((await sweep('2027-01-08')).subjects).toEqual([])
  })
})

describe('a monthly mic', () => {
  beforeEach(() => { event('2027-01-07'); event('2027-02-04') })

  it('asks the morning after about next month', async () => {
    expect((await sweep('2027-01-08')).subjects).toEqual(['Is Mic on for Thu Feb 4?'])
  })

  it('asks a week before, with a link that lasts through the date in Phoenix', async () => {
    const { subjects, tokens } = await sweep('2027-01-28')
    expect(subjects).toEqual(['Is Mic on for Thu Feb 4?'])
    expect(tokens).toMatchObject([{ kind: 'week_before', occurrence_date: '2027-02-04' }])
    expect(new Date(tokens[0].expires_at * 1000).toISOString()).toBe('2027-02-05T07:00:00.000Z')
  })
})

it('sends nothing when the series has no later date', async () => {
  event('2027-01-07')
  expect((await sweep('2027-01-08')).subjects).toEqual([])
})
