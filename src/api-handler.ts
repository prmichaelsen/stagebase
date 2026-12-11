// API handler for /api/* routes — runs in Cloudflare Workers edge runtime.
// Routes: health, events, venues, series, categories, chat, ICS, gcal link, feedback

import {
  listEvents, getEvent, listVenues, listSeries, categoryCounts,
  listEventsForChat, listSeriesForChat,
} from './utils/db'
import { parseChatResponse } from './utils/parse-chat-response'
import { sanitizeHistory } from './utils/chat-history'
import type { HistoryTurn } from './utils/chat-history'

const GATEWAY_BASE = 'https://gateway.reflecttech.ai'
const AI_MODEL = 'claude-haiku-5-5'

// Cost constants (Haiku 5.5 per 1M tokens)
const COST_PER_INPUT_MTOK  = 0.10
const COST_PER_OUTPUT_MTOK = 0.50
const DEFAULT_MONTHLY_CAP  = 50.0
const SESSION_CAP          = 1.0

// KV key prefixes
const KV_MONTHLY_COST    = 'chat:monthly_cost'
const KV_SESSION_PREFIX  = 'chat:session:'
const KV_RATELIMIT_PREFIX = 'chat:rl:'

// ── Helpers ───────────────────────────────────────────────────────────────────

function json(data: unknown, status = 200, extraHeaders?: Headers): Response {
  const h = new Headers(extraHeaders)
  h.set('Content-Type', 'application/json')
  return new Response(JSON.stringify(data), { status, headers: h })
}

function err(message: string, status: number): Response {
  return json({ error: message }, status)
}

function monthKey(): string {
  return new Date().toISOString().slice(0, 7)
}

async function getMonthlyCost(kv: KVNamespace): Promise<number> {
  const val = await kv.get(`${KV_MONTHLY_COST}:${monthKey()}`)
  return val ? parseFloat(val) : 0
}

async function addMonthlyCost(kv: KVNamespace, amount: number): Promise<void> {
  const key = `${KV_MONTHLY_COST}:${monthKey()}`
  const current = await getMonthlyCost(kv)
  await kv.put(key, String(current + amount), { expirationTtl: 60 * 24 * 3600 })
}

async function getSessionCost(kv: KVNamespace, sid: string): Promise<number> {
  const val = await kv.get(`${KV_SESSION_PREFIX}${sid}`)
  return val ? parseFloat(val) : 0
}

async function addSessionCost(kv: KVNamespace, sid: string, amount: number): Promise<void> {
  const key = `${KV_SESSION_PREFIX}${sid}`
  const current = await getSessionCost(kv, sid)
  await kv.put(key, String(current + amount), { expirationTtl: 30 * 24 * 3600 })
}

async function isRateLimited(kv: KVNamespace, ip: string): Promise<boolean> {
  const key = `${KV_RATELIMIT_PREFIX}${ip}`
  const val = await kv.get(key)
  const count = val ? parseInt(val, 10) : 0
  if (count >= 10) return true
  await kv.put(key, String(count + 1), { expirationTtl: 600 })
  return false
}

function extractSessionId(cookieHeader: string | null, bodyId?: string): string | null {
  if (cookieHeader) {
    const m = cookieHeader.match(/(?:^|;\s*)sb_session=([^;]+)/)
    if (m) return m[1]
  }
  return bodyId ?? null
}

function generateSessionId(): string {
  const arr = new Uint8Array(16)
  crypto.getRandomValues(arr)
  return Array.from(arr, b => b.toString(16).padStart(2, '0')).join('')
}

