/**
 * DoBetterModal — FullScreenModal for Do Better Comedy guidelines (screen 7g).
 *
 * Shows our intro paragraph, then the four section headings + bullets
 * verbatim from do-better.ts. Source link in the header.
 *
 * Rules:
 *   - No "we" from Do Better's own copy (Stagebase is not Do Better Comedy)
 *   - Only the four section headings and bullets; no first-person intro/closing
 *   - Source URL and label displayed in the FullScreenModal header
 */

import { FullScreenModal } from './FullScreenModal'
import {
  DO_BETTER_INTRO,
  DO_BETTER_SECTIONS,
  DO_BETTER_SOURCE_URL,
  DO_BETTER_SOURCE_LABEL,
} from '../lib/do-better'

interface Props {
  onClose: () => void
}

export function DoBetterModal({ onClose }: Props) {
  return (
    <FullScreenModal
      title="Do Better"
      onClose={onClose}
      sourceHref={DO_BETTER_SOURCE_URL}
      sourceLabel={DO_BETTER_SOURCE_LABEL}
    >
      <p className="fsb-lede">{DO_BETTER_INTRO}</p>
      <h4 className="fsb-guidelines-title">Performer Guidelines</h4>
      {DO_BETTER_SECTIONS.map(section => (
        <div key={section.heading} className="fsb-section">
          <p className="fsb-gh">{section.heading}</p>
          <ul>
            {section.bullets.map((b, i) => (
              <li key={i}>{b}</li>
            ))}
          </ul>
        </div>
      ))}
    </FullScreenModal>
  )
}
