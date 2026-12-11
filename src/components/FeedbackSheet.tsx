/**
 * FeedbackSheet — reusable bottom-sheet shell for feedback forms.
 *
 * Thin wrapper over BottomSheet. Preserves the existing API surface
 * (title, onClose, children, sheetClassName) so CorrectionSheet,
 * SuggestionSheet and RemindMeSheet require no changes.
 *
 * Rules:
 *   - Form inputs are >= 16px (iOS autozoom prevention)
 *   - Icons are hand-rolled SVG, never emoji
 *   - Light and dark both match the mock
 */

import { type ReactNode } from 'react'
import { BottomSheet } from './BottomSheet'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
  /** Extra class applied to the sheet panel (fb-sheet). */
  sheetClassName?: string
}

export function FeedbackSheet({ title, onClose, children, sheetClassName }: Props) {
  return (
    <BottomSheet
      title={title}
      onClose={onClose}
      sheetClassName={sheetClassName}
    >
      {children}
    </BottomSheet>
  )
}
