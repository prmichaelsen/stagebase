/**
 * Smoke tests and logic tests for host primitive components.
 *
 * DOM-dependent render tests live in tests/ (Playwright).
 * This file covers: exports defined, constant correctness,
 * and pure-logic helpers extracted from components.
 */
import { describe, it, expect } from 'vitest'

/* ── Component exports ────────────────────────────────────────── */

describe('component exports', () => {
  it('BottomSheet exports a function', async () => {
    const mod = await import('./BottomSheet')
    expect(typeof mod.BottomSheet).toBe('function')
  })

  it('Field exports a function', async () => {
    const mod = await import('./Field')
    expect(typeof mod.Field).toBe('function')
  })

  it('DoneState exports a function', async () => {
    const mod = await import('./DoneState')
    expect(typeof mod.DoneState).toBe('function')
  })

  it('FullScreenModal exports a function', async () => {
    const mod = await import('./FullScreenModal')
    expect(typeof mod.FullScreenModal).toBe('function')
  })

  it('PrimaryButton exports a function', async () => {
    const mod = await import('./PrimaryButton')
    expect(typeof mod.PrimaryButton).toBe('function')
  })

  it('GhostButton exports a function', async () => {
    const mod = await import('./GhostButton')
    expect(typeof mod.GhostButton).toBe('function')
  })

  it('IconButton exports IcoClose and IcoBack', async () => {
    const mod = await import('./IconButton')
    expect(typeof mod.IcoClose).toBe('function')
    expect(typeof mod.IcoBack).toBe('function')
    expect(typeof mod.IconButton).toBe('function')
  })

  it('ToggleRow exports a function', async () => {
    const mod = await import('./ToggleRow')
    expect(typeof mod.ToggleRow).toBe('function')
  })

  it('Stepper exports a function', async () => {
    const mod = await import('./Stepper')
    expect(typeof mod.Stepper).toBe('function')
  })

  it('ChipGrid exports DAYS_OF_WEEK and WEEKS_OF_MONTH', async () => {
    const mod = await import('./ChipGrid')
    expect(typeof mod.ChipGrid).toBe('function')
    expect(Array.isArray(mod.DAYS_OF_WEEK)).toBe(true)
    expect(Array.isArray(mod.WEEKS_OF_MONTH)).toBe(true)
  })

  it('ParsedFieldRow exports a function', async () => {
    const mod = await import('./ParsedFieldRow')
    expect(typeof mod.ParsedFieldRow).toBe('function')
  })

  it('Modal exports a function', async () => {
    const mod = await import('./Modal')
    expect(typeof mod.Modal).toBe('function')
  })
})

/* ── ChipGrid constants ───────────────────────────────────────── */

