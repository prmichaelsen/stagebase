import { describe, it, expect } from 'vitest'
import { formatDrivingMiles } from '../src/lib/driving-miles'

describe('formatDrivingMiles', () => {
  it('shows one decimal under 1 mile', () => {
    expect(formatDrivingMiles(0.44)).toBe('0.4 mi')
    expect(formatDrivingMiles(0.96)).toBe('1.0 mi')
  })

  it('rounds to whole miles from 1 mile up', () => {
    expect(formatDrivingMiles(1)).toBe('1 mi')
    expect(formatDrivingMiles(9.4)).toBe('9 mi')
    expect(formatDrivingMiles(12.7)).toBe('13 mi')
  })

  it('never adds a straight-line "~" prefix', () => {
    expect(formatDrivingMiles(5)).not.toContain('~')
  })
})
