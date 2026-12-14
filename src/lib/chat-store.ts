/**
 * Shared chat state store for Ask Stagebase.
 *
 * Keeps messages and session ID in localStorage so the conversation
 * survives overlay close/reopen and navigation between pages.
 *
 * Pattern ported from patrickslist.blog/src/lib/chat-storage.ts and
 * patrickslist.blog/src/lib/useChatState.ts.
 */

import { buildChatRequestBody } from '../utils/chat-history'
import type { StoredMessage } from '../utils/chat-history'
import type { ChatAction } from '../utils/parse-chat-response'

export type { ChatAction }

/** Client-side message with error variant for failed turns. */
export interface Msg {
  role: 'user' | 'assistant' | 'error'
  text: string
  refs?: Array<{ id: string; name: string; date?: string }>
  /** Host action to render as a confirm card (assistant messages only). */
  action?: ChatAction
}

// ── Storage keys ──────────────────────────────────────────────────────────────

const STORAGE_MESSAGES = 'sb_messages_v1'
const STORAGE_SESSION  = 'sb_session_v1'

// ── localStorage helpers ──────────────────────────────────────────────────────

function loadRaw(): StoredMessage[] {
  try {
    const raw = localStorage.getItem(STORAGE_MESSAGES)
    if (!raw) return []
    return JSON.parse(raw) as StoredMessage[]
  } catch {
    return []
  }
}

function saveRaw(msgs: StoredMessage[]): void {
  try { localStorage.setItem(STORAGE_MESSAGES, JSON.stringify(msgs)) } catch {}
}

export function loadMessages(): Msg[] {
  return loadRaw().map(m => ({ role: m.role as Msg['role'], text: m.text, refs: m.refs }))
}

export function saveMessages(msgs: Msg[]): void {
  // Only persist user/assistant turns; skip error messages.
  const stored: StoredMessage[] = msgs
    .filter((m): m is Msg & { role: 'user' | 'assistant' } =>
      m.role === 'user' || m.role === 'assistant')
    .map(m => ({ role: m.role, text: m.text, refs: m.refs }))
  saveRaw(stored)
}

export function loadSession(): string | null {
  try { return localStorage.getItem(STORAGE_SESSION) } catch { return null }
}

export function saveSession(id: string): void {
  try { localStorage.setItem(STORAGE_SESSION, id) } catch {}
}

export function clearChatStore(): void {
  try {
    localStorage.removeItem(STORAGE_MESSAGES)
    localStorage.removeItem(STORAGE_SESSION)
  } catch {}
}

// ── Chat sender ───────────────────────────────────────────────────────────────

export interface SendChatParams {
  text:      string
  messages:  Msg[]
  sessionId: string | null
  onMessages: (msgs: Msg[]) => void
  onSession:  (id: string) => void
}

export interface ChatResponse {
  reply?:      string
  refs?:       Array<{ id: string; name: string; date?: string }>
  action?:     ChatAction
  error?:      string
  session_id?: string
}

/** POST /api/chat and return parsed response. Throws on network error. */
export async function sendChatMessage(params: SendChatParams): Promise<ChatResponse> {
  const { text, messages, sessionId } = params
  const chatMessages = messages
    .filter((m): m is Msg & { role: 'user' | 'assistant' } =>
      m.role === 'user' || m.role === 'assistant')
    .map(m => ({ role: m.role, text: m.text }))
  const body = buildChatRequestBody({ text, messages: chatMessages, sessionId })
  const res = await fetch('/api/chat', {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify(body),
  })
  return res.json() as Promise<ChatResponse>
}
