// How a skipped event shows on the events page, per weblab treatment of
// 'stagebase-skipped-events'. Control (and null, while loading or when the
// flag is off) shows nothing: skipped dates stay hidden, as before.
import { parseDateLocal } from './dates'
import type { Event } from '../utils/types'

export const SKIPPED_EVENTS_FLAG = 'stagebase-skipped-events'

/** strip = diagonal SKIPPED strip over a faded card (T1);
 *  strip-back = the same strip moved up, with "Back Jan 6" beneath (T2);
 *  row = collapsed one-line row that opens to the reason and return date (T3). */
export type SkippedVariant = 'strip' | 'strip-back' | 'row'

export function skippedVariant(treatment: string | null | undefined): SkippedVariant | null {
  if (treatment === 'T1') return 'strip'
  if (treatment === 'T2') return 'strip-back'
  if (treatment === 'T3') return 'row'
  return null
}

/** "Back Jan 6" for the date the event returns, or null when no next date is known. */
export function backLabel(nextDate: string | null | undefined): string | null {
  if (!nextDate) return null
  const { monthShort, day } = parseDateLocal(nextDate)
  return `Back ${monthShort} ${day}`
}

/** Merge skipped events into a day's live list in start-time order. Live
 *  counts always come from the live list, never from this merged one. */
export function mergeSkipped(live: Event[], skipped: Event[]): Event[] {
  return [...live, ...skipped].sort((a, b) => (a.start_time ?? '').localeCompare(b.start_time ?? ''))
}
