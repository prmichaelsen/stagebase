/**
 * useFocusTrap — keyboard-focus management for dialogs/sheets.
 *
 * On mount: moves focus to the first focusable child of the ref.
 * While open: Tab/Shift-Tab cycle within the container.
 * On unmount: returns focus to the element that had focus before open.
 *
 * Usage:
 *   const ref = useRef<HTMLElement>(null)
 *   useFocusTrap(ref)
 *   return <section ref={ref}>…</section>
 */

import { useEffect, useRef } from 'react'

const FOCUSABLE_SEL = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ')

function getFocusable(el: HTMLElement): HTMLElement[] {
  return Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE_SEL)).filter(
    n => !n.closest('[inert]') && n.offsetParent !== null
  )
}

export function useFocusTrap(ref: React.RefObject<HTMLElement | null>) {
  const triggerRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    // Remember what had focus before the dialog opened
    if (document.activeElement instanceof HTMLElement) {
      triggerRef.current = document.activeElement
    }

    // Move focus into the container on the next tick (avoid paint flash)
    const timer = setTimeout(() => {
      const el = ref.current
      if (!el) return
      const all = getFocusable(el)
      if (all.length > 0) all[0].focus()
    }, 0)

    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Tab') return
      const el = ref.current
      if (!el) return
      const all = getFocusable(el)
      if (all.length === 0) { e.preventDefault(); return }
      const first = all[0]
      const last  = all[all.length - 1]
      if (e.shiftKey) {
        if (document.activeElement === first) { e.preventDefault(); last.focus() }
      } else {
        if (document.activeElement === last)  { e.preventDefault(); first.focus() }
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('keydown', onKeyDown)
      // Return focus to the element that had it before we opened
      triggerRef.current?.focus()
    }
  }, [ref])
}
