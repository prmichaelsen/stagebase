/**
 * ChatPanel — Ask Stagebase chat, responsive.
 *
 * Desktop (>=1024px):
 *   Docked right panel (380px default, 320–640px range, resizable).
 *   Open by default; collapses to a floating pill.
 *   Sets --sb-panel-w CSS variable on the body so the page content
 *   pads right to stay clear of the panel.
 *   Width and docked state persisted in localStorage.
 *
 * Mobile (<1024px):
 *   Full-screen overlay, opened by the AskButton floating button.
 *   Triggered by mobileChatOpen prop from __root.tsx.
 *
 * Follows the patrickslist.blog Chat.tsx pattern.
 */

import { useState, useRef, useEffect } from 'react'
import { IcoX, IcoChat, IcoSquarePen } from './icons'
import { ThinkingDots } from './ThinkingDots'
import { LinkedReplyText } from './LinkedReplyText'
import { RefChipList } from './RefChip'
import {
  loadMessages, saveMessages, loadSession, saveSession,
  clearChatStore, sendChatMessage,
  type Msg,
} from '../lib/chat-store'
import { ConfirmActionCard } from './ConfirmActionCard'

export { type Msg }

// ── Desktop panel constants ────────────────────────────────────────────────

export const DESKTOP_BP      = 1024
const LS_DOCKED_KEY          = 'stagebase:panel-docked'
const LS_PANEL_W_KEY         = 'stagebase:panel-w'
export const PANEL_MIN       = 320
export const PANEL_MAX       = 640
export const PANEL_DEFAULT   = 380

// internal aliases kept for the component body
const PANEL_MIN_W     = PANEL_MIN
const PANEL_MAX_W     = PANEL_MAX
const PANEL_DEFAULT_W = PANEL_DEFAULT

function readDocked(): boolean {
  try {
    const v = localStorage.getItem(LS_DOCKED_KEY)
    return v !== null ? v !== 'false' : true
  } catch { return true }
}
function saveDocked(v: boolean) {
  try { localStorage.setItem(LS_DOCKED_KEY, String(v)) } catch { /* ignore */ }
}
function readPanelW(): number {
  try {
    const v = localStorage.getItem(LS_PANEL_W_KEY)
    if (v === null) return PANEL_DEFAULT_W
    const n = parseInt(v, 10)
    return isNaN(n) ? PANEL_DEFAULT_W
      : Math.max(PANEL_MIN_W, Math.min(PANEL_MAX_W, n))
  } catch { return PANEL_DEFAULT_W }
}
function savePanelW(w: number) {
  try { localStorage.setItem(LS_PANEL_W_KEY, String(w)) } catch { /* ignore */ }
}
function panelMaxW(): number {
  return Math.min(PANEL_MAX_W, Math.floor(window.innerWidth * 0.5))
}

// ── Chat content (shared between mobile overlay and desktop panel) ─────────

function ChatContent({
  msgs, busy, input,
  onInputChange, onSend, onNewChat, onClose,
}: {
  msgs:          Msg[]
  busy:          boolean
  input:         string
  onInputChange: (v: string) => void
  onSend:        () => void
  onNewChat:     () => void
  onClose:       () => void
}) {
  const msgsRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    msgsRef.current?.scrollTo({ top: msgsRef.current.scrollHeight, behavior: 'smooth' })
  }, [msgs])

  return (
    <>
      <div className="chat-head">
        <strong data-t="Ask Stagebase">Ask Stagebase</strong>
        <div className="chat-head-actions">
          <button type="button" className="chat-x" onClick={onClose} aria-label="Close chat">
            <IcoX />
          </button>
        </div>
      </div>
      <div className="chat-msgs" ref={msgsRef}>
        {msgs.length === 0 && (
          <p className="chat-m asst">What kind of open mic are you looking for tonight?</p>
        )}
        {msgs.map((m, i) => {
          if (m.role === 'assistant') {
            return (
              <div key={i} className="chat-m-block">
                <p className="chat-m asst">
                  <LinkedReplyText text={m.text} refs={m.refs} />
                </p>
                {m.action && (
                  <ConfirmActionCard action={m.action} />
                )}
                <RefChipList refs={m.refs} />
              </div>
            )
          }
          const cls = m.role === 'user' ? 'user' : 'err'
          return <p key={i} className={`chat-m ${cls}`}>{m.text}</p>
        })}
        {busy && <ThinkingDots />}
      </div>
      {msgs.length > 0 && (
        <div className="nc-row">
          <button type="button" className="nc-link" onClick={onNewChat}>
            <IcoSquarePen />
            <span>New chat</span>
          </button>
        </div>
      )}
      <div className="chat-foot">
        <input
          type="text"
          placeholder="Ask about open mics…"
          value={input}
          onChange={e => onInputChange(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && onSend()}
          disabled={busy}
          style={{ fontSize: 16 }}
        />
        <button type="button" onClick={onSend} disabled={busy || !input.trim()}>Send</button>
      </div>
    </>
  )
}

