/**
 * SkipDateSheet — confirmation sheet for skipping a single occurrence.
 *
 * Shows: "Skip <date>?", reminder count, optional note, Skip/Cancel.
 * On confirm calls onSkip({ date, note }).
 * On cancel calls onClose().
 *
 * Mock: screen 5e (cadence.png).
 */

import { useState } from 'react'
import { BottomSheet } from './BottomSheet'
import { PrimaryButton } from './PrimaryButton'
import { GhostButton } from './GhostButton'

interface Props {
  date:           string        // YYYY-MM-DD
  reminderCount:  number
  onSkip:         (note: string) => void
  onClose:        () => void
  saving:         boolean
}

function fmtDate(d: string): string {
  const dt = new Date(d + 'T12:00:00Z')  // noon UTC = same calendar day in Phoenix
  return dt.toLocaleDateString('en-US', {
    timeZone: 'America/Phoenix', weekday: 'long', month: 'long', day: 'numeric',
  })
}

export function SkipDateSheet({ date, reminderCount, onSkip, onClose, saving }: Props) {
  const [note, setNote] = useState('')

  return (
    <BottomSheet title={`Skip ${fmtDate(date)}?`} onClose={onClose}>
      <p className="hc-skip-desc">
        The listing will say it&rsquo;s off that night, and the{' '}
        <strong>{reminderCount}</strong>{' '}
        {reminderCount === 1 ? 'person' : 'people'} with reminders get a heads-up now.
      </p>

      <label className="hc-lab" htmlFor="skip-note">Note to attendees<small> optional</small></label>
      <textarea
        id="skip-note"
        className="hc-skip-note"
        placeholder="e.g. Private event that night."
        value={note}
        onChange={e => setNote(e.target.value)}
        rows={3}
        style={{ fontSize: 16 }}
      />

      <PrimaryButton
        mt
        onClick={() => onSkip(note)}
        disabled={saving}
      >
        {saving ? 'Skipping…' : 'Skip this date'}
      </PrimaryButton>
      <GhostButton full onClick={onClose} disabled={saving} style={{ marginTop: 10 }}>
        Cancel
      </GhostButton>
    </BottomSheet>
  )
}
