/**
 * Parsing and salvage logic for the Ask Stagebase chat JSON response.
 *
 * The gateway returns JSON shaped like:
 *   {"text":"<reply>","refs":[{"id":"...","name":"...","date":"..."},…]}
 *
 * For signed-in hosts, the response may also include:
 *   {"text":"...","action":{"type":"confirm_skip","series_id":"...","series_name":"...","date":"...","date_label":"..."}}
 *
 * When max_tokens truncates the output, JSON is broken. This module handles:
 *   1. Happy path  — JSON.parse succeeds; extract text + validate refs.
 *   2. Salvage     — partial JSON: regex-extract the "text" value.
 *   3. Total miss  — not JSON; return a friendly retry message.
 *
 * Ported from patrickslist.blog; adapted for event refs (id+name+date).
 */

export type EventRef = { id: string; name: string; date?: string }

/** A host action the AI is proposing. Only confirm_skip for Phase 1. */
export type ChatAction = {
  type: 'confirm_skip'
  series_id: string
  series_name: string
  date: string        // YYYY-MM-DD
  date_label: string  // human-readable, e.g. "Thu Dec 17"
}

export type ParseResult = {
  /** The user-visible reply string — never raw JSON. */
  reply: string
  /** Validated event ref chips (empty on salvage/miss). */
  refs: EventRef[]
  /** true when the response was truncated or non-JSON (no chips). */
  salvaged: boolean
  /** Optional host action to render as a confirm card. */
  action?: ChatAction
}

/**
 * Parse a structured chat response from the AI gateway.
 *
 * @param raw        - raw text from the gateway (may be truncated JSON)
 * @param validIds   - set of valid event IDs for ref validation
 */
export function parseChatResponse(
  raw: string,
  validIds: Set<string>,
): ParseResult {
  const cleaned = raw.trim()
    .replace(/^```(?:json)?\n?/, '')
    .replace(/\n?```$/, '')
    .trim()

  // ── Happy path: well-formed JSON ──────────────────────────────────────────
  try {
    const parsed = JSON.parse(cleaned) as {
      text?: string; refs?: unknown; action?: unknown
    }
    if (typeof parsed.text === 'string') {
      const refs: EventRef[] = (
        Array.isArray(parsed.refs) ? (parsed.refs as EventRef[]) : []
      ).filter(
        r =>
          r &&
          typeof r.id === 'string' &&
          typeof r.name === 'string' &&
          validIds.has(r.id),
      )

      // Extract host action if present and well-formed
      let action: ChatAction | undefined
      if (
        parsed.action &&
        typeof parsed.action === 'object' &&
        (parsed.action as Record<string, unknown>).type === 'confirm_skip'
      ) {
        const a = parsed.action as Record<string, unknown>
        if (
          typeof a.series_id === 'string' &&
          typeof a.series_name === 'string' &&
          typeof a.date === 'string' &&
          typeof a.date_label === 'string'
        ) {
          action = {
            type: 'confirm_skip',
            series_id: a.series_id as string,
            series_name: a.series_name as string,
            date: a.date as string,
            date_label: a.date_label as string,
          }
        }
      }

      return { reply: parsed.text, refs, salvaged: false, action }
    }
  } catch {
    // Fall through to salvage.
  }

  // ── Partial-JSON salvage ──────────────────────────────────────────────────
  const m = cleaned.match(/"text"\s*:\s*"((?:[^"\\]|\\.)*)"/)
  if (m) {
    let salvaged = m[1]
    try {
      salvaged = JSON.parse(`"${m[1]}"`) as string
    } catch {
      /* use as-is on decode failure */
    }
    return { reply: salvaged, refs: [], salvaged: true }
  }

  // ── Total miss ────────────────────────────────────────────────────────────
  return {
    reply: "Sorry, I had trouble with that one — try asking again.",
    refs: [],
    salvaged: true,
  }
}
