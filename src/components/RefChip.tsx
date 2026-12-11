/**
 * RefChip / RefChipList — paper chips that link to referenced events.
 *
 * Rendered below an assistant reply that includes event refs.
 * Paper background, indigo border, risograph-style box-shadow.
 * CSS lives in styles.css under .chat-chips / .chat-chip.
 */

import { IcoChevronRight } from './icons'

interface Ref {
  id: string
  name: string
  date?: string
}

export function RefChip({ id, name }: Ref) {
  return (
    <a href={`/-/e/${id}`} className="chat-chip">
      {name}
      <IcoChevronRight />
    </a>
  )
}

export function RefChipList({ refs }: { refs?: Ref[] }) {
  if (!refs?.length) return null
  return (
    <div className="chat-chips">
      {refs.map(r => (
        <RefChip key={r.id} id={r.id} name={r.name} date={r.date} />
      ))}
    </div>
  )
}