function sessionCookie(id: string, secure: boolean): string {
  return [
    `sb_session=${id}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=2592000',
    secure ? 'Secure' : '',
  ].filter(Boolean).join('; ')
}

// ── Gateway ───────────────────────────────────────────────────────────────────

type GatewayResponse = {
  content?:    Array<{ type: string; text?: string }>
  usage?:      { input_tokens?: number; output_tokens?: number }
  stop_reason?: string
}

interface GatewayResult {
  text: string; inputTokens: number; outputTokens: number
  costUsd: number; stopReason: string | null
}

async function callGateway(
  token: string, systemPrompt: string, userMessage: string,
  maxTokens = 512, prior: HistoryTurn[] = [],
): Promise<GatewayResult> {
  const messages = [
    ...prior.map(t => ({ role: t.role, content: t.content })),
    { role: 'user' as const, content: userMessage },
  ]
  const res = await fetch(`${GATEWAY_BASE}/v1/messages`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({ model: AI_MODEL, max_tokens: maxTokens, system: systemPrompt, messages }),
  })
  if (!res.ok) {
    const e = await res.text().catch(() => '')
    throw new Error(`gateway ${res.status}: ${e.slice(0, 200)}`)
  }
  const body: GatewayResponse = await res.json()
  const textBlock = body.content?.find(b => b.type === 'text')
  if (!textBlock?.text) throw new Error(`gateway no text; stop=${body.stop_reason}`)
  const inputTokens  = body.usage?.input_tokens  ?? 0
  const outputTokens = body.usage?.output_tokens ?? 0
  const costUsd      = (inputTokens / 1_000_000) * COST_PER_INPUT_MTOK +
                       (outputTokens / 1_000_000) * COST_PER_OUTPUT_MTOK
  return { text: textBlock.text, inputTokens, outputTokens, costUsd, stopReason: body.stop_reason ?? null }
}

// ── Chat handler ──────────────────────────────────────────────────────────────

async function handleChat(request: Request, env: Env, _ctx: ExecutionContext): Promise<Response> {
  if (!env.GATEWAY_TOKEN || env.CHAT_ENABLED !== '1') {
    return json({ error: 'Chat is not yet available.', available: false }, 503)
  }
  if (request.method !== 'POST') return err('Method not allowed', 405)

  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown'
  const cookieHeader = request.headers.get('Cookie')
  const isSecure = new URL(request.url).protocol === 'https:'

  let body: { message?: string; session_id?: string; is_first_message?: boolean; history?: unknown }
  try { body = await request.json() } catch { return err('Invalid JSON', 400) }

  const message = (body.message ?? '').trim()
  if (!message || message.length > 500) return err('Message must be 1–500 characters.', 400)

  if (await isRateLimited(env.KV, ip)) {
    return json({ error: "You've sent a lot of messages recently. Try again in a few minutes.", rate_limited: true }, 429)
  }

  let sessionId = extractSessionId(cookieHeader, body.session_id)
  let isNewSession = false
  if (!sessionId) { sessionId = generateSessionId(); isNewSession = true }

  const monthlyCapUsd = parseFloat(env.MONTHLY_SPEND_CAP_USD ?? String(DEFAULT_MONTHLY_CAP))
  const monthlyCost   = await getMonthlyCost(env.KV)
  if (monthlyCost >= monthlyCapUsd) {
    return json({ reply: "The chat is resting until next month — the monthly budget has been reached. Browse the listings!", session_id: sessionId, capped: true })
  }

  const sessionCostSoFar = await getSessionCost(env.KV, sessionId)
  if (sessionCostSoFar >= SESSION_CAP) {
    return json({ reply: "This session has used its share of the AI budget. Browse the listings to find what you're after!", session_id: sessionId, session_capped: true })
  }

  // Load upcoming events + active series for context
  const [events, series] = await Promise.all([
    listEventsForChat(env.DB),
    listSeriesForChat(env.DB),
  ])

  const today = new Date().toISOString().slice(0, 10)
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

  const eventLines = events.map(e => {
    const dayOfWeek = dayNames[new Date(e.date + 'T12:00:00').getDay()]
    const time = e.start_time ? ` at ${e.start_time}` : ''
    const tags = e.tags.length ? ` [${e.tags.join(', ')}]` : ''
    return `[${e.category.toUpperCase()}] ${e.name} — ${e.venue_name}, ${e.venue_city}\n  ID: ${e.id}\n  Date: ${e.date} (${dayOfWeek})${time}  Status: ${e.status}${tags}`
  }).join('\n\n')

  const seriesLines = series.map(s => {
    const rrule = s.rrule ? ` (${s.rrule})` : ''
    const time = s.start_time ? ` at ${s.start_time}` : ''
    return `[${s.category.toUpperCase()}] ${s.name}${rrule}${time} @ ${s.venue_name}, ${s.venue_city}`
  }).join('\n')

  const systemPrompt = `You are the Stagebase assistant — a helpful guide for finding open mics, comedy mics, blues jams, and music events around the Phoenix metro (the Valley). Answer questions using ONLY the data below. Never invent events or venues not in the list.

Today's date: ${today}

UPCOMING EVENTS (next 14 days):
${eventLines || '(none loaded)'}

RECURRING SERIES (weekly schedule):
${seriesLines || '(none loaded)'}

Respond with valid JSON only — no markdown, no prose outside the JSON object:
{"text":"<your answer>","refs":[{"id":"<event id>","name":"<event name>","date":"<YYYY-MM-DD>"}]}

Rules:
- Use the event ID exactly as shown above.
- Include a ref for every event you explicitly name.
- If nothing matches, say so in text and return "refs":[].
- Keep answers concise (2–4 sentences). Be direct and helpful.`

  const prior = sanitizeHistory(body.history)
  let gatewayResult: GatewayResult
  try {
    gatewayResult = await callGateway(env.GATEWAY_TOKEN, systemPrompt, message, 1500, prior)
  } catch (e) {
    console.error('[chat] gateway failed:', e)
    return json({ error: 'Chat temporarily unavailable. Try again shortly.', retry: true }, 503)
  }

  if (gatewayResult.stopReason === 'max_tokens') {
    console.warn('[chat] hit max_tokens — may be truncated; attempting salvage')
  }

  const validIds = new Set(events.map(e => e.id))
  const { reply, refs } = parseChatResponse(gatewayResult.text, validIds)

  console.log(JSON.stringify({
    event: 'chat_message', session_id: sessionId,
    ip_prefix: ip.split('.').slice(0, 3).join('.'),
    input_tokens: gatewayResult.inputTokens, output_tokens: gatewayResult.outputTokens,
    cost_usd: gatewayResult.costUsd, stop_reason: gatewayResult.stopReason,
    monthly_total: monthlyCost + gatewayResult.costUsd,
  }))

  await Promise.all([
    addMonthlyCost(env.KV, gatewayResult.costUsd),
    addSessionCost(env.KV, sessionId, gatewayResult.costUsd),
  ])

  const responseHeaders = new Headers()
  if (isNewSession) responseHeaders.set('Set-Cookie', sessionCookie(sessionId, isSecure))

  return json({
    reply, refs, session_id: sessionId,
    cost_usd: gatewayResult.costUsd,
    input_tokens: gatewayResult.inputTokens,
    output_tokens: gatewayResult.outputTokens,
  }, 200, responseHeaders)
}

// ── ICS generator ─────────────────────────────────────────────────────────────

function buildIcs(event: {
  name: string; date: string; start_time: string | null; end_time: string | null
  venue_name?: string; venue_address?: string | null
  series_description?: string | null
}): string {
  const uid = `${event.date}-${event.name.replace(/\s+/g, '-').toLowerCase()}@stagebase.app`
  const dtstart = event.start_time
    ? `${event.date.replace(/-/g, '')}T${event.start_time.replace(':', '')}00`
    : event.date.replace(/-/g, '')
  const dtend = event.end_time
    ? `${event.date.replace(/-/g, '')}T${event.end_time.replace(':', '')}00`
    : dtstart
  const location = [event.venue_name, event.venue_address].filter(Boolean).join(', ')
  const description = event.series_description ?? ''

  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Stagebase//EN', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTART:${dtstart}`,
    `DTEND:${dtend}`,
    `SUMMARY:${event.name}`,
    location ? `LOCATION:${location}` : '',
    description ? `DESCRIPTION:${description}` : '',
    'END:VEVENT',
    'END:VCALENDAR',
  ].filter(l => l !== '').join('\r\n')
}

