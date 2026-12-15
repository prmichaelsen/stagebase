/**
 * Tests for past-date support (pick and view past open mics).
 *
 * Key behaviours:
 *  - getEventsForDate is exported from db (required by the server fn)
 *  - getEventsByDateFn is exported from serverFns (used by the home page)
 *  - MonthPicker no longer disables past day buttons
 */

import { describe, it, expect } from 'vitest'

describe('past-date exports', () => {
  it('getEventsForDate is exported from db', async () => {
    const mod = await import('./db')
    expect(typeof (mod as Record<string, unknown>).getEventsForDate).toBe('function')
  })

  it('getEventsByDateFn is exported from serverFns', async () => {
    const mod = await import('./serverFns')
    expect(typeof (mod as Record<string, unknown>).getEventsByDateFn).not.toBe('undefined')
  })
})

describe('MonthPicker: past days selectable', () => {
  it('MonthPicker export is a function', async () => {
    const mod = await import('../components/MonthPicker')
    expect(typeof mod.MonthPicker).toBe('function')
  })

  it('MonthPicker source does not contain disabled={isPast}', async () => {
    // Guard: if someone re-introduces the disabled={isPast} guard, this test fails.
    const src = await import('../components/MonthPicker?raw')
    expect((src as { default: string }).default).not.toContain('disabled={isPast}')
  })
})
