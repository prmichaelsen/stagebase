/**
 * Resolve the refs for an Ask Stagebase reply (server side).
 *
 * The model returns refs keyed by event id, but it often:
 *  - names a mic by its venue ("Fatso's Pizza") instead of the event
 *    name ("Fatso's Pizza Open Mic"), so exact-name linking misses;
 *  - mentions a recurring series with no upcoming event in the 14-day
 *    window, which had no id to ref;
 *  - names several mics but refs only some of them;
 *  - refs two dates of the same series, which map to one detail page.
 *
 * resolveChatRefs turns the model's refs into one ref per detail page
 * (series id where known), adds the venue name from our own data so the
 * client can link venue-only mentions, and recovers refs for listings
 * the reply names but the model left out. Every ref comes from the
 * loaded events/series; nothing is invented.
 */

import type { EventRef } from './parse-chat-response'

export interface ChatRef {
  id: string
  name: string
  date?: string
  /** Venue name from Stagebase data, used to link venue-only mentions. */
  venue?: string
}

interface Listing {
  id: string
  series_id?: string | null
  name: string
  date?: string
  venue_name: string
}

interface SeriesListing {
  id: string
  name: string
  venue_name: string
}

const MIN_VENUE_LEN = 5

function norm(s: string): string {
  return s.toLowerCase().replace(/[‘’]/g, "'")
}

export function resolveChatRefs(
  reply: string,
  modelRefs: EventRef[],
  events: Listing[],
  series: SeriesListing[],
): ChatRef[] {
  const eventById  = new Map(events.map(e => [e.id, e]))
  const seriesById = new Map(series.map(s => [s.id, s]))
  const text = norm(reply)

  // Venues that host exactly one series: a bare venue mention is unambiguous.
  const seriesPerVenue = new Map<string, number>()
  for (const s of series) {
    const k = norm(s.venue_name)
    seriesPerVenue.set(k, (seriesPerVenue.get(k) ?? 0) + 1)
  }

  const out = new Map<string, ChatRef>()
  function add(ref: ChatRef) {
    if (!out.has(ref.id)) out.set(ref.id, ref)
  }

  for (const r of modelRefs) {
    const ev = eventById.get(r.id)
    if (ev) {
      add({ id: ev.series_id ?? ev.id, name: ev.name, date: r.date ?? ev.date, venue: ev.venue_name })
      continue
    }
    const s = seriesById.get(r.id)
    if (s) add({ id: s.id, name: s.name, venue: s.venue_name })
  }

  // Recover listings the reply names that the model did not ref.
  for (const s of series) {
    if (out.has(s.id)) continue
    const venue = norm(s.venue_name)
    const byName  = text.includes(norm(s.name))
    const byVenue = venue.length >= MIN_VENUE_LEN &&
      seriesPerVenue.get(venue) === 1 && text.includes(venue)
    if (byName || byVenue) {
      const next = events.find(e => e.series_id === s.id)
      add({ id: s.id, name: s.name, date: next?.date, venue: s.venue_name })
    }
  }
  for (const e of events) {
    if (e.series_id || out.has(e.id)) continue
    if (text.includes(norm(e.name))) {
      add({ id: e.id, name: e.name, date: e.date, venue: e.venue_name })
    }
  }

  // Order by first mention in the reply so chips read in reply order.
  function pos(r: ChatRef): number {
    const hits = [r.name, r.venue ?? '']
      .filter(Boolean)
      .map(n => text.indexOf(norm(n)))
      .filter(i => i >= 0)
    return hits.length ? Math.min(...hits) : Number.MAX_SAFE_INTEGER
  }
  return [...out.values()]
    .map((r, i) => ({ r, i, p: pos(r) }))
    .sort((a, b) => a.p - b.p || a.i - b.i)
    .map(x => x.r)
}
