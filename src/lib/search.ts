/**
 * Fuzzy search helpers for event filtering.
 */

import { CAT_LABEL } from './labels'
import type { Event } from '../utils/types'

function levenshtein(a: string, b: string): number {
  const m = a.length, n = b.length
  if (m === 0) return n
  if (n === 0) return m
  const row = Array.from({ length: n + 1 }, (_, i) => i)
  for (let i = 1; i <= m; i++) {
    let prev = i
    for (let j = 1; j <= n; j++) {
      const val = a[i - 1] === b[j - 1] ? row[j - 1] : 1 + Math.min(row[j - 1], row[j], prev)
      row[j - 1] = prev
      prev = val
    }
    row[n] = prev
  }
  return row[n]
}

/**
 * Score an event against a query string.
 * Returns 0 if no match, higher is better.
 */
export function fuzzyScore(q: string, event: Event): number {
  if (!q.trim()) return 1
  const qn = q.toLowerCase().trim()
  const parts = [
    event.name ?? '',
    event.venue_name ?? '',
    event.venue_city ?? '',
    CAT_LABEL[event.category] ?? event.category,
    ...event.tags,
  ].filter(Boolean) as string[]
  const hay = parts.map(s => s.toLowerCase()).join(' ')
  if (hay.includes(qn)) return 100
  const qWords = qn.split(/\s+/).filter(Boolean)
  let score = 0
  for (const qw of qWords) {
    const maxDist = qw.length <= 3 ? 0 : qw.length <= 4 ? 1 : 2
    let best = Infinity
    for (const p of parts) {
      for (const hw of p.toLowerCase().split(/\s+/).filter(Boolean)) {
        const d = levenshtein(qw, hw)
        if (d < best) best = d
      }
    }
    if (best <= maxDist) score += (10 - best)
  }
  return score
}
