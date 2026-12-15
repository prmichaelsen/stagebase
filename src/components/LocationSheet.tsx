/**
 * LocationSheet — bottom sheet for entering a starting location.
 *
 * Lets the user type an address/ZIP or use browser geolocation.
 * On submit the caller receives a UserLocation. The sheet never
 * saves to localStorage itself — the caller owns that.
 *
 * Rules:
 *   - Input is >= 16px (iOS autozoom prevention)
 *   - Icons are hand-rolled SVG, never emoji
 *   - Closes on Escape, scrim click, or close button (via BottomSheet)
 */

import { useRef, useState } from 'react'
import { BottomSheet } from './BottomSheet'
import { reverseGeocode } from '../lib/location'
import type { UserLocation } from '../lib/location'

interface Props {
  current: UserLocation | null
  onSet: (loc: UserLocation) => void
  onClear: () => void
  onClose: () => void
}

export function LocationSheet({ current, onSet, onClear, onClose }: Props) {
  const [q, setQ] = useState('')
  const [geoError, setGeoError] = useState<string | null>(null)
  const [geoLoading, setGeoLoading] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const text = q.trim()
    if (!text) return
    // For typed addresses, Phase 1 doesn't geocode them — we ask the user
    // for a typed address but we can't haversine without coordinates.
    // Use Nominatim forward-geocode to resolve the address to lat/lng.
    setGeoLoading(true)
    setGeoError(null)
    forwardGeocode(text)
      .then(result => {
        if (!result) {
          setGeoError('Address not found. Try a city name or ZIP code.')
          return
        }
        onSet(result)
        onClose()
      })
      .catch(() => {
        setGeoError('Could not look up address. Try again.')
      })
      .finally(() => setGeoLoading(false))
  }

  function handleUseLocation() {
    if (!navigator.geolocation) {
      setGeoError('Geolocation is not supported by your browser.')
      return
    }
    setGeoLoading(true)
    setGeoError(null)
    navigator.geolocation.getCurrentPosition(
      async pos => {
        const { latitude: lat, longitude: lng } = pos.coords
        const label = await reverseGeocode(lat, lng)
        onSet({ label, lat, lng })
        setGeoLoading(false)
        onClose()
      },
      err => {
        setGeoLoading(false)
        if (err.code === err.PERMISSION_DENIED) {
          setGeoError('Location access denied. Try entering an address.')
        } else {
          setGeoError('Could not get your location. Try entering an address.')
        }
      },
      { timeout: 10000 },
    )
  }

  return (
    <BottomSheet title="Your starting point" onClose={onClose}>
      <form className="loc-sheet-body" onSubmit={handleSubmit}>
        <label className="loc-sheet-field">
          <span className="loc-sheet-label">Address, intersection, or ZIP code</span>
          <input
            ref={inputRef}
            type="text"
            className="loc-sheet-input"
            placeholder="e.g. Tempe, AZ or 85281"
            value={q}
            onChange={e => setQ(e.target.value)}
            autoComplete="off"
            autoFocus
            disabled={geoLoading}
          />
        </label>
        {geoError && (
          <p className="loc-sheet-err" role="alert">{geoError}</p>
        )}
        <div className="loc-sheet-actions">
          <button
            type="button"
            className="loc-sheet-geo-btn"
            onClick={handleUseLocation}
            disabled={geoLoading}
          >
            {geoLoading ? (
              <span className="loc-sheet-geo-spin" aria-hidden="true" />
            ) : (
              /* Lucide "navigation" — tilted arrowhead pointing up-right */
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none"
                   stroke="currentColor" strokeWidth="2.2"
                   strokeLinecap="round" strokeLinejoin="round"
                   aria-hidden="true">
                <polygon points="3 11 22 2 13 21 11 13 3 11"/>
              </svg>
            )}
            {geoLoading ? 'Getting location…' : 'Use my current location'}
          </button>
          <button
            type="submit"
            className="loc-sheet-set-btn"
            disabled={geoLoading || !q.trim()}
          >
            Set location
          </button>
        </div>
        {current && (
          <button
            type="button"
            className="loc-sheet-clear"
            onClick={() => { onClear(); onClose() }}
          >
            Clear location
          </button>
        )}
      </form>
    </BottomSheet>
  )
}

/** Forward-geocode a typed address string to lat/lng via Nominatim. */
async function forwardGeocode(address: string): Promise<UserLocation | null> {
  const q = encodeURIComponent(address + ' AZ')
  const url =
    `https://nominatim.openstreetmap.org/search` +
    `?q=${q}&format=json&limit=1&countrycodes=us&addressdetails=1`
  const res = await fetch(url, {
    headers: { 'User-Agent': 'stagebase.app/1.0' },
  })
  if (!res.ok) return null
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = (await res.json()) as any[]
  if (!Array.isArray(data) || data.length === 0) return null
  const hit = data[0]
  const lat = parseFloat(hit.lat)
  const lng = parseFloat(hit.lon)
  if (isNaN(lat) || isNaN(lng)) return null
  // Extract city/locality from structured address (addressdetails=1).
  // Falls back to "My location" if no city component is present.
  const addr = hit.address ?? {}
  const city = addr.city ?? addr.town ?? addr.suburb ?? addr.village ?? ''
  const label = city || 'My location'
  return { label, lat, lng }
}