// ── Route dispatcher ──────────────────────────────────────────────────────────

export async function handleApi(
  request: Request, url: URL, env: Env, ctx: ExecutionContext,
): Promise<Response> {
  const path = url.pathname

  // GET /api/health
  if (path === '/api/health' && request.method === 'GET') {
    try {
      await env.DB.prepare('SELECT 1').first()
      return json({ ok: true, db: 'ok' })
    } catch { return json({ ok: false, db: 'down' }, 503) }
  }

  // GET /api/events
  if (path === '/api/events' && request.method === 'GET') {
    const category  = url.searchParams.get('category') ?? undefined
    const date      = url.searchParams.get('date') ?? undefined
    const date_from = url.searchParams.get('date_from') ?? undefined
    const date_to   = url.searchParams.get('date_to') ?? undefined
    const venue_id  = url.searchParams.get('venue_id') ?? undefined
    const q         = url.searchParams.get('q') ?? undefined
    const lim       = url.searchParams.get('limit')
    const limit     = lim ? parseInt(lim, 10) : 100
    try {
      const events = await listEvents(env.DB, { category, date, date_from, date_to, venue_id, q, limit })
      return json(events)
    } catch (e) { console.error('[api/events]', e); return err('Internal error', 500) }
  }

  // GET /api/events/:id
  const eventMatch = path.match(/^\/api\/events\/([^/]+)$/)
  if (eventMatch && request.method === 'GET') {
    try {
      const event = await getEvent(env.DB, eventMatch[1])
      if (!event) return err('Not found', 404)
      return json(event)
    } catch (e) { console.error('[api/events/:id]', e); return err('Internal error', 500) }
  }

  // GET /api/events/:id/ics
  const icsMatch = path.match(/^\/api\/events\/([^/]+)\/ics$/)
  if (icsMatch && request.method === 'GET') {
    try {
      const event = await getEvent(env.DB, icsMatch[1])
      if (!event) return err('Not found', 404)
      const ics = buildIcs(event)
      const filename = `${event.date}-${event.name.replace(/[^a-z0-9]/gi, '-').toLowerCase()}.ics`
      return new Response(ics, {
        headers: {
          'Content-Type': 'text/calendar; charset=utf-8',
          'Content-Disposition': `attachment; filename="${filename}"`,
        },
      })
    } catch (e) { console.error('[api/events/:id/ics]', e); return err('Internal error', 500) }
  }

  // GET /api/events/:id/gcal
  const gcalMatch = path.match(/^\/api\/events\/([^/]+)\/gcal$/)
  if (gcalMatch && request.method === 'GET') {
    try {
      const event = await getEvent(env.DB, gcalMatch[1])
      if (!event) return err('Not found', 404)
      const p = new URLSearchParams({
        action: 'TEMPLATE',
        text: event.name,
        dates: event.start_time
          ? `${event.date.replace(/-/g, '')}T${event.start_time.replace(':', '')}00/${event.date.replace(/-/g, '')}T${(event.end_time ?? event.start_time).replace(':', '')}00`
          : `${event.date.replace(/-/g, '')}/${event.date.replace(/-/g, '')}`,
        details: event.series_description ?? '',
        location: [event.venue_name, event.venue_address].filter(Boolean).join(', '),
      })
      return Response.redirect(`https://calendar.google.com/calendar/event?${p.toString()}`, 302)
    } catch (e) { console.error('[api/events/:id/gcal]', e); return err('Internal error', 500) }
  }

  // GET /api/venues
  if (path === '/api/venues' && request.method === 'GET') {
    try { return json(await listVenues(env.DB)) }
    catch (e) { console.error('[api/venues]', e); return err('Internal error', 500) }
  }

  // GET /api/series
  if (path === '/api/series' && request.method === 'GET') {
    const category = url.searchParams.get('category') ?? undefined
    const venue_id = url.searchParams.get('venue_id') ?? undefined
    try { return json(await listSeries(env.DB, { category, venue_id })) }
    catch (e) { console.error('[api/series]', e); return err('Internal error', 500) }
  }

  // GET /api/categories
  if (path === '/api/categories' && request.method === 'GET') {
    try { return json(await categoryCounts(env.DB)) }
    catch (e) { console.error('[api/categories]', e); return err('Internal error', 500) }
  }

  // POST /api/chat
  if (path === '/api/chat' && request.method === 'POST') {
    return handleChat(request, env, ctx)
  }

  // POST /api/feedback
  if (path === '/api/feedback' && request.method === 'POST') {
    return handleFeedback(request, env)
  }

  return err('Not found', 404)
}

