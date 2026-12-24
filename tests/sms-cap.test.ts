import { describe, it, expect, vi } from 'vitest'
import { reserveSms, smsDailyCap, DEFAULT_SMS_DAILY_CAP } from '../src/lib/sms-cap'
import { buildSmsPayload, toE164 } from '../src/lib/mandrill'

function fakeKv() {
  const m = new Map<string, string>()
  return {
    get: async (k: string) => m.get(k) ?? null,
    put: async (k: string, v: string) => { m.set(k, v) },
    m,
  } as unknown as KVNamespace & { m: Map<string, string> }
}

describe('SMS daily cap', () => {
  it('defaults to 100 and reads SMS_DAILY_CAP', () => {
    expect(smsDailyCap({})).toBe(DEFAULT_SMS_DAILY_CAP)
    expect(smsDailyCap({ SMS_DAILY_CAP: '5' })).toBe(5)
    expect(smsDailyCap({ SMS_DAILY_CAP: 'abc' })).toBe(100)
  })

  it('allows sends up to the cap and refuses after', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const KV = fakeKv()
    const env = { KV, SMS_DAILY_CAP: '2' }
    expect(await reserveSms(env, '2026-12-24')).toBe(true)
    expect(await reserveSms(env, '2026-12-24')).toBe(true)
    expect(await reserveSms(env, '2026-12-24')).toBe(false)
    // a new day starts at zero
    expect(await reserveSms(env, '2026-12-25')).toBe(true)
  })

  it('a cap of 0 turns texts off', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await reserveSms({ KV: fakeKv(), SMS_DAILY_CAP: '0' }, '2026-12-24')).toBe(false)
  })
})

describe('Mandrill SMS payload', () => {
  it('normalizes to E.164', () => {
    expect(toE164('(602) 555-0100')).toBe('+16025550100')
    expect(toE164('+16025550100')).toBe('+16025550100')
  })

  it('uses the message.sms shape Cleanbook uses', () => {
    const p = buildSmsPayload('k', { to: '6025550100', fromNumber: '+16025550199', body: 'hi' })
    expect(p.message.sms).toEqual({
      text: 'hi', to: '+16025550100', from: '+16025550199',
      consent: 'onetime', track_clicks: false,
    })
  })
})

import { parseSmsResponse } from '../src/lib/mandrill'

describe('Mandrill send-sms response', () => {
  it('accepts the array Mandrill returns for a sent text', () => {
    expect(parseSmsResponse([{ status: 'sent', to: '+15555550100' }]).ok).toBe(true)
    expect(parseSmsResponse([{ status: 'queued' }]).ok).toBe(true)
  })
  it('treats a rejected entry in the array as a failure', () => {
    const r = parseSmsResponse([{ status: 'rejected', reject_reason: 'unconsented' }])
    expect(r.ok).toBe(false)
    expect(r.error).toContain('unconsented')
  })
  it('treats an error object and an empty array as failures', () => {
    expect(parseSmsResponse({ status: 'error', message: 'Invalid API key' }).ok).toBe(false)
    expect(parseSmsResponse([]).ok).toBe(false)
  })
})
