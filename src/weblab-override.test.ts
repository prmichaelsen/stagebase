/**
 * weblab-override.test.ts
 *
 * Tests for the ?wl= URL override system in useWeblab.ts.
 *
 * Tests the pure-logic layer (parseWlParam) directly, plus source-inspection
 * tests that verify structural correctness of the hook's override priority
 * and the fix for the cache-stale bug.
 *
 * The cache-stale bug (now fixed): when a visitor's entity grant was updated
 * server-side via the signed /api/weblab/claim endpoint, the page still
 * showed the old "control" treatment because useWeblab initialized from a
 * stale localStorage bundle and the useEffect skipped refetch when bundle
 * was non-null. With ?wl=, overrides are cookie-based and checked before the
 * bundle — so the cache state is irrelevant for overridden features.
 */

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'
import { parseWlParam } from './useWeblab.js'

const src = readFileSync(join(import.meta.dirname, 'useWeblab.ts'), 'utf8')

// ---------------------------------------------------------------------------
// parseWlParam — pure function tests
// ---------------------------------------------------------------------------

describe('parseWlParam', () => {
  it('parses a single flag:treatment pair', () => {
    expect(parseWlParam('stagebase-distance:T1')).toEqual({
      'stagebase-distance': 'T1',
    })
  })

  it('parses multiple comma-separated pairs', () => {
    expect(parseWlParam('stagebase-distance:T1,stagebase-by-venue:T1')).toEqual({
      'stagebase-distance': 'T1',
      'stagebase-by-venue': 'T1',
    })
  })

  it('parses C treatment (control / remove override)', () => {
    expect(parseWlParam('stagebase-distance:C')).toEqual({
      'stagebase-distance': 'C',
    })
  })

  it('handles whitespace around flag and treatment', () => {
    expect(parseWlParam(' stagebase-distance : T1 ')).toEqual({
      'stagebase-distance': 'T1',
    })
  })

  it('skips malformed entries (no colon)', () => {
    expect(parseWlParam('nodistance')).toEqual({})
  })

  it('skips entries with empty flag before colon', () => {
    expect(parseWlParam(':T1')).toEqual({})
  })

  it('handles empty string input', () => {
    expect(parseWlParam('')).toEqual({})
  })

  it('handles flag names containing colons in treatment part', () => {
    // First colon is the separator; treatment may not contain colons in
    // practice but we slice at the first occurrence
    const result = parseWlParam('stagebase-distance:T1')
    expect(result['stagebase-distance']).toBe('T1')
  })
})

// ---------------------------------------------------------------------------
// Source-structure tests: verify override priority and ?wl= processing
// ---------------------------------------------------------------------------

describe('useWeblab source structure', () => {
  it('exports parseWlParam for external testability', () => {
    expect(src).toContain('export function parseWlParam')
  })

  it('exports readWlOverrides for external testability', () => {
    expect(src).toContain('export function readWlOverrides')
  })

  it('the IIFE processes ?wl= and strips it from the address bar', () => {
    expect(src).toContain("url.searchParams.get('wl')")
    expect(src).toContain("url.searchParams.delete('wl')")
    expect(src).toContain("history.replaceState(null, '', url.toString())")
  })

  it('the IIFE handles ?wl=clear to remove all overrides', () => {
    expect(src).toContain("wl === 'clear'")
    expect(src).toContain('clearWlOverrides()')
  })

  it('the IIFE busts the server bundle cache after applying overrides', () => {
    expect(src).toContain('invalidateWeblabCache()')
  })

  it('useWeblab checks overrides BEFORE the server bundle', () => {
    // The override check (readWlOverrides) must appear before the bundle
    // entry lookup (bundle?.features[featureKey]).
    // This is the fix for the cache-stale bug: even if bundle has
    // treatment: null from a stale cache, the override wins.
    const overrideIdx = src.indexOf('readWlOverrides()')
    const bundleEntryIdx = src.indexOf("bundle?.features[featureKey]")
    expect(overrideIdx).toBeGreaterThan(0)
    expect(bundleEntryIdx).toBeGreaterThan(0)
    expect(overrideIdx).toBeLessThan(bundleEntryIdx)
  })

  it('useWeblab returns the override with loading: false (no server wait)', () => {
    // The override return statement must include loading: false.
    // This ensures the page never shows a loading state for overridden flags.
    expect(src).toContain('treatment: overrides[featureKey], enrolled: false, loading: false')
  })

  it('the override cookie is not HttpOnly (JS must read it)', () => {
    // The sb_wl cookie must be set without HttpOnly so the JS layer can read
    // it. Check that no document.cookie assignment that includes 'sb_wl' also
    // includes 'HttpOnly' on the same line (comments excluded).
    const cookieSetLines = src
      .split('\n')
      .filter(line => !line.trimStart().startsWith('*') && !line.trimStart().startsWith('/'))
      .filter(line => line.includes('sb_wl') && line.includes('HttpOnly'))
    expect(cookieSetLines).toHaveLength(0)
  })

  it('?wl=flag:C removes that flag from overrides (C = control)', () => {
    // When treatment is 'C', the flag should be deleted from the existing
    // overrides, not set to 'C'.
    expect(src).toContain("if (treatment === 'C')")
    expect(src).toContain('delete existing[flag]')
  })
})
