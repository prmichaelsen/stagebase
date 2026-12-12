/**
 * ScheduleEditorSheet — wraps ScheduleEditor in a BottomSheet overlay.
 *
 * Used by ListMicFlow step 1 to let a host set their mic's schedule
 * before submitting the listing. Phone-first sheet; same primitive on
 * desktop.
 *
 * Props:
 *   rule      Current ScheduleRule or null (new schedule)
 *   onChange  Called with the saved rule; also closes the sheet
 *   onClose   Called when the sheet is dismissed without saving
 */

import { useState } from 'react'
import { type ScheduleRule } from '../lib/schedule'
import { BottomSheet } from './BottomSheet'
import { ScheduleEditor } from './ScheduleEditor'

interface Props {
  rule: ScheduleRule | null
  onChange: (rule: ScheduleRule) => void
  onClose: () => void
}

export function ScheduleEditorSheet({ rule, onChange, onClose }: Props) {
  const [saving, setSaving] = useState(false)

  function handleSave(r: ScheduleRule) {
    setSaving(true)
    onChange(r)
    onClose()
    setSaving(false)
  }

  return (
    <BottomSheet title="Schedule" onClose={onClose}>
      <ScheduleEditor
        initial={rule}
        onSave={handleSave}
        saving={saving}
      />
    </BottomSheet>
  )
}
