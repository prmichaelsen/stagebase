/**
 * useWeblab — React hook for Stagebase feature flags.
 *
 * Fetches the visitor's feature bundle from /api/weblab/features once per
 * session (cached 5 min in localStorage). The bundle is evaluated server-side
 * and includes only the keys in FEATURE_KEYS_FOR_CLIENT.
 *
 * URL override: visit any page with ?wl=flag:T1[,flag2:C,...] to test flags.
 *   - ?wl=stagebase-distance:T1  sets the distance flag to T1 for this visitor
 *   - ?wl=stagebase-distance:C   removes that override (C = control = use ramp)
 *   - ?wl=clear                  removes all overrides
 *   - Multiple: ?wl=flag1:T1,flag2:T1
 *   Overrides persist in the sb_wl cookie (not HttpOnly) across visits.
 *   The ?wl= parameter is stripped from the address bar after applying.
 *
 * Usage:
 *   const { treatment } = useWeblab('stagebase-distance')
 *   if (treatment === 'T1') { ... }
 *
 * Returns treatment: null while loading or when the flag is off.
 * Default for any unknown flag is control (off).
 */

import { useState, useEffect } from 'react'

export interface FeatureEntry {
  treatment: string | null
  enrolled: boolean
}

export interface FeaturesBundle {
  features: Record<string, FeatureEntry>
}

const CACHE_KEY = 'sb_weblab_bundle'
const CACHE_TTL_MS = 5 * 60 * 1000  // 5 minutes

// WL override cookie — NOT HttpOnly so JS can read/write it.
const WL_OVERRIDE_COOKIE = 'sb_wl'
const WL_MAX_AGE = 365 * 24 * 60 * 60  // 1 year

// ---------------------------------------------------------------------------
// ?wl= override cookie helpers (exported for testing)
// ---------------------------------------------------------------------------

/**
 * Parse the ?wl= parameter value into a flag → treatment map.
 *   "stagebase-distance:T1,stagebase-by-venue:T1" →
 *   { 'stagebase-distance': 'T1', 'stagebase-by-venue': 'T1' }
 * Unknown/malformed pairs are silently skipped.
 */
export function parseWlParam(param: string): Record<string, string> {
  const result: Record<string, string> = {}
  for (const part of param.split(',')) {
    const colonIdx = part.indexOf(':')
    if (colonIdx < 1) continue
    const flag = part.slice(0, colonIdx).trim()
    const treatment = part.slice(colonIdx + 1).trim()
    if (flag && treatment) result[flag] = treatment
  }
  return result
}

/** Read the sb_wl override cookie → { flag: treatment } map. */
export function readWlOverrides(): Record<string, string> {
  if (typeof document === 'undefined') return {}
  try {
    const m = document.cookie.match(/(?:^|;\s*)sb_wl=([^;]+)/)
    if (!m) return {}
    return JSON.parse(decodeURIComponent(m[1])) as Record<string, string>
  } catch { return {} }
}

function writeWlOverrides(overrides: Record<string, string>): void {
  if (typeof document === 'undefined') return
  document.cookie = [
    `${WL_OVERRIDE_COOKIE}=${encodeURIComponent(JSON.stringify(overrides))}`,
    'Path=/',
    'SameSite=Lax',
    `Max-Age=${WL_MAX_AGE}`,
    typeof location !== 'undefined' && location.protocol === 'https:' ? 'Secure' : '',
  ].filter(Boolean).join('; ')
}

function clearWlOverrides(): void {
  if (typeof document === 'undefined') return
  document.cookie = `${WL_OVERRIDE_COOKIE}=; Path=/; Max-Age=0`
}

// ---------------------------------------------------------------------------
// Module-level init: process ?wl= on page load (runs once at import time)
// ---------------------------------------------------------------------------

