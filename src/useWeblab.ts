/**
 * useWeblab — React hook for Stagebase feature flags.
 *
 * Fetches the visitor's feature bundle from /api/weblab/features once per
 * session (cached 5 min in localStorage). The bundle is evaluated server-side
 * and includes only the keys in FEATURE_KEYS_FOR_CLIENT.
 *
 * Usage:
 *   const { treatment } = useWeblab('stagebase-distance-cards')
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

/** Return the treatment string for featureKey, or null if off / loading. */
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

  return {
    features: bundle?.features ?? {},
    loading: bundle === null,
  }
}

/** Invalidate the bundle cache (call after an override is applied). */
export function invalidateWeblabCache(): void {
  sessionBundle = null
  pending = null
  try { localStorage.removeItem(CACHE_KEY) } catch { /* ignore */ }
}
