/**
 * Tests for src/lib/verdict.ts — statusFromVerdict
 *
 * Verifies that the same rule applies in both the cron generator step and
 * the cron stale step: a 'likely' verdict survives a nightly run; a
 * 'confirmed' series gets new dates as 'confirmed'; a stale verdict demotes
 * one step; a skipped/exceptional case is handled upstream.
 */

import { describe, it, expect } from 'vitest'
import { statusFromVerdict, DEFAULT_WINDOW_SEC } from './verdict'

const NOW = 1_734_000_000  // arbitrary fixed "now" for tests
const FRESH = NOW - 1 * 24 * 60 * 60       // 1 day ago (within 30d window)
const STALE = NOW - 31 * 24 * 60 * 60      // 31 days ago (outside 30d window)
const JUST_AT = NOW - 30 * 24 * 60 * 60    // exactly at boundary (stale)
const JUST_BEFORE = NOW - 30 * 24 * 60 * 60 + 1 // 1 second inside window (fresh)

// ── no verdict ──────────────────────────────────────────────────────────────

describe('statusFromVerdict — no verdict', () => {
  it('null verdict → unverified', () => {
    expect(statusFromVerdict(null, null, NOW)).toBe('unverified')
  })

  it('null verdict with verdictAt → unverified', () => {
    expect(statusFromVerdict(null, FRESH, NOW)).toBe('unverified')
  })

  it('unverified verdict → unverified', () => {
    expect(statusFromVerdict('unverified', FRESH, NOW)).toBe('unverified')
  })

  it('unverified verdict stale → unverified', () => {
    expect(statusFromVerdict('unverified', STALE, NOW)).toBe('unverified')
  })

  it('verdict present but verdictAt null → unverified', () => {
    expect(statusFromVerdict('likely', null, NOW)).toBe('unverified')
  })
})

// ── fresh verdict ────────────────────────────────────────────────────────────

describe('statusFromVerdict — fresh verdict (within window)', () => {
  it('fresh likely → likely', () => {
    expect(statusFromVerdict('likely', FRESH, NOW)).toBe('likely')
  })

  it('fresh confirmed → confirmed', () => {
    expect(statusFromVerdict('confirmed', FRESH, NOW)).toBe('confirmed')
  })

  it('fresh: just inside window boundary → fresh', () => {
    expect(statusFromVerdict('likely', JUST_BEFORE, NOW)).toBe('likely')
  })

  it('fresh confirmed just inside window → confirmed', () => {
    expect(statusFromVerdict('confirmed', JUST_BEFORE, NOW)).toBe('confirmed')
  })
})

// ── stale verdict (demote one step) ─────────────────────────────────────────

describe('statusFromVerdict — stale verdict (demote one step)', () => {
  it('stale likely → unverified', () => {
    expect(statusFromVerdict('likely', STALE, NOW)).toBe('unverified')
  })

  it('stale confirmed → likely (not straight to unverified)', () => {
    expect(statusFromVerdict('confirmed', STALE, NOW)).toBe('likely')
  })

  it('stale: exactly at window boundary → stale (verdictAt === now - window)', () => {
    // verdictAt > now - window is "fresh"; at exactly boundary it is NOT > so stale
    expect(statusFromVerdict('likely', JUST_AT, NOW)).toBe('unverified')
    expect(statusFromVerdict('confirmed', JUST_AT, NOW)).toBe('likely')
  })
})

// ── custom window ────────────────────────────────────────────────────────────

describe('statusFromVerdict — custom window', () => {
  it('custom window: 7 days; 6-day-old verdict is fresh', () => {
    const sixDaysAgo = NOW - 6 * 24 * 60 * 60
    expect(statusFromVerdict('likely', sixDaysAgo, NOW, 7 * 24 * 60 * 60)).toBe('likely')
  })

  it('custom window: 7 days; 8-day-old verdict is stale', () => {
    const eightDaysAgo = NOW - 8 * 24 * 60 * 60
    expect(statusFromVerdict('likely', eightDaysAgo, NOW, 7 * 24 * 60 * 60)).toBe('unverified')
  })
})

// ── unrecognised verdict ─────────────────────────────────────────────────────

describe('statusFromVerdict — unrecognised verdict', () => {
  it('cancelled verdict → unverified (not a scoring state)', () => {
    expect(statusFromVerdict('cancelled', FRESH, NOW)).toBe('unverified')
  })

  it('arbitrary string → unverified', () => {
    expect(statusFromVerdict('pending', FRESH, NOW)).toBe('unverified')
  })
})

// ── DEFAULT_WINDOW_SEC ───────────────────────────────────────────────────────

describe('DEFAULT_WINDOW_SEC', () => {
  it('is 30 days in seconds', () => {
    expect(DEFAULT_WINDOW_SEC).toBe(30 * 24 * 60 * 60)
  })
})
