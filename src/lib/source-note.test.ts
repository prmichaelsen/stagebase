import { describe, it, expect } from 'vitest'
import { validateSourceNote, SOURCE_NOTE_MAX_CHARS } from './source-note'

describe('validateSourceNote', () => {
  it('accepts null (not set)', () => {
    expect(validateSourceNote(null)).toBeNull()
  })

  it('accepts undefined (not set)', () => {
    expect(validateSourceNote(undefined)).toBeNull()
  })

  it('accepts empty string (not set)', () => {
    expect(validateSourceNote('')).toBeNull()
  })

  it('accepts a valid note', () => {
    expect(validateSourceNote('The venue posted this on its Instagram on Dec 9.')).toBeNull()
  })

  it('accepts a note at exactly 200 characters', () => {
    const note = 'A'.repeat(200)
    expect(validateSourceNote(note)).toBeNull()
  })

  it('rejects a note over 200 characters', () => {
    const note = 'A'.repeat(SOURCE_NOTE_MAX_CHARS + 1)
    const err = validateSourceNote(note)
    expect(err).not.toBeNull()
    expect(err).toMatch(/exceeds 200 characters/)
  })

  it('rejects a note naming badslava.com', () => {
    const err = validateSourceNote('Found on badslava.com listing page.')
    expect(err).not.toBeNull()
    expect(err).toMatch(/badslava\.com/)
  })

  it('rejects a note naming openmicfinder.com', () => {
    const err = validateSourceNote('Listed on openmicfinder.com.')
    expect(err).not.toBeNull()
    expect(err).toMatch(/openmicfinder\.com/)
  })

  it('rejects a note naming openmikes.org', () => {
    const err = validateSourceNote('From openmikes.org database.')
    expect(err).not.toBeNull()
    expect(err).toMatch(/openmikes\.org/)
  })

  it('is case-insensitive on aggregator domain check', () => {
    const err = validateSourceNote('From BadSlava.COM listing.')
    expect(err).not.toBeNull()
    expect(err).toMatch(/badslava\.com/)
  })
})
