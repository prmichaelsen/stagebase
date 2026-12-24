/**
 * Unit tests for scripts/lib/notify.mjs: when a recorded check is a real
 * change of verdict, what the public message holds, and how the POST to
 * /api/notify-change carries the secret.
 */
import { describe, it, expect } from 'vitest'
// @ts-expect-error plain .mjs helper, no types
import { verdictNotice, sendNotifyChange } from './notify.mjs'

const SOURCE_TEXT = 'INTERNAL: fetched venue page 403, searched three leads, nothing dated'
const SOURCE_NOTE = 'The venue page no longer lists this night. Checked Dec 24.'

describe('verdictNotice', () => {
  it('unverified after unverified: no notice', () => {
    expect(verdictNotice({ previousVerdict: 'unverified', newVerdict: 'unverified', sourceNote: SOURCE_NOTE })).toBeNull()
  })

  it('never checked, then unverified: no notice (no check counts as unverified)', () => {
    expect(verdictNotice({ previousVerdict: null, newVerdict: 'unverified' })).toBeNull()
    expect(verdictNotice({ previousVerdict: undefined, newVerdict: 'unverified' })).toBeNull()
  })

  it('confirmed or likely, then unverified: one notice with the public note', () => {
    for (const previousVerdict of ['confirmed', 'likely']) {
      const n = verdictNotice({ previousVerdict, newVerdict: 'unverified', sourceNote: SOURCE_NOTE })
      expect(n).toEqual({
        change: 'This event status is now unverified — please check the source for the latest info',
        note: SOURCE_NOTE,
      })
    }
  })

  it('no source note: the note is null, never the source text', () => {
    const n = verdictNotice({ previousVerdict: 'confirmed', newVerdict: 'unverified' })
    expect(n.note).toBeNull()
    expect(verdictNotice({ previousVerdict: 'confirmed', newVerdict: 'unverified', sourceNote: '  ' }).note).toBeNull()
    // The function takes no source text at all.
    const withExtra = verdictNotice({ previousVerdict: 'confirmed', newVerdict: 'unverified', sourceText: SOURCE_TEXT })
    expect(JSON.stringify(withExtra)).not.toContain('INTERNAL')
  })

  it('a real cancellation notifies, from any earlier verdict', () => {
    for (const previousVerdict of ['confirmed', 'likely', 'unverified', null]) {
      const n = verdictNotice({ previousVerdict, newVerdict: 'cancelled', sourceNote: SOURCE_NOTE })
      expect(n).toEqual({ change: 'This event has been cancelled', note: SOURCE_NOTE })
    }
  })

  it('cancelled after cancelled: no notice', () => {
    expect(verdictNotice({ previousVerdict: 'cancelled', newVerdict: 'cancelled' })).toBeNull()
  })

  it('a move to confirmed or likely is not announced', () => {
    expect(verdictNotice({ previousVerdict: 'unverified', newVerdict: 'confirmed' })).toBeNull()
    expect(verdictNotice({ previousVerdict: 'unverified', newVerdict: 'likely' })).toBeNull()
    expect(verdictNotice({ previousVerdict: 'confirmed', newVerdict: 'likely' })).toBeNull()
  })
})

function stubFetch(status = 200) {
  const calls: { url: string; init: RequestInit }[] = []
  const fetchImpl = async (url: string, init: RequestInit) => {
    calls.push({ url, init })
    return new Response('{}', { status })
  }
  return { calls, fetchImpl }
}

const PAYLOAD = { series_id: 's_x', occurrence_date: null, change: 'This event has been cancelled', note: SOURCE_NOTE }
const quiet = () => {}

describe('sendNotifyChange', () => {
  it('with the secret: one POST carrying the Bearer header and the payload', async () => {
    const { calls, fetchImpl } = stubFetch(200)
    const r = await sendNotifyChange({ apiUrl: 'https://stagebase.app', secret: 's3cret', payload: PAYLOAD, fetchImpl, log: quiet })
    expect(r).toEqual({ sent: true, status: 200 })
    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe('https://stagebase.app/api/notify-change')
    expect(calls[0].init.method).toBe('POST')
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe('Bearer s3cret')
    expect(JSON.parse(String(calls[0].init.body))).toEqual(PAYLOAD)
  })

  it('without the secret: nothing is sent and the result and log say so', async () => {
    const { calls, fetchImpl } = stubFetch(200)
    const lines: string[] = []
    const r = await sendNotifyChange({ apiUrl: 'https://stagebase.app', secret: '', payload: PAYLOAD, fetchImpl, log: (l: string) => lines.push(l) })
    expect(r).toEqual({ sent: false, reason: 'NOTIFY_SECRET is not set' })
    expect(calls).toHaveLength(0)
    expect(lines.join('\n')).toContain('NOT SENT')
    expect(lines.join('\n')).toContain('NOTIFY_SECRET=stagebase-notify.secret')
  })

  it('a refused request is reported, not thrown', async () => {
    const { fetchImpl } = stubFetch(401)
    const r = await sendNotifyChange({ apiUrl: 'https://stagebase.app', secret: 'old', payload: PAYLOAD, fetchImpl, log: quiet })
    expect(r).toEqual({ sent: false, reason: 'HTTP 401', status: 401 })
  })

  it('a network failure is reported, not thrown', async () => {
    const fetchImpl = async () => { throw new Error('boom') }
    const r = await sendNotifyChange({ apiUrl: 'https://stagebase.app', secret: 's', payload: PAYLOAD, fetchImpl, log: quiet })
    expect(r.sent).toBe(false)
    expect(r.reason).toContain('boom')
  })

  it('a --local run never reaches the real site', async () => {
    const { calls, fetchImpl } = stubFetch(200)
    const r = await sendNotifyChange({ apiUrl: 'https://stagebase.app', secret: 's3cret', local: true, payload: PAYLOAD, fetchImpl, log: quiet })
    expect(r).toEqual({ sent: false, reason: 'local run' })
    expect(calls).toHaveLength(0)
  })

  it('a --local run may reach a capture server on this machine', async () => {
    const { calls, fetchImpl } = stubFetch(200)
    const r = await sendNotifyChange({ apiUrl: 'http://127.0.0.1:9', secret: 's3cret', local: true, payload: PAYLOAD, fetchImpl, log: quiet })
    expect(r.sent).toBe(true)
    expect(calls).toHaveLength(1)
  })
})
