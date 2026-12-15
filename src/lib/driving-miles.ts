/**
 * driving-miles — display format for Mapbox driving distance on event cards.
 *
 * Cards show distance only from a Mapbox driving result. There is no
 * straight-line fallback: when Mapbox has no answer, the card shows no
 * distance row at all.
 */

/**
 * Format Mapbox driving miles for display.
 * Under 1 mi: one decimal ("0.6 mi"). 1 mi and over: whole miles ("12 mi").
 */
export function formatDrivingMiles(miles: number): string {
  if (miles < 1) return `${(Math.round(miles * 10) / 10).toFixed(1)} mi`
  return `${Math.round(miles)} mi`
}