// ── ChatPanel ──────────────────────────────────────────────────────────────

interface Props {
  mobileChatOpen: boolean
  onMobileClose:  () => void
  onMobileOpen:   () => void
}

export function ChatPanel({ mobileChatOpen, onMobileClose, onMobileOpen }: Props) {
  const [msgs,       setMsgs]       = useState<Msg[]>([])
  const [input,      setInput]      = useState('')
  const [busy,       setBusy]       = useState(false)
  const [sessionId,  setSessionId]  = useState<string | null>(null)

  // Desktop panel state
  const [isDesktop,  setIsDesktop]  = useState(false)
  const [dockOpen,   setDockOpen]   = useState(true)
  const [panelW,     setPanelW]     = useState(PANEL_DEFAULT_W)
  const dragRef = useRef<{ startX: number; startW: number; lastW: number } | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [gripHover,  setGripHover]  = useState(false)

  // Mobile: button is small (56px icon-only) by default; expands on scroll-up.
  // The useEffect below sets true on mount and manages scroll events.
  const [askShrunk, setAskShrunk] = useState(false) // SSR-safe: becomes true after mount via effect
  const scrollRef = useRef<{ lastY: number; timer: ReturnType<typeof setTimeout> | null }>({ lastY: 0, timer: null })

  // Hydrate after mount
  useEffect(() => {
    setMsgs(loadMessages())
    setSessionId(loadSession())
    setIsDesktop(window.innerWidth >= DESKTOP_BP)
    setDockOpen(readDocked())
    setPanelW(readPanelW())

    // Remove the pre-paint panel shell set by the NO_FLASH_SCRIPT in __root.tsx.
    // The real ChatPanel owns the state from here on (z-index 500 covers the placeholder).
    document.documentElement.removeAttribute('data-panel-docked')

    function onResize() {
      setIsDesktop(window.innerWidth >= DESKTOP_BP)
      const max = panelMaxW()
      setPanelW(prev => Math.max(PANEL_MIN_W, Math.min(max, prev)))
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  // Set --sb-panel-w so page-root can pad its right edge
  useEffect(() => {
    const width = isDesktop && dockOpen ? `${panelW}px` : '0px'
    document.body.style.setProperty('--sb-panel-w', width)
    return () => { document.body.style.setProperty('--sb-panel-w', '0px') }
  }, [isDesktop, dockOpen, panelW])

  // Disable panel transition while dragging
  useEffect(() => {
    const dur = isDragging ? '0s' : ''
    document.documentElement.style.setProperty('--sb-panel-dur', dur)
  }, [isDragging])

  // Mobile: close on Escape
  useEffect(() => {
    if (!mobileChatOpen) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onMobileClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [mobileChatOpen, onMobileClose])

  // Mobile: lock body scroll
  useEffect(() => {
    if (!mobileChatOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [mobileChatOpen])

  // Mobile shrink-on-scroll: attach only on phones (<600px).
  // Approach: default small (56px icon-only). Expands when the user scrolls
  // UP (indicating they want to revisit content above). Returns to small
  // 800ms after upward scroll stops, or immediately on downward scroll.
  // This fixes first-load coverage (source box visible on initial render)
  // and reading-time coverage (button stays minimal while user reads).
  useEffect(() => {
    if (window.innerWidth >= 600) return
    // Start shrunk — do not cover content on initial render
    setAskShrunk(true)
    scrollRef.current.lastY = window.scrollY
    function onScroll() {
      const y = window.scrollY
      const ref = scrollRef.current
      const goingUp = y < ref.lastY
      ref.lastY = y
      if (ref.timer) clearTimeout(ref.timer)
      if (goingUp) {
        setAskShrunk(false)
        // collapse back to small 800ms after upward scroll stops
        ref.timer = setTimeout(() => { setAskShrunk(true) }, 800)
      } else {
        // scrolling down or stopped: stay small
        setAskShrunk(true)
        ref.timer = null
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (scrollRef.current.timer) clearTimeout(scrollRef.current.timer)
    }
  }, [])

  async function send() {
    const text = input.trim()
    if (!text || busy) return
    setInput('')
    const next: Msg[] = [...msgs, { role: 'user', text }]
    setMsgs(next)
    saveMessages(next)
    setBusy(true)
    try {
      const data = await sendChatMessage({ text, messages: msgs, sessionId, onMessages: setMsgs, onSession: setSessionId })
      if (data.session_id) {
        setSessionId(data.session_id)
        saveSession(data.session_id)
      }
      if (data.reply) {
        const withReply: Msg[] = [
          ...next,
          { role: 'assistant', text: data.reply, refs: data.refs, action: data.action },
        ]
        setMsgs(withReply)
        saveMessages(withReply)
      } else {
        const withErr: Msg[] = [...next, { role: 'error', text: data.error ?? 'Something went wrong.' }]
        setMsgs(withErr)
        saveMessages(withErr)
      }
    } catch {
      const withErr: Msg[] = [...next, { role: 'error', text: 'Could not reach the server. Try again.' }]
      setMsgs(withErr)
      saveMessages(withErr)
    } finally {
      setBusy(false)
    }
  }

  function newChat() {
    clearChatStore()
    setMsgs([])
    setSessionId(null)
    setInput('')
  }

  // ── Drag handle handlers ───────────────────────────────────────────────

  function onDragPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = { startX: e.clientX, startW: panelW, lastW: panelW }
    setIsDragging(true)
    document.documentElement.style.userSelect = 'none'
  }

  function onDragPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragRef.current) return
    const delta = dragRef.current.startX - e.clientX
    const max   = panelMaxW()
    const newW  = Math.max(PANEL_MIN_W, Math.min(max, dragRef.current.startW + delta))
    dragRef.current.lastW = newW
    setPanelW(newW)
    document.body.style.setProperty('--sb-panel-w', `${newW}px`)
  }

  function onDragPointerUp() {
    if (!dragRef.current) return
    savePanelW(dragRef.current.lastW)
    dragRef.current = null
    setIsDragging(false)
    document.documentElement.style.userSelect = ''
  }

  function onDragKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    const step = 16
    const max  = panelMaxW()
    let newW: number | null = null
    if      (e.key === 'ArrowRight') { e.preventDefault(); newW = Math.min(max, panelW + step) }
    else if (e.key === 'ArrowLeft')  { e.preventDefault(); newW = Math.max(PANEL_MIN_W, panelW - step) }
    else if (e.key === 'Home')       { e.preventDefault(); newW = max }
    else if (e.key === 'End')        { e.preventDefault(); newW = PANEL_MIN_W }
    if (newW !== null) {
      setPanelW(newW)
      savePanelW(newW)
      document.body.style.setProperty('--sb-panel-w', `${newW}px`)
    }
  }

  const chatProps = {
    msgs, busy, input,
    onInputChange: setInput,
    onSend:    send,
    onNewChat: newChat,
  }

  // ── Render ─────────────────────────────────────────────────────────────

  if (isDesktop) {
    if (dockOpen) {
      return (
        <div
          id="sb-chat-panel"
          className="sb-chat-panel"
          style={{ position: 'fixed', top: 0, right: 0, width: `${panelW}px`, height: '100dvh', display: 'flex', flexDirection: 'column', zIndex: 500 }}
        >
          {/* Drag handle */}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize chat panel"
            aria-valuenow={panelW}
            aria-valuemin={PANEL_MIN_W}
            aria-valuemax={PANEL_MAX_W}
            tabIndex={0}
            style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '8px', cursor: 'col-resize', zIndex: 1, touchAction: 'none', outline: 'none' }}
            onPointerDown={onDragPointerDown}
            onPointerMove={onDragPointerMove}
            onPointerUp={onDragPointerUp}
            onPointerCancel={onDragPointerUp}
            onKeyDown={onDragKeyDown}
            onMouseEnter={() => setGripHover(true)}
            onMouseLeave={() => setGripHover(false)}
          >
            <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '1px', background: isDragging || gripHover ? 'var(--ink1)' : 'var(--tint)', transition: 'background 0.15s' }} />
            {(gripHover || isDragging) && (
              <div style={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)', display: 'flex', flexDirection: 'column', gap: '3px', pointerEvents: 'none' }}>
                {[0, 1, 2].map(i => (
                  <div key={i} style={{ width: '4px', height: '4px', borderRadius: '50%', background: isDragging ? 'var(--ink1)' : 'var(--muted)' }} />
                ))}
              </div>
            )}
          </div>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', paddingLeft: '8px', minHeight: 0 }}>
            <ChatContent
              {...chatProps}
              onClose={() => { setDockOpen(false); saveDocked(false) }}
            />
          </div>
        </div>
      )
    }

    // Collapsed pill
    return (
      <button
        className="sb-chat-pill"
        onClick={() => { setDockOpen(true); saveDocked(true) }}
        aria-label="Open Ask Stagebase chat"
      >
        <IcoChat />
        Ask
      </button>
    )
  }

  // Mobile: floating Ask button + full-screen overlay
  return (
    <>
      <button
        className={`ask${askShrunk ? ' ask-shrunk' : ''}`}
        type="button"
        onClick={onMobileOpen}
        aria-label="Ask Stagebase"
      >
        <IcoChat />
        Ask
      </button>
      {mobileChatOpen && (
        <div className="chat" role="dialog" aria-modal="true" aria-label="Ask Stagebase">
          <ChatContent
            {...chatProps}
            onClose={onMobileClose}
          />
        </div>
      )}
    </>
  )
}
