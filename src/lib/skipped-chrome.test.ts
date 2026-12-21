import { describe, it, expect } from 'vitest'
import { backLabel, mergeSkipped, skippedVariant } from './skipped-chrome'
import type { Event } from '../utils/types'

const ev = (id: string, start_time: string | null): Event => ({ id, start_time } as Event)

describe('skippedVariant', () => {
  it('maps treatments to looks and hides skipped dates for control, null and unknown', () => {
    expect(skippedVariant('T1')).toBe('strip')
    expect(skippedVariant('T2')).toBe('strip-back')
    expect(skippedVariant('T3')).toBe('row')
    expect(skippedVariant('control')).toBeNull()
    expect(skippedVariant(null)).toBeNull()
    expect(skippedVariant(undefined)).toBeNull()
    expect(skippedVariant('T9')).toBeNull()
  })
})

describe('backLabel', () => {
  it('writes the return date as "Back Jan 6"', () => {
    expect(backLabel('2027-01-06')).toBe('Back Jan 6')
    expect(backLabel('2026-12-30')).toBe('Back Dec 30')
  })
  it('is null when there is no next date', () => {
    expect(backLabel(null)).toBeNull()
    expect(backLabel(undefined)).toBeNull()
  })
})

describe('mergeSkipped', () => {
  it('puts skipped events in start-time order among the live ones', () => {
    const merged = mergeSkipped([ev('a', '18:00'), ev('c', '20:00')], [ev('b', '19:00')])
    expect(merged.map(e => e.id)).toEqual(['a', 'b', 'c'])
  })
  it('does not change the live list it was given', () => {
    const live = [ev('a', '18:00')]
    mergeSkipped(live, [ev('b', '17:00')])
    expect(live).toHaveLength(1)
  })
})
