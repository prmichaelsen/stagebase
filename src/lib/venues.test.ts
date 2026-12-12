import { describe, it, expect } from 'vitest'
import { cityInAddress, fmtAddressCity } from './venues'

describe('cityInAddress', () => {
  it('returns true when city appears in a full address', () => {
    expect(cityInAddress('3020 N 16th St, Phoenix AZ 85016', 'Phoenix')).toBe(true)
  })

  it('returns false when city is not in address', () => {
    expect(cityInAddress('123 Main St', 'Tempe')).toBe(false)
  })

  it('returns false when address is empty', () => {
    expect(cityInAddress('', 'Mesa')).toBe(false)
  })

  it('returns false when address is null', () => {
    expect(cityInAddress(null, 'Mesa')).toBe(false)
  })

  it('returns false when city is null', () => {
    expect(cityInAddress('123 Main St', null)).toBe(false)
  })

  it('is case-insensitive', () => {
    expect(cityInAddress('3020 N 16th St, PHOENIX AZ 85016', 'phoenix')).toBe(true)
  })

  it('matches city at start of address', () => {
    expect(cityInAddress('Glendale Ave, Phoenix 85001', 'Phoenix')).toBe(true)
  })

  // accepted trade-off: city name appearing as a street name
  it('returns true when city appears as a street word (Glendale Ave)', () => {
    expect(cityInAddress('1 W Glendale Ave', 'Glendale')).toBe(true)
  })

  it('returns false when city is a substring of another word', () => {
    // "Mesa" should not match inside "Mesas" or "East Mesaville"
    expect(cityInAddress('East Mesaville Blvd', 'Mesa')).toBe(false)
  })
})

describe('fmtAddressCity', () => {
  it('returns address unchanged when city already in address', () => {
    expect(fmtAddressCity('3020 N 16th St, Phoenix AZ 85016', 'Phoenix'))
      .toBe('3020 N 16th St, Phoenix AZ 85016')
  })

  it('appends city when address does not contain it', () => {
    expect(fmtAddressCity('123 Main St', 'Tempe')).toBe('123 Main St, Tempe')
  })

  it('returns city alone when address is empty string', () => {
    expect(fmtAddressCity('', 'Mesa')).toBe('Mesa')
  })

  it('returns city alone when address is null', () => {
    expect(fmtAddressCity(null, 'Mesa')).toBe('Mesa')
  })

  it('returns empty string when both are null', () => {
    expect(fmtAddressCity(null, null)).toBe('')
  })

  it('returns address when city is null', () => {
    expect(fmtAddressCity('3020 N 16th St', null)).toBe('3020 N 16th St')
  })
})
