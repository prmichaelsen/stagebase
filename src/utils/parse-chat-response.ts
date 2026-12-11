/**
 * Parsing and salvage logic for the Ask Stagebase chat JSON response.
 *
 * The gateway returns JSON shaped like:
 *   {"text":"<reply>","refs":[{"id":"...","name":"...","date":"..."},…]}
 *
 * When max_tokens truncates the output, JSON is broken. This module handles:
 *   1. Happy path  — JSON.parse succeeds; extract text + validate refs.
 *   2. Salvage     — partial JSON: regex-extract the "text" value.
 *   3. Total miss  — not JSON; return a friendly retry message.
 *
 * Ported from patrickslist.blog; adapted for event refs (id+name+date).
 */

export type EventRef = { id: string; name: string; date?: string }

export type ParseResult = {
  /** The user-visible reply string — never raw JSON. */
  reply: string
  /** Validated event ref chips (empty on salvage/miss). */
  refs: EventRef[]
  /** true when the response was truncated or non-JSON (no chips). */
  salvaged: boolean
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
    const parsed = JSON.parse(cleaned) as { text?: string; refs?: unknown }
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
      return { reply: parsed.text, refs, salvaged: false }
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
