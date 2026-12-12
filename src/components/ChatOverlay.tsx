/**
 * ChatOverlay — shared Ask Stagebase chat panel.
 *
 * Full-screen on all viewports. Closes on Escape or the X button.
 * ONE instance is used everywhere (home, detail page, any future route).
 * Never redefine ChatOverlay in a route file.
 *
 * State lives in localStorage via chat-store.ts so the conversation
 * survives overlay close/reopen and navigation between pages.
 *
 * Uses:
 *   ThinkingDots — animated dots while AI responds
 *   LinkedReplyText — links referenced mic names in reply text
 *   RefChipList — paper chips for each referenced event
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

export { type Msg }

interface Props {
  onClose: () => void
}

export function ChatOverlay({ onClose }: Props) {
  const [msgs, setMsgs]           = useState<Msg[]>([])
  const [input, setInput]         = useState('')
  const [busy, setBusy]           = useState(false)
  const [sessionId, setSessionId] = useState<string | null>(null)
  const msgsRef                   = useRef<HTMLDivElement>(null)
  const inputRef                  = useRef<HTMLInputElement>(null)

  // Hydrate from localStorage after mount (unavailable on server).
  useEffect(() => {
    setMsgs(loadMessages())
    setSessionId(loadSession())
  }, [])

  // Auto-scroll when messages change.
  useEffect(() => {
    msgsRef.current?.scrollTo({ top: msgsRef.current.scrollHeight, behavior: 'smooth' })
  }, [msgs])

  // Close on Escape.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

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
        const withReply: Msg[] = [...next, { role: 'assistant', text: data.reply, refs: data.refs }]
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

  return (
    <div className="chat" role="dialog" aria-modal="true" aria-label="Ask Stagebase">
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
          const cls = m.role === 'user' ? 'user' : m.role === 'assistant' ? 'asst' : 'err'
          if (m.role === 'assistant') {
            return (
              <div key={i} className="chat-m-block">
                <p className={`chat-m ${cls}`}>
                  <LinkedReplyText text={m.text} refs={m.refs} />
                </p>
                <RefChipList refs={m.refs} />
              </div>
            )
          }
          return (
            <p key={i} className={`chat-m ${cls}`}>{m.text}</p>
          )
        })}
        {busy && <ThinkingDots />}
      </div>
      {msgs.length > 0 && (
        <div className="nc-row">
          <button type="button" className="nc-link" onClick={newChat}>
            <IcoSquarePen />
            <span>New chat</span>
          </button>
        </div>
      )}
      <div className="chat-foot">
        <input
          ref={inputRef}
          type="text"
          placeholder="Ask about open mics…"
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && send()}
          disabled={busy}
          autoFocus
        />
        <button type="button" onClick={send} disabled={busy || !input.trim()}>Send</button>
      </div>
    </div>
  )
}

/** Floating Ask button that opens the chat overlay. */
export function AskButton({ onClick }: { onClick: () => void }) {
  return (
    <button className="ask" type="button" onClick={onClick} aria-label="Ask Stagebase">
      <IcoChat />Ask
    </button>
  )
}
