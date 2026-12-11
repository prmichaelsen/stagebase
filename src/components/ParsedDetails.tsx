/**
 * ParsedDetails — screen 7e "Here's what we got" after AI parsing.
 *
 * Shows only the fields the description actually mentioned. Each row
 * has a pencil icon that opens a focused edit for that field.
 * "Looks right" advances to step 3. No "Edit the description" button;
 * back arrow returns to the description text.
 *
 * Rules:
 *   - Only show fields where the AI found a value (or null = not found)
 *   - No duplicated facts across rows
 *   - Pencil edit opens an inline field (not a separate sheet)
 *   - Icons are hand-rolled SVG, never emoji
 */

import { useState } from 'react'
import { ParsedFieldRow } from './ParsedFieldRow'
import { PrimaryButton } from './PrimaryButton'
import type { ParsedListing } from './ListMicFlow'

interface Props {
  parsed: ParsedListing
  category: string
  onLooksRight: () => void
}

function EditableField({ label, value, onChange }: {
  label: string
  value: string
  onChange: (v: string) => void
}) {
  return (
    <div className="parsed-row parsed-row--editing">
      <div className="parsed-row__content">
        <span className="parsed-row__label">{label}</span>
        <input
          className="fb-input"
          value={value}
          onChange={e => onChange(e.target.value)}
          style={{ fontSize: '16px', marginTop: '4px' }}
          autoFocus
        />
      </div>
    </div>
  )
}

export function ParsedDetails({ parsed, category, onLooksRight }: Props) {
  const [fields, setFields] = useState<ParsedListing>(parsed)
  const [editing, setEditing] = useState<keyof ParsedListing | null>(null)

  function update(key: keyof ParsedListing, value: string) {
    setFields(prev => ({ ...prev, [key]: value }))
  }

  const isComedy = category === 'Comedy'

  // Build rows from whatever the AI found
  const rows: Array<{ key: keyof ParsedListing; label: string }> = [
    { key: 'when',       label: 'When' },
    { key: 'description',label: 'Description' },
    { key: 'cost',       label: 'Cost' },
    { key: 'setLength',  label: 'Set length' },
    ...(isComedy
      ? ([
          { key: 'bringer',  label: 'Bringer' },
          { key: 'clean',    label: 'Clean mic' },
          { key: 'doBetter', label: 'Do Better' },
        ] as Array<{ key: keyof ParsedListing; label: string }>)
      : []),
    { key: 'otherNotes', label: 'Other notes' },
  ]

  // Only show rows that the AI actually populated
  const visibleRows = rows.filter(r => {
    const v = fields[r.key]
    return v != null && String(v).trim() !== ''
  })

  return (
    <div className="parsed-details">
      <p className="parsed-details__sub">From your description. Tap anything that&apos;s wrong.</p>

      <div className="parsed-list">
        {visibleRows.map(row => {
          const rawVal = fields[row.key]
          const val = rawVal != null ? String(rawVal) : null
          if (editing === row.key) {
            return (
              <EditableField
                key={row.key}
                label={row.label}
                value={val ?? ''}
                onChange={v => { update(row.key, v); setEditing(null) }}
              />
            )
          }
          return (
            <ParsedFieldRow
              key={row.key}
              label={row.label}
              value={val}
              onEdit={() => setEditing(row.key)}
            />
          )
        })}
      </div>

      <PrimaryButton onClick={onLooksRight} style={{ marginTop: '18px' }}>
        Looks right
      </PrimaryButton>
    </div>
  )
}
