/**
 * Fuzzy search helpers for event filtering.
 *
 * Scorer design:
 * - Damerau-Levenshtein distance (adjacent transpositions cost 1 op, not 2)
 * - maxDist per query-word length: ≤3 chars → 0, 4-5 chars → 1, 6+ chars → 2
 * - Tiered field weights: category/tags (50) > name (20) > venue name (10)
 *   Venue city: exact substring only (no edit-distance matching)
 * - Within each field: exact word match > prefix match > edit-distance match
 *
 * "bluse" (DL=1 from "blues", category field, maxDist=1) scores high.
 * "bluse" vs "lush" (DL=2, 5-char query → maxDist=1) → no match, filtered out.
 */

import { CAT_LABEL } from './labels'
import type { Event } from '../utils/types'

/** Damerau-Levenshtein distance (adjacent transpositions counted as 1 op). */
function damerauLevenshtein(a: string, b: string): number {
  const m = a.length, n = b.length
  if (m === 0) return n
  if (n === 0) return m
  const d: number[][] = Array.from({ length: m + 1 }, (_, i) =>
    Array.from({ length: n + 1 }, (_, j) => i === 0 ? j : j === 0 ? i : 0)
  )
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(
        d[i - 1][j] + 1,
        d[i][j - 1] + 1,
        d[i - 1][j - 1] + cost,
      )
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + cost)
      }
    }
  }
  return d[m][n]
}

function editDistCeiling(len: number): number {
  if (len <= 3) return 0
  if (len <= 5) return 1
  return 2
}

/**
 * Score a query word against haystack words in one field.
 * baseWeight sets the tier; returns 0 if no match.
 *
 *   exact word  → baseWeight + 10
 *   prefix      → baseWeight + 5
 *   edit-dist d → baseWeight + (ceiling - d + 1)
 */
function scoreWordInField(qw: string, field: string, baseWeight: number): number {
  const ceil = editDistCeiling(qw.length)
  let best = 0
  for (const hw of field.split(/\s+/).filter(Boolean)) {
    if (hw === qw) {
      return baseWeight + 10        // exact — stop immediately
    } else if (hw.startsWith(qw)) {
      best = Math.max(best, baseWeight + 5)
    } else {
      const d = damerauLevenshtein(qw, hw)
      if (d <= ceil) best = Math.max(best, baseWeight + (ceil - d + 1))
    }
  }
  return best
}

/**
 * Score an event against a query string.
 * Returns 0 if no match, higher is better.
 */
export function fuzzyScore(q: string, event: Event): number {
  if (!q.trim()) return 1
  const qn = q.toLowerCase().trim()

  const catLabel = (CAT_LABEL[event.category] ?? event.category ?? '').toLowerCase()
  const catKey   = (event.category ?? '').toLowerCase()
  const name     = (event.name ?? '').toLowerCase()
  const venName  = (event.venue_name ?? '').toLowerCase()
  const venCity  = (event.venue_city ?? '').toLowerCase()
  const tagStr   = event.tags.map(t => t.toLowerCase()).join(' ')

  // Exact substring anywhere → highest score
  const fullHay = [catLabel, catKey, name, venName, venCity, tagStr].join(' ')
  if (fullHay.includes(qn)) return 100

  const qWords = qn.split(/\s+/).filter(Boolean)
  let totalScore = 0

  for (const qw of qWords) {
    // Category fields — highest weight (50)
    let ws = Math.max(
      scoreWordInField(qw, catLabel, 50),
      scoreWordInField(qw, catKey, 50),
    )

    // Tags — high weight (40)
    const tagScore = scoreWordInField(qw, tagStr, 40)
    if (tagScore > ws) ws = tagScore

    // Event name — medium weight (20)
    const nameScore = scoreWordInField(qw, name, 20)
    if (nameScore > ws) ws = nameScore

    // Venue name — lower weight (10); only when category/tag/name didn't match
    if (ws < 10) {
      const venScore = scoreWordInField(qw, venName, 10)
      if (venScore > ws) ws = venScore
    }

    // Venue city — exact substring only, no edit-distance
    if (ws === 0 && venCity.includes(qw)) ws = 5

    // A query word with no match anywhere → whole event doesn't match
    if (ws === 0) return 0
    totalScore += ws
  }

  return totalScore
}
