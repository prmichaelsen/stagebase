/**
 * ScheduleEditorSheet — stub for Host Build D's schedule editor.
 *
 * D (host page build) owns the full implementation of the schedule editor.
 * This stub is at the agreed path so C (list-your-mic) can open it from
 * step 1 without depending on D having landed.
 *
 * D replaces the internals of this component. The interface is stable:
 *   - `rule`      Current ScheduleRule or null (new schedule)
 *   - `onChange`  Called with the saved rule
 *   - `onClose`   Called when the sheet is dismissed without saving
 *
 * When D lands, it will fill in the BottomSheet with weekly/monthly/one-off
 * tabs, start/signup time fields, and a live summary box.
 */

import { type ScheduleRule } from '../lib/schedule'
import { BottomSheet } from './BottomSheet'
import { PrimaryButton } from './PrimaryButton'

interface Props {
  rule: ScheduleRule | null
  onChange: (rule: ScheduleRule) => void
  onClose: () => void
}

function IcoCal() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true">
      <rect width="18" height="18" x="3" y="4" rx="2" />
      <path d="M16 2v4" />
      <path d="M8 2v4" />
      <path d="M3 10h18" />
    </svg>
  )
}

export function ScheduleEditorSheet({ rule: _rule, onChange, onClose }: Props) {
  // Stub: D will replace this body with the full editor.
  // For now, offer a placeholder with a "Save" that emits a weekly rule.
  function handleSave() {
    const stub: ScheduleRule = {
      kind: 'weekly',
      everyWeeks: 1,
      days: [2], // Tuesday
      startDate: new Date().toISOString().slice(0, 10),
      startTime: '20:00',
      signupTime: '19:30',
    }
    onChange(stub)
    onClose()
  }

  return (
    <BottomSheet title="Schedule" onClose={onClose}>
      <div className="sched-stub">
        <IcoCal />
        <p>Schedule editor — Host Build D fills this in.</p>
        <PrimaryButton onClick={handleSave}>Save schedule</PrimaryButton>
      </div>
    </BottomSheet>
  )
}
