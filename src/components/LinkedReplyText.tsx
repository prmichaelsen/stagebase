/**
 * LinkedReplyText — render assistant reply with clickable mic references.
 *
 * Wraps each mention of a referenced mic in a link to its detail page.
 * A mention is the mic's name, or its venue name (the model often says
 * "Fatso's Pizza" for "Fatso's Pizza Open Mic") when that venue belongs
 * to only one ref. Matching is case-insensitive and treats straight and
 * curly apostrophes alike. Longer terms match first so a short term never
 * shadows a longer one.
 *
 * Usage:
 *   <LinkedReplyText text={msg.text} refs={msg.refs} />
 */

import type { ReactNode } from 'react'
import type { ChatRef } from '../utils/chat-refs'

interface Props {
  text: string
  refs?: ChatRef[]
}

const MIN_VENUE_LEN = 5

function norm(s: string): string {
  return s.toLowerCase().replace(/[‘’]/g, "'")
}

function termRE(s: string): string {
  return s
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/['‘’]/g, "['‘’]")
}

/** Mention terms (name, plus venue when unambiguous) mapped to ref ids. */
export function mentionTerms(refs: ChatRef[]): Array<{ term: string; id: string }> {
  const venueCount = new Map<string, number>()
  for (const r of refs) {
    if (r.venue) venueCount.set(norm(r.venue), (venueCount.get(norm(r.venue)) ?? 0) + 1)
  }
  const terms = new Map<string, string>()
  for (const r of refs) {
    if (r.name && !terms.has(norm(r.name))) terms.set(norm(r.name), r.id)
  }
  for (const r of refs) {
    if (!r.venue) continue
    const v = norm(r.venue)
    if (v.length >= MIN_VENUE_LEN && venueCount.get(v) === 1 && !terms.has(v)) {
      terms.set(v, r.id)
    }
  }
  return [...terms.entries()]
    .map(([term, id]) => ({ term, id }))
    .sort((a, b) => b.term.length - a.term.length)
}

export function LinkedReplyText({ text, refs }: Props) {
  if (!refs?.length) return <>{text}</>

  const terms = mentionTerms(refs)
  if (!terms.length) return <>{text}</>
  const re = new RegExp(`(${terms.map(t => termRE(t.term)).join('|')})`, 'gi')

  const parts = text.split(re)
  const nodes: ReactNode[] = parts.map((part, i) => {
    const match = i % 2 === 1 ? terms.find(t => t.term === norm(part)) : undefined
    if (match) {
      return (
        <a key={i} href={`/-/e/${match.id}`} className="chat-ref">
          {part}
        </a>
      )
    }
    return part
  })

  return <>{nodes}</>
}
