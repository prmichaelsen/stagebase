/**
 * Shared utilities for Ask Stagebase conversation history.
 *
 * Used by:
 *  - api-handler.ts (server): sanitizeHistory validates client-sent history
 *  - Chat components (client): buildHistoryForSend, buildChatRequestBody
 *
 * Ported from patrickslist.blog/src/utils/chat-history.ts; adapted for
 * Stagebase (event refs instead of recommendation refs).
 */

export const HISTORY_CAP = 10 // max prior turns to include in each request

// ── Types ─────────────────────────────────────────────────────────────────────

export interface HistoryTurn {
  role: 'user' | 'assistant'
  content: string
}

/** Minimal client-side message shape. */
export interface StoredMessage {
  role: 'user' | 'assistant'
  text: string
  refs?: Array<{ id: string; name: string; date?: string; venue?: string }>
}

// ── Server-side: validate history from request body ───────────────────────────

/**
 * Sanitize a history array received from the client.
 *
 * Rules:
 *  - Input must be an array; non-arrays return []
 *  - Each turn must have role 'user'|'assistant' and a non-empty string content
 *  - Content is capped at 2000 chars per turn
 *  - Result is capped at HISTORY_CAP turns (from the end)
 *  - The resulting sequence must alternate user/assistant, start with 'user'
 */
export function sanitizeHistory(raw: unknown): HistoryTurn[] {
  if (!Array.isArray(raw)) return []

  const turns: HistoryTurn[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const { role, content } = item as Record<string, unknown>
    if (role !== 'user' && role !== 'assistant') continue
    if (typeof content !== 'string') continue
    const trimmed = content.trim()
    if (!trimmed) continue
    turns.push({ role, content: trimmed.slice(0, 2000) })
  }

  // Cap to last N turns, then enforce valid alternating sequence.
  const capped = turns.slice(-HISTORY_CAP)

  const valid: HistoryTurn[] = []
  for (const turn of capped) {
    if (valid.length === 0) {
      if (turn.role === 'user') valid.push(turn)
    } else {
      const lastRole = valid[valid.length - 1].role
      if (turn.role !== lastRole) valid.push(turn)
    }
  }

  return valid
}

// ── Client-side helpers ───────────────────────────────────────────────────────

/**
 * Build the history array from current messages to include in next POST /api/chat.
 */
export function buildHistoryForSend(messages: StoredMessage[]): HistoryTurn[] {
  return messages
    .slice(-HISTORY_CAP)
    .map(m => ({ role: m.role, content: m.text }))
}

export interface ChatRequestBody {
  message:          string
  session_id:       string | null
  is_first_message: boolean
  history:          HistoryTurn[]
}

/**
 * Build the complete body object for POST /api/chat.
 *
 * RULE: every surface that calls POST /api/chat MUST use this function —
 * never hand-roll the body object.
 */
export function buildChatRequestBody(params: {
  text:      string
  messages:  StoredMessage[]
  sessionId: string | null
}): ChatRequestBody {
  return {
    message:          params.text,
    session_id:       params.sessionId,
    is_first_message: params.messages.length === 0,
    history:          buildHistoryForSend(params.messages),
  }
}
