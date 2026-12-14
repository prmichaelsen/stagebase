/**
 * host-components.test.ts
 *
 * Smoke-tests for the shared host UI primitive components.
 *
 * Full render tests require jsdom (not in this setup). These tests cover:
 *   1. Component export shapes — each component is a function.
 *   2. CSS coverage — host-components.css defines expected class names.
 *   3. Source-label derivation — FullScreenModal extracts hostnames.
 *
 * The iOS input font-size regression test lives in
 * src/lib/sources.test.ts (checks the CSS rule at the global level).
 */

import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { describe, it, expect } from 'vitest'

// ── iOS input font-size regression (must stay >= 16px) ───────────────
// lesson.ios-input-font-size-16px-autozoom~80cc8b19

const globalStyles = readFileSync(
  join(dirname(import.meta.dirname), 'styles.css'),
  'utf8'
)

describe('iOS input autozoom regression', () => {
  it('styles.css enforces font-size: 16px on input, select, textarea', () => {
    // Matches: "input, select, textarea { ... font-size: 16px ... }"
    // The rule can be on a single line or split; look for the declaration.
    expect(globalStyles).toMatch(/input.*font-size:\s*16px/s)
  })
})

// ── Component export shapes ──────────────────────────────────────────

import { BottomSheet }      from './BottomSheet'
import { FeedbackSheet }    from './FeedbackSheet'
import { FullScreenModal }  from './FullScreenModal'
import { Field }            from './Field'
import { DoneState }        from './DoneState'
import { Modal }            from './Modal'
import { ParsedFieldRow }   from './ParsedFieldRow'
import { ToggleRow }        from './ToggleRow'
import { Stepper }          from './Stepper'
import { ChipGrid }         from './ChipGrid'
import { PrimaryButton }    from './PrimaryButton'
import { GhostButton }      from './GhostButton'
import { IconButton }       from './IconButton'

describe('host component exports', () => {
  it('BottomSheet is a function', () => {
    expect(typeof BottomSheet).toBe('function')
  })
  it('FeedbackSheet is a function', () => {
    expect(typeof FeedbackSheet).toBe('function')
  })
  it('FullScreenModal is a function', () => {
    expect(typeof FullScreenModal).toBe('function')
  })
  it('Field is a function', () => {
    expect(typeof Field).toBe('function')
  })
  it('DoneState is a function', () => {
    expect(typeof DoneState).toBe('function')
  })
  it('Modal is a function', () => {
    expect(typeof Modal).toBe('function')
  })
  it('ParsedFieldRow is a function', () => {
    expect(typeof ParsedFieldRow).toBe('function')
  })
  it('ToggleRow is a function', () => {
    expect(typeof ToggleRow).toBe('function')
  })
  it('Stepper is a function', () => {
    expect(typeof Stepper).toBe('function')
  })
  it('ChipGrid is a function', () => {
    expect(typeof ChipGrid).toBe('function')
  })
  it('PrimaryButton is a function', () => {
    expect(typeof PrimaryButton).toBe('function')
  })
  it('GhostButton is a function', () => {
    expect(typeof GhostButton).toBe('function')
  })
  it('IconButton is a function', () => {
    expect(typeof IconButton).toBe('function')
  })
})

// ── CSS coverage — required class names are defined ──────────────────

const css = readFileSync(
  join(import.meta.dirname, 'host-components.css'),
  'utf8'
)

describe('host-components.css coverage', () => {
  const expectedClasses = [
    // BottomSheet (uses fb-* from styles.css — not checked here)
    // FullScreenModal
    '.fsm', '.fsm-head', '.fsm-title', '.fsm-src', '.fsm-body',
    // Field wrapper
    '.field',
    // DoneState
    '.done-state', '.done-state__ok', '.done-state__title',
    '.done-state__msg', '.done-state__actions',
    // Modal
    '.modal-scrim', '.modal-box', '.modal-box__head', '.modal-box__title',
    // PrimaryButton
    '.pri-btn',
    // GhostButton
    '.ghost-btn',
    // ToggleRow
    '.tog-row',
    // Stepper
    '.stepper', '.stepper__btn', '.stepper__val',
    // ChipGrid
    '.chip-grid', '.chip-grid__item',
    // ParsedFieldRow
    '.parsed-row', '.parsed-row__label', '.parsed-row__value',
  ]

  for (const cls of expectedClasses) {
    it(`defines ${cls}`, () => {
      expect(css).toContain(cls)
    })
  }
})

