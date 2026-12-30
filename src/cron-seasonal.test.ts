import { afterEach, describe, expect, it, vi } from 'vitest'
import { runCron } from './cron-handler'

vi.mock('@cloudflare/puppeteer', () => ({ default: {} }))

const SERIES = {
  id: 's_f3ff22ee', venue_id: 'v', name: 'Black Mountain Friday Night Jam', category: 'jam',
  tags: '[]', rrule: 'FREQ=WEEKLY;BYDAY=FR', start_time: '18:00', duration_min: 180,
  seasonal_start: '[{"months":[6,7,8,9],"start_time":"19:00"}]',
  source_url: 'https://blackmountaincafeandlounge.com/', last_confirmed_at: null, rule_json: null,
}

/** A D1 stand-in: one active series; records the event rows the cron binds. */
function fakeEnv(rows: unknown[][]) {
  const statement = (sql: string, args: unknown[] = []) => ({
    sql, args,
    bind: (...a: unknown[]) => statement(sql, a),
    all: async () => ({ results: sql.includes('FROM series s') ? [SERIES] : [] }),
    run: async () => ({ meta: { changes: 0 } }),
  })
  return {
    DB: {
      prepare: (sql: string) => statement(sql),
      batch: async (batch: { sql: string; args: unknown[] }[]) => batch.map(s => {
        if (s.sql.includes('INSERT OR IGNORE INTO events')) rows.push(s.args)
        return { meta: { changes: 1 } }
      }),
    },
  } as unknown as Env
}

afterEach(() => { vi.useRealTimers() })

describe('cron generator with a seasonal start time', () => {
  it('generates June Fridays at 19:00 and earlier ones at 18:00', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-03-10T17:00:00Z'))
    const rows: unknown[][] = []
    await runCron(fakeEnv(rows))
    // bind order: id, series, venue, name, category, tags, date, start, end, ...
    const times = Object.fromEntries(rows.map(r => [r[6], `${r[7]}-${r[8]}`]))
    expect(times['2027-03-12']).toBe('18:00-21:00')
    expect(times['2027-05-28']).toBe('18:00-21:00')
    expect(times['2027-06-04']).toBe('19:00-22:00')
    expect(Object.keys(times).filter(d => d >= '2027-06-01').length).toBeGreaterThan(0)
  })
})
