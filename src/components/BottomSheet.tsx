/**
 * BottomSheet — generic bottom-sheet primitive.
 *
 * Renders a fixed scrim + panel anchored to the bottom of the screen.
 * Closes on Escape, scrim click, or the close button.
 *
 * Uses the .fb-* CSS classes from styles.css for the shell so the
 * visual matches every other sheet on the site. The .fb-sheet CSS rule
 * lifts to a centered 560px dialog at ≥720px viewport width.
 *
 * Rules:
 *   - Form inputs inside must be >= 16px (iOS autozoom prevention)
 *   - Icons are hand-rolled SVG, never emoji
 *   - Light and dark both render correctly per the palette
 *
 * @param title     Required. Used as aria-label on the dialog element.
 *                  Also displayed in the header when headerSlot is not set.
 * @param onClose   Called on Escape, scrim click, or close button.
 * @param children  Sheet body content.
 * @param step      Optional. "Step N of M" label shown above the title.
 *                  Ignored when headerSlot is provided.
 * @param sheetClassName  Extra CSS class applied to the .fb-sheet panel.
 * @param headerSlot  Optional. When provided, replaces the entire default
 *                    .fb-head header with custom content. Use when the
 *                    sheet needs a non-standard header layout (e.g. a back
 *                    button, prev/next nav, or compound header controls).
 *                    The slot is responsible for its own layout and must
 *                    include a close affordance.
 */

import { useEffect, useRef, type ReactNode } from 'react'
import { useFocusTrap } from '../lib/useFocusTrap'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
  step?: string
  sheetClassName?: string
  headerSlot?: ReactNode
}

export function BottomSheet({
  title,
  onClose,
  children,
  step,
  sheetClassName,
  headerSlot,
}: Props) {
  const containerRef = useRef<HTMLElement>(null)
  useFocusTrap(containerRef)

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [])

  return (
    <>
      <div
        className="fb-scrim"
        onClick={onClose}
        aria-hidden="true"
      />
      <section
        ref={containerRef}
        className={sheetClassName ? `fb-sheet ${sheetClassName}` : 'fb-sheet'}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        {headerSlot ?? (
          <div className="fb-head">
            <div>
              {step && <p className="bs-step">{step}</p>}
              <h3 className="fb-title" data-t={title}>{title}</h3>
            </div>
            <button
              type="button"
              className="fb-x"
              onClick={onClose}
              aria-label="Close"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
                strokeWidth="3" strokeLinecap="round" aria-hidden="true">
                <path d="M18 6 6 18" /><path d="m6 6 12 12" />
              </svg>
            </button>
          </div>
        )}
        {children}
      </section>
    </>
  )
}
