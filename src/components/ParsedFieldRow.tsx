/**
 * ParsedFieldRow — a labeled structured field row with an optional edit button.
 *
 * Used in host listing flows to show parsed/auto-detected fields
 * (name, time, venue, etc.) with an edit action. Rows with missing
 * values render in the "missing" style (tinted background, italic text).
 *
 * Rules:
 *   - Wrap multiple rows in <div className="parsed-list">
 *   - label is always uppercase (applied via CSS)
 *   - value is a string; null/undefined means "missing"
 *   - onEdit is optional; omit to make the row read-only
 *   - Icons are hand-rolled SVG, never emoji
 */

import { IconButton } from './IconButton'

interface Props {
  label: string
  value?: string | null
  onEdit?: () => void
  editLabel?: string
}

function IcoPencil() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true">
      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
    </svg>
  )
}

export function ParsedFieldRow({ label, value, onEdit, editLabel }: Props) {
  const missing = value == null || value === ''

  return (
    <div className={`parsed-row${missing ? ' parsed-row--missing' : ''}`}>
      <div className="parsed-row__content">
        <span className="parsed-row__label">{label}</span>
        <span className="parsed-row__value">
          {missing ? 'Not found' : value}
        </span>
      </div>
      {onEdit && (
        <IconButton
          size="sm"
          onClick={onEdit}
          aria-label={editLabel ?? `Edit ${label}`}
        >
          <IcoPencil />
        </IconButton>
      )}
    </div>
  )
}
