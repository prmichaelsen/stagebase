import { describe, it, expect } from 'vitest'
import { haversineMiles, formatMiles } from '../src/lib/haversine'

describe('haversineMiles', () => {
  it('returns 0 for the same point', () => {
    expect(haversineMiles(33.4255, -111.94, 33.4255, -111.94)).toBe(0)
  })

  it('Tempe to Scottsdale is roughly 11 miles', () => {
    // Tempe City Hall ~33.4255, -111.94
    // Old Town Scottsdale ~33.4942, -111.9261
    const dist = haversineMiles(33.4255, -111.94, 33.4942, -111.9261)
    expect(dist).toBeGreaterThan(4)
    expect(dist).toBeLessThan(10)
  })

  it('Phoenix to Tucson is roughly 100-115 miles', () => {
    // Phoenix 33.4484, -112.0740
    // Tucson  32.2226, -110.9747
    const dist = haversineMiles(33.4484, -112.074, 32.2226, -110.9747)
    expect(dist).toBeGreaterThan(100)
    expect(dist).toBeLessThan(120)
  })

  it('is symmetric', () => {
    const a = haversineMiles(33.4255, -111.94, 33.4942, -111.9261)
    const b = haversineMiles(33.4942, -111.9261, 33.4255, -111.94)
    expect(Math.abs(a - b)).toBeLessThan(0.001)
  })
})

describe('formatMiles', () => {
  it('shows one decimal for small distances', () => {
    expect(formatMiles(0.4)).toBe('0.4 mi')
    expect(formatMiles(2.3)).toBe('2.3 mi')
    expect(formatMiles(9.9)).toBe('9.9 mi')
  })

  it('rounds to nearest integer for >= 10 miles', () => {
    expect(formatMiles(10.4)).toBe('10 mi')
    expect(formatMiles(12.7)).toBe('13 mi')
    expect(formatMiles(100.1)).toBe('100 mi')
  })
})
