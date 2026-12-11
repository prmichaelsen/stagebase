/**
 * LinkedReplyText — render assistant reply with clickable mic references.
 *
 * Parses the refs array returned by /api/chat and wraps each referenced
 * mic name in a link to its detail page. Matching is case-insensitive.
 * Longer names are matched first to avoid partial-match shadowing.
 *
 * Usage:
 *   <LinkedReplyText text={msg.text} refs={msg.refs} />
 */

import type { ReactNode } from 'react'

interface Ref {
  id: string
  name: string
  date?: string
}

interface Props {
  text: string
  refs?: Ref[]
}

function escapeRE(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function LinkedReplyText({ text, refs }: Props) {
  if (!refs?.length) return <>{text}</>

  // Sort longest first to avoid shorter name shadowing a longer one.
  const sorted = [...refs].sort((a, b) => b.name.length - a.name.length)
  const pattern = sorted.map(r => escapeRE(r.name)).join('|')
  const re = new RegExp(`(${pattern})`, 'gi')

  const parts = text.split(re)
  const nodes: ReactNode[] = parts.map((part, i) => {
    const match = sorted.find(r => r.name.toLowerCase() === part.toLowerCase())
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
