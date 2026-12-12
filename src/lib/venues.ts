/**
 * Returns true when `city` already appears as a whole word (case-insensitive)
 * inside `address`, so callers can skip appending the city a second time.
 *
 * "Phoenix" in "3020 N 16th St, Phoenix AZ 85016"  → true
 * "Phoenix" in "123 Main St"                        → false
 * "Mesa"    in ""                                   → false
 * "Glendale" in "1 W Glendale Ave"                 → true  (accepted trade-off)
 *
 * Uses a word-boundary regex so "Mesa" won't match "East Mesa Blvd"
 * as a false negative, but will match "1 W Mesa Ave" as a false positive
 * (the city-name-as-street-name case; the directive accepts this trade-off).
 */
export function cityInAddress(
  address: string | null | undefined,
  city: string | null | undefined,
): boolean {
  if (!address || !city) return false
  const escaped = city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`\\b${escaped}\\b`, 'i').test(address)
}

/**
 * Returns the full location string for display: address, with city appended
 * only when the city is not already present in the address.
 *
 * fmtAddressCity('3020 N 16th St, Phoenix AZ 85016', 'Phoenix')
 *   → '3020 N 16th St, Phoenix AZ 85016'
 *
 * fmtAddressCity('123 Main St', 'Tempe')
 *   → '123 Main St, Tempe'
 *
 * fmtAddressCity('', 'Mesa')
 *   → 'Mesa'
 *
 * fmtAddressCity(null, 'Mesa')
 *   → 'Mesa'
 */
export function fmtAddressCity(
  address: string | null | undefined,
  city: string | null | undefined,
): string {
  if (!address) return city ?? ''
  if (!city || cityInAddress(address, city)) return address
  return `${address}, ${city}`
}
