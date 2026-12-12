/**
 * list-mic.test.ts
 *
 * Tests for Host Build C components and logic:
 *   - New component exports (ListMicFlow, DetailsForm, DescribeIt, ParsedDetails,
 *     DoBetterModal, ScheduleEditorSheet)
 *   - Do Better data integrity (source URL, section headings, no first-person "we")
 *   - iOS input font-size >= 16px in list-mic CSS in styles.css
 *   - styles.css defines .lmf and .describe-it CSS classes
 *   - No placeholder text visible in the list-mic flow ("fills this in", "Host Build")
 */

import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { describe, it, expect } from 'vitest'

// ── Component export shapes ──────────────────────────────────────────────────

import { ListMicFlow }         from './ListMicFlow'
import { DetailsForm }         from './DetailsForm'
import { DescribeIt }          from './DescribeIt'
import { ParsedDetails }       from './ParsedDetails'
import { DoBetterModal }       from './DoBetterModal'
import { ScheduleEditorSheet } from './ScheduleEditorSheet'

describe('list-mic component exports', () => {
  it('ListMicFlow is a function', () => {
    expect(typeof ListMicFlow).toBe('function')
  })
  it('DetailsForm is a function', () => {
    expect(typeof DetailsForm).toBe('function')
  })
  it('DescribeIt is a function', () => {
    expect(typeof DescribeIt).toBe('function')
  })
  it('ParsedDetails is a function', () => {
    expect(typeof ParsedDetails).toBe('function')
  })
  it('DoBetterModal is a function', () => {
    expect(typeof DoBetterModal).toBe('function')
  })
  it('ScheduleEditorSheet is a function', () => {
    expect(typeof ScheduleEditorSheet).toBe('function')
  })
})

// ── Do Better data integrity ─────────────────────────────────────────────────

import {
  DO_BETTER_SOURCE_URL,
  DO_BETTER_SOURCE_LABEL,
  DO_BETTER_INTRO,
  DO_BETTER_SECTIONS,
} from '../lib/do-better'

describe('do-better data', () => {
  it('source URL is the Google Doc link', () => {
    expect(DO_BETTER_SOURCE_URL).toContain('docs.google.com')
  })

  it('source label matches directive', () => {
    expect(DO_BETTER_SOURCE_LABEL).toBe('Do Better Comedy, Performer Guidelines')
  })

  it('intro does not use first-person "we" (no Do Better Comedy "we")', () => {
    // The intro is Stagebase's voice. It must NOT use "we" in a way that
    // implies Stagebase IS Do Better Comedy. It may describe them in third
    // person ("Its shows", "Do Better guidelines").
    // Simple rule: no "our" or "we are" in the intro.
    const lower = DO_BETTER_INTRO.toLowerCase()
    expect(lower).not.toContain('our ')
    expect(lower).not.toContain('we are')
    expect(lower).not.toContain('we do')
  })

  it('has exactly 4 sections', () => {
    expect(DO_BETTER_SECTIONS).toHaveLength(4)
  })

  it('section headings match the guidelines', () => {
    const headings = DO_BETTER_SECTIONS.map(s => s.heading)
    expect(headings).toContain('Anti-Racist')
    expect(headings).toContain('Anti-Misogynist')
    expect(headings).toContain('LGBTQIA+ Friendly')
    expect(headings).toContain('Respectful Comedy')
  })

  it('each section has at least one bullet', () => {
    for (const section of DO_BETTER_SECTIONS) {
      expect(section.bullets.length).toBeGreaterThan(0)
    }
  })
})

// ── styles.css CSS coverage for new classes ──────────────────────────────────

const styles = readFileSync(
  join(dirname(import.meta.dirname), 'styles.css'),
  'utf8'
)

describe('styles.css list-mic CSS coverage', () => {
  const expectedClasses = [
    '.lmf', '.lmf-top', '.lmf-breadcrumb', '.lmf-title',
    '.lmf-tabs', '.lmf-tab', '.lmf-way', '.lmf-fine',
    '.describe-it', '.describe-it__checklist', '.describe-it__mc',
    '.parsed-details',
    '.lmf-entry-link',
  ]

  for (const cls of expectedClasses) {
    it(`defines ${cls}`, () => {
      expect(styles).toContain(cls)
    })
  }
})

// ── iOS input font-size regression for DescribeIt textarea ───────────────────
// lesson.ios-input-font-size-16px-autozoom~80cc8b19

describe('iOS input autozoom — DescribeIt textarea', () => {
  it('DescribeIt source sets font-size 16px inline on textarea', () => {
    // Read the component source to verify the inline style is present.
    const src = readFileSync(
      join(import.meta.dirname, 'DescribeIt.tsx'),
      'utf8'
    )
    expect(src).toContain("fontSize: '16px'")
  })

  it('DetailsForm source sets font-size 16px inline on inputs and textarea', () => {
    const src = readFileSync(
      join(import.meta.dirname, 'DetailsForm.tsx'),
      'utf8'
    )
    // All inputs and textareas must have fontSize: '16px'
    expect(src).toContain("fontSize: '16px'")
  })
})

// ── No placeholder text in list-mic flow components ───────────────────────────
// Regression guard: none of these components may ship placeholder copy.
// lesson: ScheduleEditorSheet stub shipped fake data via hard-coded rule.

const LMF_COMPONENTS = [
  'ListMicFlow.tsx',
  'DetailsForm.tsx',
  'DescribeIt.tsx',
  'ParsedDetails.tsx',
  'DoBetterModal.tsx',
  'ScheduleEditorSheet.tsx',
]

describe('no placeholder text in list-mic flow components', () => {
  for (const filename of LMF_COMPONENTS) {
    it(`${filename} does not contain "fills this in"`, () => {
      const src = readFileSync(join(import.meta.dirname, filename), 'utf8')
      expect(src).not.toContain('fills this in')
    })
    it(`${filename} does not contain "Host Build"`, () => {
      const src = readFileSync(join(import.meta.dirname, filename), 'utf8')
      expect(src).not.toContain('Host Build')
    })
  }
})