// ── Font token hygiene — no raw font strings in host-components.css ──

describe('host-components.css font tokens', () => {
  it('has no raw "Archivo Black" strings', () => {
    expect(css).not.toContain('"Archivo Black"')
  })
  it('has no raw "Archivo, system-ui" strings', () => {
    expect(css).not.toContain('Archivo, system-ui')
  })
  it('uses var(--font-display) for display font', () => {
    expect(css).toContain('var(--font-display)')
  })
  it('uses var(--font-body) for body font', () => {
    expect(css).toContain('var(--font-body)')
  })
})

// ── Host schedule editor CSS coverage ───────────────────────────────

describe('host schedule editor CSS coverage', () => {
  const scheduleClasses = [
    '.hc-top',
    '.hc-title',
    '.hc-lab',
    '.hc-opts',
    '.hc-opt',
    '.hc-stepper-row',
    '.hc-row2',
    '.hc-sum',
    '.hc-way',
    '.hc-fine',
    '.hc-tog',
    '.hc-tog--off',
    '.hc-dates',
    '.hc-dates-row',
    '.hc-dates-off',
    '.hc-skip-desc',
    '.hc-skip-note',
    '.hc-saved',
    '.hc-err',
    '.hc-dategrid',
    '.hc-oneoff-row',
    '.hc-adddate',
    '.hc-show-more',
  ]
  for (const cls of scheduleClasses) {
    it(`defines ${cls}`, () => {
      expect(css).toContain(cls)
    })
  }
})

// ── ConfirmActionCard CSS coverage ──────────────────────────────────

describe('ConfirmActionCard CSS coverage', () => {
  const cacClasses = [
    '.cac',
    '.cac-title',
    '.cac-label',
    '.cac-input',
    '.cac-btns',
    '.cac-btn-confirm',
    '.cac-btn-cancel',
    '.cac-done',
    '.cac-done-text',
    '.cac-undo',
    '.cac-cancelled',
    '.cac-error',
  ]
  for (const cls of cacClasses) {
    it(`defines ${cls}`, () => {
      expect(css).toContain(cls)
    })
  }
})

// ── ConfirmActionCard export ─────────────────────────────────────────

import { ConfirmActionCard } from './ConfirmActionCard'

describe('ConfirmActionCard export', () => {
  it('ConfirmActionCard is a function', () => {
    expect(typeof ConfirmActionCard).toBe('function')
  })
})

// ── New component exports ────────────────────────────────────────────

import { ScheduleEditor } from './ScheduleEditor'
import { SkipDateSheet }  from './SkipDateSheet'

describe('schedule editor component exports', () => {
  it('ScheduleEditor is a function', () => {
    expect(typeof ScheduleEditor).toBe('function')
  })
  it('SkipDateSheet is a function', () => {
    expect(typeof SkipDateSheet).toBe('function')
  })
})

// ── Host-schedule auth stub guard ────────────────────────────────────
// These files must never use hostId:'stub' — that breaks real auth.
// If this test fails, the stub has crept back into a host management route.

const HOST_ROUTE_FILES = [
  join(dirname(import.meta.dirname), 'routes/-/host/$seriesId/schedule.tsx'),
  join(dirname(import.meta.dirname), 'routes/-/host/$seriesId/skip-dates.tsx'),
]

describe('host-schedule auth stub guard', () => {
  for (const file of HOST_ROUTE_FILES) {
    const short = file.split('/').slice(-2).join('/')
    it(`${short} does not contain hostId: 'stub'`, () => {
      const src = readFileSync(file, 'utf8')
      expect(src).not.toContain("hostId: 'stub'")
    })
    it(`${short} does not use skipDateFn or unskipDateFn directly`, () => {
      const src = readFileSync(file, 'utf8')
      expect(src).not.toContain('skipDateFn')
      expect(src).not.toContain('unskipDateFn')
    })
    it(`${short} does not use saveScheduleFn directly`, () => {
      const src = readFileSync(file, 'utf8')
      expect(src).not.toContain('saveScheduleFn')
    })
    it(`${short} does not use endSeriesFn directly`, () => {
      const src = readFileSync(file, 'utf8')
      expect(src).not.toContain('endSeriesFn')
    })
  }
})
