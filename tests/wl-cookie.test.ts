import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { parseWlCookie } from '../src/lib/wl-cookie'

const enc = (o: unknown) => encodeURIComponent(JSON.stringify(o))

describe('parseWlCookie', () => {
  it('reads the override from a Cookie header among other cookies', () => {
    const h = `sb_vid=abc123; sb_wl=${enc({ 'stagebase-distance': 'T1' })}; theme=dark`
    expect(parseWlCookie(h)).toEqual({ 'stagebase-distance': 'T1' })
  })

  it('returns {} for missing, empty or malformed cookies', () => {
    expect(parseWlCookie(null)).toEqual({})
    expect(parseWlCookie('')).toEqual({})
    expect(parseWlCookie('sb_vid=abc')).toEqual({})
    expect(parseWlCookie('sb_wl=%7Bnot-json')).toEqual({})
    expect(parseWlCookie(`sb_wl=${enc(['T1'])}`)).toEqual({})
  })

  it('drops non-string treatments', () => {
    expect(parseWlCookie(`sb_wl=${enc({ a: 'T1', b: 1, c: null })}`)).toEqual({ a: 'T1' })
  })

  it('does not match a cookie whose name merely ends in sb_wl', () => {
    expect(parseWlCookie(`xsb_wl=${enc({ a: 'T1' })}`)).toEqual({})
  })
})

describe('drive-times gate honors the override', () => {
  const src = readFileSync(new URL('../src/api-handler.ts', import.meta.url), 'utf8')
  it('checks sb_wl before evaluating the stagebase-distance ramp', () => {
    const gate = src.slice(src.indexOf('async function handleDriveTimes'))
    const overrideIdx = gate.indexOf("parseWlCookie(cookie)['stagebase-distance']")
    const evalIdx = gate.indexOf("evaluateFeature(env.DB, 'stagebase-distance'")
    expect(overrideIdx).toBeGreaterThan(-1)
    expect(evalIdx).toBeGreaterThan(overrideIdx)
  })
})
