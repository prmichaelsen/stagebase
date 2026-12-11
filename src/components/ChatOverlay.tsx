/**
 * ChatOverlay — shared Ask Stagebase chat panel.
 *
 * ONE instance of this component is used everywhere (home, detail page,
 * any future route). Never redefine ChatOverlay in a route file.
 *
 * State lives in localStorage via chat-store.ts so the conversation
 * survives overlay close/reopen and navigation between pages.
 */

import { useState, useRef, useEffect } from 'react'
import { IcoX, IcoChat } from './icons'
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
        const withReply: Msg[] = [...next, { role: 'assistant', text: data.reply }]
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
    <div className="chat-backdrop" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="chat-panel" role="dialog" aria-modal="true" aria-label="Ask Stagebase">
        <div className="chat-head">
          <strong>Ask Stagebase</strong>
          <div className="chat-head-actions">
            {msgs.length > 0 && (
              <button type="button" className="chat-new" onClick={newChat}>New chat</button>
            )}
            <button type="button" className="chat-close" onClick={onClose} aria-label="Close chat">
              <IcoX />
            </button>
          </div>
        </div>
        <div className="chat-msgs" ref={msgsRef}>
          {msgs.length === 0 && (
            <p className="chat-msg assistant">What kind of open mic are you looking for tonight?</p>
          )}
          {msgs.map((m, i) => (
            <p key={i} className={`chat-msg ${m.role}`}>{m.text}</p>
          ))}
          {busy && <p className="chat-msg assistant busy-dots" role="status" aria-label="Thinking">…</p>}
        </div>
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
            style={{ fontSize: '16px' }}
          />
          <button type="button" onClick={send} disabled={busy || !input.trim()}>Send</button>
        </div>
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
