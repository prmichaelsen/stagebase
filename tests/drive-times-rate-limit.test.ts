import { describe, it, expect } from 'vitest'
import {
  rateLimitKey, rateLimitExpiration, takeRateLimitSlot, type RateLimitKV,
} from '../src/lib/drive-times-rate-limit'

function memKV() {
  const store = new Map<string, { v: string; exp: number }>()
  const kv: RateLimitKV = {
    async get(k) { return store.get(k)?.v ?? null },
    async put(k, v, o) { store.set(k, { v, exp: o.expiration }) },
  }
  return { kv, store }
}

const opts = (nowSec: number) => ({ prefix: 'dt:rl:', ip: '1.2.3.4', limit: 50, windowSec: 600, nowSec })

describe('drive-times rate limit (fixed windows)', () => {
  it('keys the counter by 10-minute window', () => {
    expect(rateLimitKey('dt:rl:', '1.2.3.4', 1200, 600)).toBe('dt:rl:1.2.3.4:2')
    expect(rateLimitKey('dt:rl:', '1.2.3.4', 1799, 600)).toBe('dt:rl:1.2.3.4:2')
    expect(rateLimitKey('dt:rl:', '1.2.3.4', 1800, 600)).toBe('dt:rl:1.2.3.4:3')
  })

  it('expiration is fixed for the whole window (never extended)', () => {
    expect(rateLimitExpiration(1200, 600)).toBe(1860)
    expect(rateLimitExpiration(1799, 600)).toBe(1860)
    expect(rateLimitExpiration(1799, 600) - 1799).toBeGreaterThanOrEqual(60)
  })

  it('allows 50 then refuses the 51st in one window', async () => {
    const { kv } = memKV()
    for (let i = 0; i < 50; i++) expect(await takeRateLimitSlot(kv, opts(1200 + i))).toBe(true)
    expect(await takeRateLimitSlot(kv, opts(1260))).toBe(false)
  })

  it('a refused request does not write', async () => {
    const { kv, store } = memKV()
    for (let i = 0; i < 50; i++) await takeRateLimitSlot(kv, opts(1200))
    await takeRateLimitSlot(kv, opts(1201))
    expect(store.get('dt:rl:1.2.3.4:2')?.v).toBe('50')
  })

  it('starts over at the window boundary even under steady use', async () => {
    const { kv } = memKV()
    for (let i = 0; i < 50; i++) await takeRateLimitSlot(kv, opts(1790))
    expect(await takeRateLimitSlot(kv, opts(1799))).toBe(false)
    expect(await takeRateLimitSlot(kv, opts(1800))).toBe(true)
  })
})