;(function initWlParam() {
  if (typeof window === 'undefined') return
  const url = new URL(window.location.href)
  const wl = url.searchParams.get('wl')
  if (!wl) return

  if (wl === 'clear') {
    clearWlOverrides()
  } else {
    const incoming = parseWlParam(wl)
    const existing = readWlOverrides()
    for (const [flag, treatment] of Object.entries(incoming)) {
      if (treatment === 'C') {
        delete existing[flag]  // 'C' = control = remove this override
      } else {
        existing[flag] = treatment
      }
    }
    if (Object.keys(existing).length > 0) {
      writeWlOverrides(existing)
    } else {
      clearWlOverrides()
    }
  }

  // Strip ?wl= from the address bar without a page reload
  url.searchParams.delete('wl')
  history.replaceState(null, '', url.toString())

  // Bust the server-bundle cache so the hook gets a fresh fetch on next access
  invalidateWeblabCache()
})()

// ---------------------------------------------------------------------------
// Server bundle cache (localStorage + module-level)
// ---------------------------------------------------------------------------

function readCache(): FeaturesBundle | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const { bundle, exp } = JSON.parse(raw) as { bundle: FeaturesBundle; exp: number }
    if (Date.now() > exp) {
      localStorage.removeItem(CACHE_KEY)
      return null
    }
    return bundle
  } catch {
    return null
  }
}

function writeCache(bundle: FeaturesBundle): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ bundle, exp: Date.now() + CACHE_TTL_MS }))
  } catch {
    // localStorage unavailable — skip cache
  }
}

// Module-level cache shared across all hook instances in a session.
let sessionBundle: FeaturesBundle | null = null
let pending: Promise<FeaturesBundle> | null = null

async function fetchBundle(): Promise<FeaturesBundle> {
  if (pending) return pending
  const cached = readCache()
  if (cached) {
    sessionBundle = cached
    return cached
  }
  pending = fetch('/api/weblab/features')
    .then(r => r.ok ? r.json() as Promise<FeaturesBundle> : ({ features: {} } as FeaturesBundle))
    .catch(() => ({ features: {} } as FeaturesBundle))
    .then(b => {
      sessionBundle = b
      writeCache(b)
      pending = null
      return b
    })
  return pending
}

/** Invalidate the bundle cache (called by the ?wl= init after applying overrides). */
export function invalidateWeblabCache(): void {
  sessionBundle = null
  pending = null
  try { localStorage.removeItem(CACHE_KEY) } catch { /* ignore */ }
}

// ---------------------------------------------------------------------------
// Hooks
// ---------------------------------------------------------------------------

/**
 * Return the treatment string for featureKey, or null if off / loading.
 * WL override cookie takes precedence over the server-evaluated bundle.
 */
export function useWeblab(featureKey: string): {
  treatment: string | null
  enrolled: boolean
  loading: boolean
} {
  const [bundle, setBundle] = useState<FeaturesBundle | null>(sessionBundle ?? readCache())

  useEffect(() => {
    if (bundle) return
    let cancelled = false
    fetchBundle().then(b => {
      if (!cancelled) setBundle(b)
    })
    return () => { cancelled = true }
  }, [bundle])

  // WL override cookie takes precedence over the server bundle.
  // This also prevents the cache-stale bug: a stale cached bundle with
  // treatment: null is irrelevant when an override is present.
  const overrides = readWlOverrides()
  if (featureKey in overrides) {
    return { treatment: overrides[featureKey], enrolled: false, loading: false }
  }

  const entry = bundle?.features[featureKey]
  return {
    treatment: entry?.treatment ?? null,
    enrolled: entry?.enrolled ?? false,
    loading: bundle === null,
  }
}

/** Return the full features map (all keys), or {} while loading. */
export function useWeblabAll(): {
  features: Record<string, FeatureEntry>
  loading: boolean
} {
  const [bundle, setBundle] = useState<FeaturesBundle | null>(sessionBundle ?? readCache())

  useEffect(() => {
    if (bundle) return
    let cancelled = false
    fetchBundle().then(b => {
      if (!cancelled) setBundle(b)
    })
    return () => { cancelled = true }
  }, [bundle])

  // Merge WL overrides on top of the server bundle
  const overrides = readWlOverrides()
  const features: Record<string, FeatureEntry> = { ...(bundle?.features ?? {}) }
  for (const [flag, treatment] of Object.entries(overrides)) {
    features[flag] = { treatment, enrolled: false }
  }

  return {
    features,
    loading: bundle === null,
  }
}