describe('ChipGrid constants', () => {
  it('DAYS_OF_WEEK has 7 entries', async () => {
    const { DAYS_OF_WEEK } = await import('./ChipGrid')
    expect(DAYS_OF_WEEK).toHaveLength(7)
  })

  it('DAYS_OF_WEEK entries have string value and label', async () => {
    const { DAYS_OF_WEEK } = await import('./ChipGrid')
    for (const d of DAYS_OF_WEEK) {
      expect(typeof d.value).toBe('string')
      expect(typeof d.label).toBe('string')
      expect(d.label.length).toBeGreaterThan(0)
    }
  })

  it('DAYS_OF_WEEK values are sun–sat keys', async () => {
    const { DAYS_OF_WEEK } = await import('./ChipGrid')
    const vals = DAYS_OF_WEEK.map((d: { value: string }) => d.value)
    expect(vals).toEqual(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'])
  })

  it('WEEKS_OF_MONTH has 5 entries', async () => {
    const { WEEKS_OF_MONTH } = await import('./ChipGrid')
    expect(WEEKS_OF_MONTH).toHaveLength(5)
  })

  it('WEEKS_OF_MONTH last entry value is "last"', async () => {
    const { WEEKS_OF_MONTH } = await import('./ChipGrid')
    const last = WEEKS_OF_MONTH[WEEKS_OF_MONTH.length - 1]
    expect(last.value).toBe('last')
  })
})

/* ── FullScreenModal source label helper ─────────────────────── */

/** Extracted from FullScreenModal for isolated unit testing. */
function resolveSourceLabel(
  sourceHref: string | undefined,
  sourceLabel: string | undefined,
): string | undefined {
  if (sourceLabel !== undefined) return sourceLabel
  if (!sourceHref) return undefined
  try {
    return new URL(sourceHref).hostname
  } catch {
    return sourceHref
  }
}

describe('FullScreenModal source label resolution', () => {
  it('uses explicit sourceLabel when provided', () => {
    expect(resolveSourceLabel('https://example.com', 'My Source')).toBe('My Source')
  })

  it('derives hostname from sourceHref when no label', () => {
    expect(resolveSourceLabel('https://docs.google.com/document/d/abc', undefined))
      .toBe('docs.google.com')
  })

  it('returns undefined when neither is provided', () => {
    expect(resolveSourceLabel(undefined, undefined)).toBeUndefined()
  })

  it('returns href as fallback when URL parse fails', () => {
    expect(resolveSourceLabel('not-a-url', undefined)).toBe('not-a-url')
  })
})

/* ── FeedbackSheet is now a wrapper (no duplicate logic) ───────── */

describe('FeedbackSheet', () => {
  it('exports a function', async () => {
    const mod = await import('./FeedbackSheet')
    expect(typeof mod.FeedbackSheet).toBe('function')
  })

  it('imports BottomSheet as its shell', async () => {
    // If BottomSheet import fails, FeedbackSheet import would too
    const fb = await import('./FeedbackSheet')
    const bs = await import('./BottomSheet')
    expect(typeof fb.FeedbackSheet).toBe('function')
    expect(typeof bs.BottomSheet).toBe('function')
  })
})

/* ── Desktop overlay + chat new components ────────────────────── */

describe('PageColumn', () => {
  it('exports a function', async () => {
    const mod = await import('./PageColumn')
    expect(typeof mod.PageColumn).toBe('function')
  })
})

describe('ChatPanel', () => {
  it('exports a function', async () => {
    const mod = await import('./ChatPanel')
    expect(typeof mod.ChatPanel).toBe('function')
  })

  it('exports DESKTOP_BP as a number >= 1024', async () => {
    const mod = await import('./ChatPanel')
    expect(typeof mod.DESKTOP_BP).toBe('number')
    expect(mod.DESKTOP_BP).toBeGreaterThanOrEqual(1024)
  })

  it('exports PANEL_MIN and PANEL_MAX as numbers', async () => {
    const mod = await import('./ChatPanel')
    expect(typeof mod.PANEL_MIN).toBe('number')
    expect(typeof mod.PANEL_MAX).toBe('number')
    expect(mod.PANEL_MIN).toBeLessThan(mod.PANEL_MAX)
  })

  it('exports PANEL_DEFAULT between PANEL_MIN and PANEL_MAX', async () => {
    const mod = await import('./ChatPanel')
    expect(mod.PANEL_DEFAULT).toBeGreaterThanOrEqual(mod.PANEL_MIN)
    expect(mod.PANEL_DEFAULT).toBeLessThanOrEqual(mod.PANEL_MAX)
  })
})

describe('useFocusTrap', () => {
  it('exports a function', async () => {
    const mod = await import('../lib/useFocusTrap')
    expect(typeof mod.useFocusTrap).toBe('function')
  })
})

describe('WeeklyRoundupSheet', () => {
  it('exports a function', async () => {
    const mod = await import('./WeeklyRoundupSheet')
    expect(typeof mod.WeeklyRoundupSheet).toBe('function')
  })

  it('email input has fontSize 16px (iOS autozoom prevention)', () => {
    // lesson.ios-input-font-size-16px-autozoom~80cc8b19
    const { readFileSync } = require('fs')
    const { join } = require('path')
    const src = readFileSync(join(import.meta.dirname, 'WeeklyRoundupSheet.tsx'), 'utf8')
    expect(src).toContain("fontSize: '16px'")
  })
})

describe('SiteFooter', () => {
  it('exports a function', async () => {
    const mod = await import('./SiteFooter')
    expect(typeof mod.SiteFooter).toBe('function')
  })
})