// ── Feedback ──────────────────────────────────────────────────────────────────

const TURNSTILE_VERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'
const KV_FB_RL_PREFIX = 'fb:rl:'

async function isFeedbackRateLimited(kv: KVNamespace, ip: string): Promise<boolean> {
  const key = `${KV_FB_RL_PREFIX}${ip}`
  const val = await kv.get(key)
  const count = val ? parseInt(val, 10) : 0
  if (count >= 5) return true          // 5 submissions per 10 min per IP
  await kv.put(key, String(count + 1), { expirationTtl: 600 })
  return false
}

async function verifyTurnstile(token: string, secret: string, ip: string): Promise<boolean> {
  if (!token || !secret) return false
  const body = new URLSearchParams({ secret, response: token, remoteip: ip })
  try {
    const res = await fetch(TURNSTILE_VERIFY, { method: 'POST', body })
    const data = await res.json() as { success?: boolean }
    return data.success === true
  } catch {
    return false
  }
}

async function handleFeedback(request: Request, env: Env): Promise<Response> {
  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown'

  // Rate limit: 5 per 10 min per IP
  if (await isFeedbackRateLimited(env.KV, ip)) {
    return err('Too many submissions. Please wait a few minutes.', 429)
  }

  let body: {
    kind?: string
    series_id?: string | null
    reasons?: string[]
    body?: string
    source_url?: string | null
    email?: string | null
    turnstile_token?: string
  }
  try {
    body = await request.json()
  } catch {
    return err('Invalid JSON', 400)
  }

  const kind = body.kind
  if (kind !== 'correction' && kind !== 'suggestion') {
    return err('kind must be correction or suggestion', 400)
  }

  // Turnstile verification
  const tsToken  = body.turnstile_token ?? ''
  const tsSecret = env.TURNSTILE_SECRET ?? ''
  if (tsSecret) {
    const ok = await verifyTurnstile(tsToken, tsSecret, ip)
    if (!ok) return err('Challenge verification failed. Please try again.', 403)
  }

  // Sanitise inputs
  const series_id  = body.series_id ?? null
  const reasons    = JSON.stringify(Array.isArray(body.reasons) ? body.reasons.slice(0, 10).map(String) : [])
  const bodyText   = String(body.body ?? '').slice(0, 2000)
  const source_url = body.source_url ? String(body.source_url).slice(0, 500) : null
  const email      = body.email ? String(body.email).slice(0, 254) : null
  const id         = nanoidFeedback()

  try {
    await env.DB.prepare(
      `INSERT INTO feedback (id, kind, series_id, reasons, body, source_url, email)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).bind(id, kind, series_id, reasons, bodyText, source_url, email).run()
    return json({ ok: true, id })
  } catch (e) {
    console.error('[api/feedback] db error', e)
    return err('Internal error', 500)
  }
}

function nanoidFeedback(): string {
  const arr = new Uint8Array(6)
  crypto.getRandomValues(arr)
  return 'fb_' + Array.from(arr, b => b.toString(16).padStart(2, '0')).join('')
}
