/**
 * FullScreenModal — edge-to-edge modal overlay.
 *
 * Position: fixed, covers the entire viewport. The header is fixed
 * at the top; only the body scrolls. Used for informational screens
 * that need full viewport space (e.g. the "Do Better" guidelines).
 *
 * Closes on Escape key. Does not close on background tap — use the
 * explicit close button. (Avoids accidental dismissal of long-form
 * content the user may have scrolled into.)
 *
 * @param title      Required. Displayed large in the fixed header.
 * @param onClose    Called on Escape or the close button.
 * @param children   Body content (scrolls independently of the header).
 * @param sourceHref Optional. URL shown as a "Source: …" link below
 *                   the title in the header.
 * @param sourceLabel Optional text for the source link.
 *                   Defaults to the hostname of sourceHref.
 */

import { useEffect, useRef, type ReactNode } from 'react'
import { IconButton, IcoClose } from './IconButton'
import { useFocusTrap } from '../lib/useFocusTrap'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
  sourceHref?: string
  sourceLabel?: string
}

function IcoExternalLink() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true">
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
      <polyline points="15 3 21 3 21 9" />
      <line x1="10" y1="14" x2="21" y2="3" />
    </svg>
  )
}

export function FullScreenModal({
  title,
  onClose,
  children,
  sourceHref,
  sourceLabel,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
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

  const resolvedLabel = sourceLabel
    ?? (sourceHref ? (() => { try { return new URL(sourceHref).hostname } catch { return sourceHref } })() : undefined)

  return (
    <>
      <div className="fsm-scrim" aria-hidden="true" />
      <div
        ref={containerRef}
        className="fsm"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
      <div className="fsm-head">
        <div className="fsm-head-left">
          <h2 className="fsm-title" data-t={title}>{title}</h2>
          {sourceHref && (
            <a
              href={sourceHref}
              target="_blank"
              rel="noopener noreferrer"
              className="fsm-src"
            >
              <IcoExternalLink />
              {resolvedLabel && <span>Source: {resolvedLabel}</span>}
            </a>
          )}
        </div>
        <IconButton size="sm" onClick={onClose} aria-label="Close">
          <IcoClose />
        </IconButton>
      </div>
      <div className="fsm-body">
        {children}
      </div>
      </div>
    </>
  )
}
