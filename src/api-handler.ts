// API handler for /api/* routes — runs in Cloudflare Workers edge runtime.
// Routes: health, events, venues, series, categories, chat, ICS, gcal link,
//         feedback, reminders, notify-change, admin/bsky-test-post,
//         weblab/features, drive-times

import {
  listEvents, getEvent, listVenues, listSeries, categoryCounts,
  listEventsForChat, listSeriesForChat,
} from './utils/db'
import { todayPhoenix } from './utils/event-generator'
import { runBskyDailyPost } from './cron-handler'
import { parseChatResponse } from './utils/parse-chat-response'
import { resolveChatRefs } from './utils/chat-refs'
import { sanitizeHistory } from './utils/chat-history'
import type { HistoryTurn } from './utils/chat-history'
import { notifyReminderSubscribers } from './lib/reminders'
import { checkNotifySecret } from './lib/notify-auth'
import {
  createSigninToken, redeemSigninToken,
  sessionCookieHeader, SESSION_TTL_S,
  requireHost, hostCanEdit,
  createEmailConfirmToken, redeemEmailConfirmToken,
} from './lib/host-session'
import { generateHostCode } from './lib/host-code'
import {
  sendSigninEmail, sendReviewEmail, sendDecisionEmail,
  sendCheckinEmailConfirm, sendSubmissionConfirmEmail,
} from './lib/host-emails'
import { genId } from './utils/nanoid'
import { loadHostChatContext } from './lib/host-chat'
import { buildIcs, buildGcalUrl } from './lib/calendar'
import {
  forwardFeedbackToReflect,
  forwardSubmissionToReflect,
  type FeedbackForwardRow,
  type ListingSubmissionRow,
} from './lib/feedback-forward'
import { handleWeblabFeatures, getVisitorId } from './lib/weblab-api'
import { evaluateFeature } from './weblab'
import { parseWlCookie } from './lib/wl-cookie'
import { takeRateLimitSlot } from './lib/drive-times-rate-limit'

const GATEWAY_BASE = 'https://gateway.reflecttech.ai'
const AI_MODEL = 'claude-haiku-5-5'

// Cost constants (Haiku 5.5 per 1M tokens)
const COST_PER_INPUT_MTOK  = 0.10
const COST_PER_OUTPUT_MTOK = 0.50
const DEFAULT_MONTHLY_CAP  = 50.0
const SESSION_CAP          = 1.0

// KV key prefixes
const KV_MONTHLY_COST      = 'chat:monthly_cost'
const KV_SESSION_PREFIX    = 'chat:session:'
const KV_RATELIMIT_PREFIX  = 'chat:rl:'
const KV_APIREAD_RL_PREFIX = 'api:rl:'

// Drive-times KV prefixes and limits
const DT_RL_PREFIX     = 'dt:rl:'      // per-IP rate-limit counter
const DT_CACHE_PREFIX  = 'dt:c:'       // per-(origin,venue) result cache
const DT_BUDGET_PREFIX = 'dt:budget:'  // monthly element budget
const DT_RL_LIMIT      = 50            // max requests per 10-min window
const DT_RL_WINDOW_S   = 600           // 10 minutes
const DT_MAX_ELEMENTS  = 90_000        // monthly hard cap (Mapbox free tier is 100k)
const DT_CACHE_TTL_S   = 7 * 86_400   // 7 days
const DT_BUDGET_TTL_S  = 40 * 86_400  // 40 days — outlives any calendar month

// Read-API rate-limit: 120 req/min per IP (generous; stops runaway loops)
const APIREAD_RL_LIMIT    = 120
const APIREAD_RL_WINDOW_S = 60

// Cache-Control value for public read endpoints (data changes at most daily)
const CC_READ = 'public, max-age=60, stale-while-revalidate=300'

// ── Helpers ───────────────────────────────────────────────────────────────────

function json(data: unknown, status = 200, extraHeaders?: Headers): Response {
  const h = new Headers(extraHeaders)
  h.set('Content-Type', 'application/json')
  return new Response(JSON.stringify(data), { status, headers: h })
}

function err(message: string, status: number): Response {
  return json({ error: message }, status)
}

function rateLimitResponse(retryAfterS: number): Response {
  const h = new Headers({
    'Content-Type': 'application/json',
    'Retry-After':  String(retryAfterS),
  })
  return new Response(
    JSON.stringify({ error: 'rate_limited', retry_after: retryAfterS }),
    { status: 429, headers: h },
  )
}

async function isApiReadRateLimited(kv: KVNamespace, ip: string): Promise<boolean> {
  const key = `${KV_APIREAD_RL_PREFIX}${ip}`
  const val = await kv.get(key)
  const count = val ? parseInt(val, 10) : 0
  if (count >= APIREAD_RL_LIMIT) return true
  await kv.put(key, String(count + 1), { expirationTtl: APIREAD_RL_WINDOW_S })
  return false
}

/** Returns a Headers object with public cache-control + CORS for read endpoints. */
function readHeaders(): Headers {
  const h = new Headers()
  h.set('Cache-Control', CC_READ)
  h.set('Access-Control-Allow-Origin', '*')
  return h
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

  // Load host session (null for anonymous visitors)
  const host = await requireHost(request, env.DB)

  // Load upcoming events + active series for context (and host series if signed in)
  const [events, series, hostSeries] = await Promise.all([
    listEventsForChat(env.DB),
    listSeriesForChat(env.DB),
    host ? loadHostChatContext(host.id, env.DB) : Promise.resolve(null),
  ])

  const today = todayPhoenix()
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

  const eventLines = events.map(e => {
    const dayOfWeek = dayNames[new Date(e.date + 'T12:00:00Z').getUTCDay()]
    const time = e.start_time ? ` at ${e.start_time}` : ''
    const tags = e.tags.length ? ` [${e.tags.join(', ')}]` : ''
    return `[${e.category.toUpperCase()}] ${e.name} — ${e.venue_name}, ${e.venue_city}\n  ID: ${e.id}\n  Date: ${e.date} (${dayOfWeek})${time}  Status: ${e.status}${tags}`
  }).join('\n\n')

  const seriesLines = series.map(s => {
    const rrule = s.rrule ? ` (${s.rrule})` : ''
    const time = s.start_time ? ` at ${s.start_time}` : ''
    return `[${s.category.toUpperCase()}] ${s.name}${rrule}${time} @ ${s.venue_name}, ${s.venue_city}  ID: ${s.id}`
  }).join('\n')

  // Build host context section (injected only when host is signed in)
  let hostSection = ''
  if (host && hostSeries && hostSeries.length > 0) {
    const seriesJson = JSON.stringify(hostSeries, null, 2)
    hostSection = `

SIGNED-IN HOST: ${host.name}
YOUR MICS (approved series you manage):
${seriesJson}

HOST ACTIONS you may propose (only when the host asks to do something):
- Skip a future occurrence: respond with an "action" field alongside your text.
  Action format: {"type":"confirm_skip","series_id":"<id>","series_name":"<name>","date":"<YYYY-MM-DD>","date_label":"<e.g. Thu Dec 17>"}
  Rules for skip actions:
  * Only use a series_id from YOUR MICS above.
  * "next" or "the next one" resolves to next_date in the series data above.
  * If next_date is null, all upcoming dates are already skipped — tell the host.
  * If the request matches multiple mics, ask which one before proposing an action.
  * If the series is not in YOUR MICS, say you can't skip a mic you don't manage.
  * Only propose one action per message.

When the host asks about their own mics, use YOUR MICS above. For general
listener questions, use the UPCOMING EVENTS and RECURRING SERIES sections.`
  }

  const systemPrompt = `You are the Stagebase assistant — a helpful guide for finding open mics, comedy mics, blues jams, and music events around the Phoenix metro (the Valley). Answer questions using ONLY the data below. Never invent events or venues not in the list.

Today's date: ${today}

UPCOMING EVENTS (next 14 days):
${eventLines || '(none loaded)'}

RECURRING SERIES (weekly schedule):
${seriesLines || '(none loaded)'}${hostSection}

Respond with valid JSON only — no markdown, no prose outside the JSON object:
{"text":"<your answer>","refs":[{"id":"<event id>","name":"<event name>","date":"<YYYY-MM-DD>"}]}

When proposing a host action, include an "action" field alongside text and refs:
{"text":"<confirm question>","refs":[],"action":{"type":"confirm_skip",...}}

Rules:
- Use the ID exactly as shown above. For a mic in UPCOMING EVENTS use its event ID; for a recurring series with no upcoming event, use the series ID.
- When you name a mic in text, write its name exactly as listed (e.g. "Fatso's Pizza Open Mic", not just "Fatso's Pizza").
- Include a ref for every mic you name or point to, one per mic.
- If nothing matches, say so in text and return "refs":[].
- Keep answers concise (2–4 sentences). Be direct and helpful.
- Never include an "action" field unless the host explicitly asked to do something.`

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

  const validIds = new Set([...events.map(e => e.id), ...series.map(s => s.id)])
  const { reply, refs, action } = parseChatResponse(gatewayResult.text, validIds)

  // One ref per detail page (series id; never trust model output for routing),
  // venue names from our data, and refs recovered for listings the reply
  // names but the model left out. See utils/chat-refs.ts.
  const refsWithSeriesId = resolveChatRefs(reply, refs, events, series)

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
    reply, refs: refsWithSeriesId, session_id: sessionId,
    // Include action only for authenticated hosts (double-checked: action
    // comes from the AI, but we only trust it when a host is signed in)
    ...(host && action ? { action } : {}),
    cost_usd: gatewayResult.costUsd,
    input_tokens: gatewayResult.inputTokens,
    output_tokens: gatewayResult.outputTokens,
  }, 200, responseHeaders)
}

// ── Route dispatcher ──────────────────────────────────────────────────────────

export async function handleApi(
  request: Request, url: URL, env: Env, ctx: ExecutionContext,
): Promise<Response> {
  const path = url.pathname

  // GET /api/health — not rate-limited (cheap, used by monitors)
  if (path === '/api/health' && request.method === 'GET') {
    try {
      await env.DB.prepare('SELECT 1').first()
      return json({ ok: true, db: 'ok' })
    } catch { return json({ ok: false, db: 'down' }, 503) }
  }

  // OPTIONS preflight for CORS on public read endpoints.
  // /api/host/* is excluded — those are authenticated writes,
  // not part of the public read API.
  if (request.method === 'OPTIONS' && !path.startsWith('/api/host/')) {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin':  '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age':       '86400',
      },
    })
  }

  // Per-IP rate limit on all public GET read routes.
  // Excludes /api/health (above), /api/host/* (authenticated), and
  // /api/unsubscribe (one-time token; benign).
  // Generous: 120 req/min lets a scripting agent fetch all listings
  // without hitting the limit.
  if (
    request.method === 'GET' &&
    !path.startsWith('/api/host/') &&
    path !== '/api/unsubscribe'
  ) {
    const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown'
    if (await isApiReadRateLimited(env.KV, ip)) {
      console.log(JSON.stringify({
        event:   'api_read_rate_limited_429',
        path,
        ip,
      }))
      return rateLimitResponse(APIREAD_RL_WINDOW_S)
    }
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
    const includeSkipped = url.searchParams.get('include_skipped') === '1'
    try {
      const events = await listEvents(env.DB, { category, date, date_from, date_to, venue_id, q, limit, includeSkipped })
      return json(events, 200, readHeaders())
    } catch (e) { console.error('[api/events]', e); return err('Internal error', 500) }
  }

  // GET /api/events/:id
  const eventMatch = path.match(/^\/api\/events\/([^/]+)$/)
  if (eventMatch && request.method === 'GET') {
    try {
      const event = await getEvent(env.DB, eventMatch[1])
      if (!event) return err('Not found', 404)
      return json(event, 200, readHeaders())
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
          // ICS files are calendar-specific; short cache is fine
          'Cache-Control': 'public, max-age=300, stale-while-revalidate=3600',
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
      return Response.redirect(buildGcalUrl(event), 302)
    } catch (e) { console.error('[api/events/:id/gcal]', e); return err('Internal error', 500) }
  }

  // GET /api/venues
  if (path === '/api/venues' && request.method === 'GET') {
    try { return json(await listVenues(env.DB), 200, readHeaders()) }
    catch (e) { console.error('[api/venues]', e); return err('Internal error', 500) }
  }

  // GET /api/series
  if (path === '/api/series' && request.method === 'GET') {
    const category = url.searchParams.get('category') ?? undefined
    const venue_id = url.searchParams.get('venue_id') ?? undefined
    try { return json(await listSeries(env.DB, { category, venue_id }), 200, readHeaders()) }
    catch (e) { console.error('[api/series]', e); return err('Internal error', 500) }
  }

  // GET /api/categories
  if (path === '/api/categories' && request.method === 'GET') {
    try { return json(await categoryCounts(env.DB), 200, readHeaders()) }
    catch (e) { console.error('[api/categories]', e); return err('Internal error', 500) }
  }

  // POST /api/chat
  if (path === '/api/chat' && request.method === 'POST') {
    return handleChat(request, env, ctx)
  }

  // POST /api/feedback
  if (path === '/api/feedback' && request.method === 'POST') {
    return handleFeedback(request, env, ctx)
  }

  // POST /api/reminders
  if (path === '/api/reminders' && request.method === 'POST') {
    return handleReminder(request, env)
  }

  // GET /api/unsubscribe?token=...
  if (path === '/api/unsubscribe' && request.method === 'GET') {
    return handleUnsubscribe(url, env)
  }

  // GET /api/occurrence-report?tok=TOKEN&a=happened|didnt|didntgo
  // Records the subscriber's answer and redirects to the response page.
  if (path === '/api/occurrence-report' && request.method === 'GET') {
    return handleOccurrenceReportGet(url, env)
  }

  // POST /api/occurrence-report — submit additional detail (notes, reason)
  // after the initial answer has been recorded.
  if (path === '/api/occurrence-report' && request.method === 'POST') {
    return handleOccurrenceReportPost(request, env)
  }

  // POST /api/notify-change — called by scripts/listings.mjs on status/time changes
  if (path === '/api/notify-change' && request.method === 'POST') {
    return handleNotifyChange(request, env)
  }

  // POST /api/admin/bsky-test-post — trigger a Bluesky post manually for testing.
  // Requires NOTIFY_SECRET (refused when the Worker has none). Optional body:
  // { "date": "YYYY-MM-DD" }.
  // Returns { postUri } on success, { skipped } when no events, { error } on fail.
  if (path === '/api/admin/bsky-test-post' && request.method === 'POST') {
    const auth = checkNotifySecret(env.NOTIFY_SECRET, request.headers.get('Authorization'))
    if (!auth.ok) return err(auth.message, auth.status)
    let forceDate: string | undefined
    try {
      const body = await request.json() as { date?: string }
      if (body.date && /^\d{4}-\d{2}-\d{2}$/.test(body.date)) forceDate = body.date
    } catch { /* no body — use today */ }
    const result = await runBskyDailyPost(env, forceDate)
    return json(result)
  }

  // POST /api/roundup-subscribe — subscribe to weekly email roundup
  if (path === '/api/roundup-subscribe' && request.method === 'POST') {
    return handleRoundupSubscribe(request, env)
  }

  // ── Host routes ───────────────────────────────────────────────────────────

  // POST /api/host/signup
  if (path === '/api/host/signup' && request.method === 'POST') {
    return handleHostSignup(request, env)
  }

  // GET /api/host/signin/:token
  const signinMatch = path.match(/^\/api\/host\/signin\/([^/]+)$/)
  if (signinMatch && request.method === 'GET') {
    return handleHostSignin(signinMatch[1], env)
  }

  // POST /api/host/claim/:id/submit
  const claimSubmitMatch = path.match(/^\/api\/host\/claim\/([^/]+)\/submit$/)
  if (claimSubmitMatch && request.method === 'POST') {
    return handleClaimSubmit(claimSubmitMatch[1], request, env)
  }

  // GET /api/host/claim/:id/approve/:token
  const claimApproveMatch = path.match(/^\/api\/host\/claim\/([^/]+)\/approve\/([^/]+)$/)
  if (claimApproveMatch && request.method === 'GET') {
    return handleClaimDecide(claimApproveMatch[1], claimApproveMatch[2], 'approve', env)
  }

  // GET /api/host/claim/:id/reject/:token
  const claimRejectMatch = path.match(/^\/api\/host\/claim\/([^/]+)\/reject\/([^/]+)$/)
  if (claimRejectMatch && request.method === 'GET') {
    return handleClaimDecide(claimRejectMatch[1], claimRejectMatch[2], 'reject', env)
  }

  // POST /api/host/venue-email — trigger venue-email verification
  if (path === '/api/host/venue-email' && request.method === 'POST') {
    return handleVenueEmail(request, env)
  }

  // POST /api/describe-listing — AI-extract structured fields from free-form description
  if (path === '/api/describe-listing' && request.method === 'POST') {
    return handleDescribeListing(request, env)
  }

  // POST /api/list-mic — submit a new host listing (pending approval)
  if (path === '/api/list-mic' && request.method === 'POST') {
    return handleListMic(request, env, ctx)
  }

  // GET /api/host/me — return the authenticated host's profile
  if (path === '/api/host/me' && request.method === 'GET') {
    return handleHostMe(request, env)
  }

  // GET /api/host/series — return all series for the authenticated host
  if (path === '/api/host/series' && request.method === 'GET') {
    return handleHostSeries(request, env)
  }

  // POST /api/host/me/reach — update contact preferences
  if (path === '/api/host/me/reach' && request.method === 'POST') {
    return handleHostReach(request, env)
  }

  // GET /api/host/confirm-checkin-email?token=... — confirm a pending check-in email
  if (path === '/api/host/confirm-checkin-email' && request.method === 'GET') {
    return handleConfirmCheckinEmail(url, env)
  }

  // GET /api/host/checkin?token=... — load check-in token data
  if (path === '/api/host/checkin' && request.method === 'GET') {
    return handleGetCheckin(url, env)
  }

  // POST /api/host/checkin — submit a host check-in response
  if (path === '/api/host/checkin' && request.method === 'POST') {
    return handlePostCheckin(request, env)
  }

  // POST /api/host/:seriesId/schedule — authenticated save schedule rule
  const hostScheduleMatch = path.match(/^\/api\/host\/([^/]+)\/schedule$/)
  if (hostScheduleMatch && request.method === 'POST') {
    return handleHostSaveSchedule(hostScheduleMatch[1], request, env)
  }

  // POST /api/host/:seriesId/skip-dates — authenticated skip one occurrence
  const hostSkipMatch = path.match(/^\/api\/host\/([^/]+)\/skip-dates$/)
  if (hostSkipMatch && request.method === 'POST') {
    return handleHostSkipDate(hostSkipMatch[1], request, env)
  }

  // DELETE /api/host/:seriesId/skip-dates/:date — authenticated un-skip one occurrence
  const hostUnskipMatch = path.match(/^\/api\/host\/([^/]+)\/skip-dates\/([^/]+)$/)
  if (hostUnskipMatch && request.method === 'DELETE') {
    return handleHostUnskipDate(hostUnskipMatch[1], hostUnskipMatch[2], request, env)
  }

  // POST /api/host/:seriesId/end — authenticated end series permanently
  const hostEndMatch = path.match(/^\/api\/host\/([^/]+)\/end$/)
  if (hostEndMatch && request.method === 'POST') {
    return handleHostEndSeries(hostEndMatch[1], request, env)
  }

  // GET /api/weblab/features — visitor feature bundle (sets sb_vid cookie)
  if (path === '/api/weblab/features' && request.method === 'GET') {
    return handleWeblabFeatures(request, env, ctx)
  }

  // POST /api/drive-times — Mapbox Matrix drive times (proxied server-side)
  if (path === '/api/drive-times' && request.method === 'POST') {
    return handleDriveTimes(request, env)
  }

  return err('Not found', 404)
}

// ── Drive times (Mapbox Matrix proxy) ────────────────────────────────────────

interface DriveTimesRequest { olat: number; olng: number; venueIds: string[] }
interface DriveTimesResult  { id: string; minutes: number; miles?: number }

/** Parse a KV cache value that may be the old plain-number format or the new JSON format. */
function parseDtCache(raw: string): { minutes: number; miles?: number } {
  if (raw.startsWith('{')) {
    try { return JSON.parse(raw) as { minutes: number; miles?: number } }
    catch {}
  }
  return { minutes: parseInt(raw, 10) }
}

function dtMonth(): string { return new Date().toISOString().slice(0, 7) }
function r3(n: number): number { return Math.round(n * 1000) / 1000 }
function dtCacheKey(oLat: number, oLng: number, venueId: string): string {
  return `${DT_CACHE_PREFIX}${r3(oLat)},${r3(oLng)}:${venueId}`
}

/**
 * POST /api/drive-times
 *
 * Body: { olat, olng, venueIds: string[] }  (max 24 venue IDs)
 *
 * Venue coordinates are looked up from D1 — client-supplied coordinates
 * are never trusted. Protections:
 *   1. Weblab gate: stagebase-distance must be T1.
 *   2. Per-IP rate limit: 50 Mapbox-calling req per fixed 10-min window
 *      (KV counter keyed by window). Fully server-cached requests are free.
 *   3. Server-side KV cache: 7-day TTL per (origin ±0.001°, venue).
 *   4. Monthly element budget: hard-stops Mapbox calls at 90k elements/month.
 *
 * The gate honors the sb_wl override cookie (?wl=stagebase-distance:T1),
 * the same override the client hook reads, so a visitor who opts in via
 * ?wl= gets driving distance rather than an empty card. The gate is a
 * quota measure, not a security boundary; protections 2–4 are the actual
 * quota guards and apply to override visitors too.
 *
 * On any error the client shows no distance row (no straight-line fallback).
 */
async function handleDriveTimes(request: Request, env: Env): Promise<Response> {
  const token = env.MAPBOX_PUBLIC_TOKEN
  if (!token) return json({ error: 'drive_times_unavailable' }, 503)

  // 1. Weblab gate ────────────────────────────────────────────────────────
  const cookie = request.headers.get('Cookie')
  if (parseWlCookie(cookie)['stagebase-distance'] !== 'T1') {
    const sbVid = getVisitorId(cookie)
    const weblabResult = await evaluateFeature(env.DB, 'stagebase-distance', { userId: sbVid })
    if (weblabResult.treatment !== 'T1') {
      return json({ error: 'drive_times_unavailable' }, 403)
    }
  }

  // 2. Per-IP rate limit: applied in step 6, only when Mapbox will be called.

  // 3. Parse body ─────────────────────────────────────────────────────────
  let body: DriveTimesRequest
  try { body = await request.json() as DriveTimesRequest }
  catch { return err('Invalid JSON', 400) }

  const { olat, olng, venueIds } = body
  if (
    typeof olat !== 'number' || typeof olng !== 'number' ||
    !Array.isArray(venueIds) || venueIds.length === 0 || venueIds.length > 24
  ) {
    return err('Bad request: olat, olng required; venueIds 1-24 items', 400)
  }

  if (venueIds.length < 2) {
    // Mapbox Matrix requires ≥2 elements (1 source × ≥2 destinations).
    return json({ results: [] })
  }

  // 4. Look up venue coordinates from D1 ─────────────────────────────────
  const placeholders = venueIds.map(() => '?').join(',')
  let venueRows: Array<{ id: string; lat: number | null; lng: number | null }>
  try {
    const r = await env.DB.prepare(
      `SELECT id, lat, lng FROM venues WHERE id IN (${placeholders})`
    ).bind(...venueIds).all<{ id: string; lat: number | null; lng: number | null }>()
    venueRows = r.results
  } catch {
    return json({ error: 'drive_times_unavailable' }, 503)
  }

  const coordMap = new Map<string, { lat: number; lng: number }>()
  for (const row of venueRows) {
    if (row.lat != null && row.lng != null) coordMap.set(row.id, { lat: row.lat, lng: row.lng })
  }

  // 5. Server-side KV cache ───────────────────────────────────────────────
  const cachedResults: DriveTimesResult[] = []
  const uncachedIds: string[] = []
  await Promise.all(venueIds.map(async (id) => {
    if (!coordMap.has(id)) return  // no coords in DB — skip
    const hit = await env.KV.get(dtCacheKey(olat, olng, id))
    if (hit !== null) {
      const parsed = parseDtCache(hit)
      cachedResults.push({ id, ...parsed })
    } else uncachedIds.push(id)
  }))

  // Filter to IDs with known coordinates
  const toFetch = uncachedIds.filter(id => coordMap.has(id))
  if (toFetch.length < 2) {
    // Not enough uncached + coordinated venues to call Mapbox
    return json({ results: cachedResults })
  }

  // 6. Per-IP rate limit, fixed 10-min windows ───────────────────────────
  // Counted only here: a request answered fully from the server cache
  // returned above and never uses a slot.
  const allowed = await takeRateLimitSlot(env.KV, {
    prefix: DT_RL_PREFIX,
    ip: request.headers.get('CF-Connecting-IP') ?? 'unknown',
    limit: DT_RL_LIMIT,
    windowSec: DT_RL_WINDOW_S,
    nowSec: Math.floor(Date.now() / 1000),
  })
  if (!allowed) return json({ error: 'drive_times_unavailable' }, 429)

  // 6b. Monthly element budget ────────────────────────────────────────────
  const budgetKey = `${DT_BUDGET_PREFIX}${dtMonth()}`
  const budgetVal = await env.KV.get(budgetKey)
  const usedElements = budgetVal ? parseInt(budgetVal, 10) : 0
  if (usedElements + toFetch.length > DT_MAX_ELEMENTS) {
    // Budget exhausted for this month — return cached results only
    console.log(JSON.stringify({ event: 'mapbox_budget_exhausted', used: usedElements }))
    return json({ results: cachedResults })
  }

  // 7. Call Mapbox Matrix ─────────────────────────────────────────────────
  const venues = toFetch.map(id => ({ id, ...coordMap.get(id)! }))
  const coords = [`${olng},${olat}`, ...venues.map(v => `${v.lng},${v.lat}`)].join(';')
  const destIndices = venues.map((_, i) => i + 1).join(';')
  const mapboxUrl =
    `https://api.mapbox.com/directions-matrix/v1/mapbox/driving/${coords}` +
    `?sources=0&destinations=${destIndices}&annotations=duration,distance&access_token=${token}`

  let mapboxRes: Response
  try {
    // pk. token is URL-restricted to stagebase.app — Mapbox checks Referer.
    mapboxRes = await fetch(mapboxUrl, {
      headers: { 'User-Agent': 'stagebase.app/1.0', 'Referer': 'https://stagebase.app/' },
    })
  } catch {
    return json({ results: cachedResults })  // fall back to cached
  }

  if (!mapboxRes.ok) {
    console.log(JSON.stringify({ event: 'mapbox_matrix_error', status: mapboxRes.status }))
    return json({ results: cachedResults })
  }

  interface MapboxMatrixResponse {
    code: string
    durations: Array<Array<number | null>>
    distances?: Array<Array<number | null>>
  }
  let data: MapboxMatrixResponse
  try { data = await mapboxRes.json() as MapboxMatrixResponse }
  catch { return json({ results: cachedResults }) }

  if (data.code !== 'Ok' || !data.durations?.[0]) {
    return json({ results: cachedResults })
  }

  // 8. Store results in KV cache and increment monthly budget ─────────────
  const freshResults: DriveTimesResult[] = []
  const row = data.durations[0]
  const distRow = data.distances?.[0]
  const cacheWrites: Promise<void>[] = []
  for (let i = 0; i < venues.length; i++) {
    const secs = row[i]
    if (secs != null) {
      const minutes = Math.max(1, Math.round(secs / 60))
      // Convert meters → miles, store 2 decimal places
      const distMeters = distRow?.[i]
      const miles = distMeters != null
        ? Math.round(distMeters * 0.000621371 * 100) / 100
        : undefined
      freshResults.push({ id: venues[i].id, minutes, miles })
      cacheWrites.push(
        env.KV.put(dtCacheKey(olat, olng, venues[i].id), JSON.stringify({ minutes, miles }), {
          expirationTtl: DT_CACHE_TTL_S,
        }).catch(() => {})
      )
    }
  }

  await Promise.all([
    // Cache writes
    ...cacheWrites,
    // Increment monthly element budget
    env.KV.put(budgetKey, String(usedElements + venues.length), {
      expirationTtl: DT_BUDGET_TTL_S,
    }).catch(() => {}),
  ])

  return json({ results: [...cachedResults, ...freshResults] })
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

async function handleFeedback(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
): Promise<Response> {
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
  if (kind !== 'correction' && kind !== 'suggestion' && kind !== 'contact') {
    return err('kind must be correction, suggestion, or contact', 400)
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

    // Forward to reflect external inbox in the background — never delays the
    // visitor's response or turns a forward failure into a submission failure.
    const forwardRow: FeedbackForwardRow = {
      id,
      kind,
      series_id,
      reasons,
      body: bodyText,
      has_contact_email: email !== null ? 1 : 0,
      created_at: Math.floor(Date.now() / 1000),
    }
    ctx.waitUntil(forwardFeedbackToReflect(env, forwardRow))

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

// ── Reminders ─────────────────────────────────────────────────────────────────

function nanoid(prefix: string): string {
  const arr = new Uint8Array(8)
  crypto.getRandomValues(arr)
  return prefix + Array.from(arr, b => b.toString(16).padStart(2, '0')).join('')
}

const KV_RM_RL_PREFIX = 'rm:rl:'

async function isReminderRateLimited(kv: KVNamespace, ip: string): Promise<boolean> {
  const key = `${KV_RM_RL_PREFIX}${ip}`
  const val = await kv.get(key)
  const count = val ? parseInt(val, 10) : 0
  if (count >= 10) return true
  await kv.put(key, String(count + 1), { expirationTtl: 3600 })
  return false
}

async function handleReminder(request: Request, env: Env): Promise<Response> {
  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown'
  if (await isReminderRateLimited(env.KV, ip)) {
    return err('Too many requests. Try again later.', 429)
  }

  let body: {
    series_id?: string
    occurrence_date?: string | null
    channel?: string
    lead?: string
    email?: string | null
    phone?: string | null
    tcpa_consent?: boolean
    tcpa_consent_text?: string | null
  }
  try { body = await request.json() } catch { return err('Invalid JSON', 400) }

  const channel = body.channel ?? 'email'
  if (!['email', 'sms', 'both'].includes(channel)) {
    return err('Invalid channel', 400)
  }
  const lead = body.lead ?? '2h'
  if (!['2h', 'morning'].includes(lead)) {
    return err('Invalid lead time', 400)
  }

  const needsEmail = channel === 'email' || channel === 'both'
  const needsPhone = channel === 'sms' || channel === 'both'

  const email = body.email ? String(body.email).slice(0, 254).toLowerCase().trim() : null
  const phone = body.phone ? String(body.phone).replace(/[^\d+]/g, '').slice(0, 20) : null

  if (needsEmail && !email) return err('Email is required', 400)
  if (needsPhone && !env.SMS_FROM_NUMBER) return err('Text reminders are not available yet', 400)
  if (needsPhone && !phone) return err('Phone is required for text reminders', 400)
  if (needsPhone && !body.tcpa_consent) return err('TCPA consent is required for text reminders', 400)
  if (!email && !phone) return err('Email or phone required', 400)

  const seriesId = body.series_id ? String(body.series_id).slice(0, 64) : null
  if (!seriesId) return err('series_id is required', 400)

  // Verify series exists
  const series = await env.DB.prepare('SELECT id FROM series WHERE id = ?').bind(seriesId).first()
  if (!series) return err('Series not found', 404)

  const occurrenceDate = body.occurrence_date ?? null

  // Upsert subscriber: match on email+phone combo
  let subscriberId: string
  const existing = email
    ? await env.DB.prepare('SELECT id FROM subscribers WHERE email = ?').bind(email).first<{ id: string }>()
    : null
  if (existing) {
    subscriberId = existing.id
  } else {
    subscriberId = nanoid('sub_')
    const tcpaConsentText = body.tcpa_consent_text ?? null
    const tcpaAt = needsPhone && body.tcpa_consent ? Math.floor(Date.now() / 1000) : null
    await env.DB.prepare(
      `INSERT INTO subscribers (id, email, phone, tcpa_consent, tcpa_consent_at, tcpa_consent_text)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).bind(
      subscriberId,
      email,
      phone,
      needsPhone && body.tcpa_consent ? 1 : 0,
      tcpaAt,
      tcpaConsentText,
    ).run()
  }

  // If subscriber already has an identical active reminder for this series, skip
  const dupCheck = await env.DB.prepare(
    `SELECT id FROM reminders
     WHERE subscriber_id = ? AND series_id = ? AND channel = ? AND lead = ?
       AND (occurrence_date IS NULL OR occurrence_date = ?)
       AND unsubscribed_at IS NULL`
  ).bind(subscriberId, seriesId, channel, lead, occurrenceDate).first()
  if (dupCheck) {
    return json({ ok: true, id: dupCheck.id, duplicate: true })
  }

  const reminderId = nanoid('rm_')
  const unsubToken = nanoid('unsub_')
  await env.DB.prepare(
    `INSERT INTO reminders (id, subscriber_id, series_id, occurrence_date, channel, lead, kind, unsub_token)
     VALUES (?, ?, ?, ?, ?, ?, 'event', ?)`
  ).bind(reminderId, subscriberId, seriesId, occurrenceDate, channel, lead, unsubToken).run()

  return json({ ok: true, id: reminderId })
}

async function handleUnsubscribe(url: URL, env: Env): Promise<Response> {
  const token = url.searchParams.get('token')
  if (!token) return err('Missing token', 400)

  const reminder = await env.DB.prepare(
    `SELECT id FROM reminders WHERE unsub_token = ? AND unsubscribed_at IS NULL`
  ).bind(token).first<{ id: string }>()

  if (!reminder) {
    // Return a friendly page even if already unsubscribed / token invalid
    return new Response(
      `<!DOCTYPE html><html><head><title>Unsubscribed</title></head><body style="font-family:sans-serif;padding:40px;max-width:480px"><h2>Already unsubscribed</h2><p>This reminder has already been cancelled or the link is no longer valid.</p><p><a href="/">Back to Stagebase</a></p></body></html>`,
      { headers: { 'Content-Type': 'text/html;charset=utf-8' } }
    )
  }

  await env.DB.prepare(
    `UPDATE reminders SET unsubscribed_at = ? WHERE id = ?`
  ).bind(Math.floor(Date.now() / 1000), reminder.id).run()

  return new Response(
    `<!DOCTYPE html><html><head><title>Unsubscribed</title></head><body style="font-family:sans-serif;padding:40px;max-width:480px"><h2>You&rsquo;re unsubscribed</h2><p>We won&rsquo;t send you any more reminders for this event.</p><p><a href="/">Back to Stagebase</a></p></body></html>`,
    { headers: { 'Content-Type': 'text/html;charset=utf-8' } }
  )
}

// ── Occurrence reports ────────────────────────────────────────────────────────

type OccurrenceReportRow = {
  id:          string
  series_id:   string
  series_name: string
  occurrence_date: string
  answer:      string | null
  answered_at: number | null
}

async function handleOccurrenceReportGet(url: URL, env: Env): Promise<Response> {
  const tok = url.searchParams.get('tok') ?? ''
  const a   = url.searchParams.get('a')  ?? ''

  const VALID_ANSWERS = ['happened', 'didnt', 'didntgo'] as const
  type Answer = (typeof VALID_ANSWERS)[number]

  if (!tok || !(VALID_ANSWERS as readonly string[]).includes(a)) {
    return new Response('Bad request', { status: 400 })
  }

  const report = await env.DB.prepare(
    `SELECT r.id, r.series_id, s.name AS series_name, r.occurrence_date,
            r.answer, r.answered_at
     FROM occurrence_reports r
     JOIN series s ON s.id = r.series_id
     WHERE r.report_token = ?`
  ).bind(tok).first<OccurrenceReportRow>()

  if (!report) {
    return new Response(
      `<!DOCTYPE html><html><head><title>Link expired</title></head>
<body style="font-family:sans-serif;padding:40px;max-width:480px">
  <h2>Link expired</h2>
  <p>This link is no longer valid.</p>
  <p><a href="/">Back to Stagebase</a></p>
</body></html>`,
      { headers: { 'Content-Type': 'text/html;charset=utf-8' } }
    )
  }

  // Record the answer (idempotent — first write wins)
  if (!report.answered_at) {
    await env.DB.prepare(
      `UPDATE occurrence_reports SET answer = ?, answered_at = unixepoch()
       WHERE id = ? AND answered_at IS NULL`
    ).bind(a as Answer, report.id).run()
  }

  // Redirect to the response page
  return new Response(null, {
    status: 302,
    headers: { Location: `/-/report/${tok}?a=${a}` },
  })
}

async function handleOccurrenceReportPost(request: Request, env: Env): Promise<Response> {
  let body: Record<string, unknown>
  try {
    body = await request.json() as Record<string, unknown>
  } catch {
    return err('Invalid JSON', 400)
  }

  const tok = typeof body.tok === 'string' ? body.tok : ''
  if (!tok) return err('Missing token', 400)

  const report = await env.DB.prepare(
    `SELECT id, answer FROM occurrence_reports WHERE report_token = ?`
  ).bind(tok).first<{ id: string; answer: string | null }>()

  if (!report || !report.answer) return err('Report not found or not answered', 404)

  if (report.answer === 'happened') {
    const variations = Array.isArray(body.happened_variations)
      ? JSON.stringify(body.happened_variations.slice(0, 10).map(String))
      : null
    const notes = typeof body.happened_notes === 'string'
      ? body.happened_notes.slice(0, 1000)
      : null
    await env.DB.prepare(
      `UPDATE occurrence_reports
         SET happened_variations = ?, happened_notes = ?
       WHERE id = ?`
    ).bind(variations, notes, report.id).run()
  } else if (report.answer === 'didnt') {
    const VALID_REASONS = ['nobody_running','venue_ended','it_moved','venue_closed']
    const reason = typeof body.didnt_reason === 'string' && VALID_REASONS.includes(body.didnt_reason)
      ? body.didnt_reason
      : null
    const notes = typeof body.didnt_notes === 'string'
      ? body.didnt_notes.slice(0, 1000)
      : null
    await env.DB.prepare(
      `UPDATE occurrence_reports
         SET didnt_reason = ?, didnt_notes = ?
       WHERE id = ?`
    ).bind(reason, notes, report.id).run()
  }

  return json({ ok: true })
}

// ── Weekly roundup subscribe ──────────────────────────────────────────────────

async function handleRoundupSubscribe(request: Request, env: Env): Promise<Response> {
  type Body = { email?: string; categories?: unknown[] }
  let body: Body = {}
  try { body = await request.json() as Body } catch { return err('Invalid JSON', 400) }
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  if (!email || !email.includes('@')) return err('Valid email is required', 400)

  // Optional category filter: array of valid category slugs
  const VALID_CATS = ['comedy', 'music', 'poetry', 'open-jam', 'variety']
  const cats: string[] | null = Array.isArray(body.categories)
    ? (body.categories as unknown[]).filter(c => typeof c === 'string' && VALID_CATS.includes(c as string)) as string[]
    : null
  const roundupCats = cats && cats.length > 0 ? JSON.stringify(cats) : null

  const nanoid = (prefix: string) => {
    const arr = new Uint8Array(16)
    crypto.getRandomValues(arr)
    const hex = Array.from(arr, b => b.toString(16).padStart(2, '0')).join('').slice(0, 8)
    return `${prefix}${hex}`
  }

  // Upsert subscriber row for this email (no phone/TCPA for roundup)
  let subscriber = await env.DB.prepare(
    `SELECT id FROM subscribers WHERE email = ?`
  ).bind(email).first<{ id: string }>()

  if (!subscriber) {
    const subId = nanoid('sub_')
    await env.DB.prepare(
      `INSERT INTO subscribers (id, email, tcpa_consent, created_at)
       VALUES (?, ?, 0, unixepoch())`
    ).bind(subId, email).run()
    subscriber = { id: subId }
  }

  // Check for an existing active weekly_roundup reminder for this subscriber
  const existing = await env.DB.prepare(`
    SELECT id FROM reminders
    WHERE subscriber_id = ? AND kind = 'weekly_roundup' AND unsubscribed_at IS NULL
  `).bind(subscriber.id).first<{ id: string }>()

  if (existing) {
    // Already subscribed — update categories if they changed
    await env.DB.prepare(
      `UPDATE reminders SET roundup_categories = ? WHERE id = ?`
    ).bind(roundupCats, existing.id).run()
    return json({ ok: true, updated: true })
  }

  const remId    = nanoid('rem_')
  const unsubTok = nanoid('')
  await env.DB.prepare(`
    INSERT INTO reminders
      (id, subscriber_id, series_id, occurrence_date, channel, lead, kind, unsub_token, roundup_categories)
    VALUES (?, ?, NULL, NULL, 'email', 'morning', 'weekly_roundup', ?, ?)
  `).bind(remId, subscriber.id, unsubTok, roundupCats).run()

  return json({ ok: true, updated: false })
}

// ── Notify change ─────────────────────────────────────────────────────────────

async function handleNotifyChange(request: Request, env: Env): Promise<Response> {
  // Requires NOTIFY_SECRET. Refused when the Worker has no secret (503) or
  // the header is missing or wrong (401), before the body is read.
  const auth = checkNotifySecret(env.NOTIFY_SECRET, request.headers.get('Authorization'))
  if (!auth.ok) return err(auth.message, auth.status)

  let body: {
    series_id?: string
    occurrence_date?: string | null
    change?: string
    note?: string | null
  }
  try { body = await request.json() } catch { return err('Invalid JSON', 400) }

  const seriesId = body.series_id ? String(body.series_id).slice(0, 64) : null
  const change   = body.change   ? String(body.change).slice(0, 500)    : null
  if (!seriesId) return err('series_id is required', 400)
  if (!change)   return err('change description is required', 400)

  const occurrenceDate = body.occurrence_date ? String(body.occurrence_date) : null
  const note           = body.note ? String(body.note).slice(0, 500) : null

  try {
    await notifyReminderSubscribers(env, seriesId, occurrenceDate, change, note)
    return json({ ok: true })
  } catch (e) {
    console.error('[api/notify-change] error', e)
    return err('Internal error', 500)
  }
}

// ── Host: sign up ─────────────────────────────────────────────────────────────

async function handleHostSignup(request: Request, env: Env): Promise<Response> {
  if (!env.MANDRILL_API_KEY) return err('Email not configured', 503)

  let body: {
    series_id?: string
    name?: string
    email?: string
    phone?: string | null
    role?: string
    channel?: string
    method?: string
  }
  try { body = await request.json() } catch { return err('Invalid JSON', 400) }

  const seriesId = (body.series_id ?? '').trim()
  const name     = (body.name     ?? '').trim()
  const email    = (body.email    ?? '').trim().toLowerCase()
  const phone    = (body.phone    ?? '').trim() || null
  const role     = body.role   ?? 'host'
  const method   = body.method ?? 'code'

  if (!seriesId) return err('series_id required', 400)
  if (!name)     return err('name required', 400)
  if (!email || !email.includes('@')) return err('valid email required', 400)
  if (!['host', 'venue_staff', 'booker'].includes(role))
    return err('invalid role', 400)
  if (!['code', 'venue_email'].includes(method))
    return err('invalid method', 400)

  // Look up series
  const series = await env.DB.prepare(`SELECT id, name FROM series WHERE id = ?`)
    .bind(seriesId).first<{ id: string; name: string }>()
  if (!series) return err('Series not found', 404)

  // Upsert host (email is unique key)
  const hostId = crypto.randomUUID()
  await env.DB.prepare(`
    INSERT INTO hosts (id, name, email, phone)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(email) DO UPDATE SET name = excluded.name, phone = excluded.phone
  `).bind(hostId, name, email, phone).run()

  // Get the actual host id (may differ if upserted)
  const host = await env.DB.prepare(`SELECT id FROM hosts WHERE email = ?`)
    .bind(email).first<{ id: string }>()
  if (!host) return err('Internal error', 500)

  // Check for existing pending claim on this series
  const existing = await env.DB.prepare(`
    SELECT id, status FROM host_claims
    WHERE host_id = ? AND series_id = ? AND status IN ('pending', 'approved')
  `).bind(host.id, seriesId).first<{ id: string; status: string }>()
  if (existing?.status === 'approved') {
    return err('You already manage this listing.', 409)
  }
  if (existing?.status === 'pending') {
    // Re-send signin email and return existing claim
    const signinToken = await createSigninToken(env.DB, host.id)
    const signinUrl   = `https://stagebase.app/api/host/signin/${signinToken}`
    await sendSigninEmail({ to: email, hostName: name, signinUrl, apiKey: env.MANDRILL_API_KEY })
    return json({ claim_id: existing.id, code: null })
  }

  // Generate code for code method
  const code = method === 'code' ? generateHostCode() : null

  // Create claim
  const claimId = crypto.randomUUID()
  await env.DB.prepare(`
    INSERT INTO host_claims (id, host_id, series_id, role, method, code)
    VALUES (?, ?, ?, ?, ?, ?)
  `).bind(claimId, host.id, seriesId, role, method, code).run()

  // Send sign-in link to host
  const signinToken = await createSigninToken(env.DB, host.id)
  const signinUrl   = `https://stagebase.app/api/host/signin/${signinToken}`
  await sendSigninEmail({ to: email, hostName: name, signinUrl, apiKey: env.MANDRILL_API_KEY })

  // For venue_email: send review email immediately (no code needed)
  if (method === 'venue_email') {
    // Look up venue email domain
    const venue = await env.DB.prepare(`
      SELECT v.website AS domain FROM venues v
      JOIN series s ON s.venue_id = v.id WHERE s.id = ?
    `).bind(seriesId).first<{ domain: string | null }>()

    const approveToken = crypto.randomUUID()
    const rejectToken  = crypto.randomUUID()
    const expires72h   = Math.floor(Date.now() / 1000) + 72 * 3600

    await env.DB.prepare(`
      INSERT INTO host_review_tokens (id, claim_id, action, expires_at) VALUES (?, ?, 'approve', ?)
    `).bind(approveToken, claimId, expires72h).run()
    await env.DB.prepare(`
      INSERT INTO host_review_tokens (id, claim_id, action, expires_at) VALUES (?, ?, 'reject', ?)
    `).bind(rejectToken, claimId, expires72h).run()

    const base = 'https://stagebase.app'
    await sendReviewEmail({
      claimId, hostName: name, hostEmail: email, hostPhone: phone,
      seriesName: series.name, role, method,
      code: venue?.domain ? `venue domain: ${venue.domain}` : null,
      approveUrl: `${base}/api/host/claim/${claimId}/approve/${approveToken}`,
      rejectUrl:  `${base}/api/host/claim/${claimId}/reject/${rejectToken}`,
      apiKey: env.MANDRILL_API_KEY,
    })
  }

  console.log(JSON.stringify({ event: 'host_signup', claim_id: claimId, series_id: seriesId, method }))
  return json({ claim_id: claimId, code })
}

// ── Host: sign in (token redeem) ──────────────────────────────────────────────

async function handleHostSignin(token: string, env: Env): Promise<Response> {
  const result = await redeemSigninToken(env.DB, token)
  if (!result) {
    return new Response(
      `<!DOCTYPE html><html><head><title>Sign-in link expired</title></head>
<body style="font-family:system-ui,sans-serif;padding:40px;max-width:480px;background:#0f0f11;color:#e8e8ea">
  <h2 style="font-size:20px">Sign-in link expired or already used</h2>
  <p style="color:#a0a0b8">Request a new one from <a href="mailto:hi@stagebase.app" style="color:#8080ff">hi@stagebase.app</a></p>
  <p><a href="/" style="color:#8080ff">Back to Stagebase</a></p>
</body></html>`,
      { status: 400, headers: { 'Content-Type': 'text/html;charset=utf-8' } }
    )
  }

  const redirectTo = '/-/host'
  const h = new Headers({
    Location: redirectTo,
    'Set-Cookie': sessionCookieHeader(result.sessionToken, SESSION_TTL_S),
  })
  return new Response(null, { status: 302, headers: h })
}

// ── Host: submit proof URL for a claim ────────────────────────────────────────

async function handleClaimSubmit(claimId: string, request: Request, env: Env): Promise<Response> {
  if (!env.MANDRILL_API_KEY) return err('Email not configured', 503)

  let body: { proof_url?: string | null }
  try { body = await request.json() } catch { return err('Invalid JSON', 400) }

  const proofUrl = (body.proof_url ?? '').trim() || null

  const claim = await env.DB.prepare(`
    SELECT hc.id, hc.host_id, hc.series_id, hc.role, hc.method, hc.code, hc.status,
           h.name AS host_name, h.email AS host_email, h.phone AS host_phone,
           s.name AS series_name
    FROM host_claims hc
    JOIN hosts h ON h.id = hc.host_id
    JOIN series s ON s.id = hc.series_id
    WHERE hc.id = ?
  `).bind(claimId).first<{
    id: string; host_id: string; series_id: string
    role: string; method: string; code: string | null; status: string
    host_name: string; host_email: string; host_phone: string | null
    series_name: string
  }>()
  if (!claim) return err('Claim not found', 404)
  if (claim.status !== 'pending') return err('Claim is not pending', 409)

  // Update proof_url
  await env.DB.prepare(`
    UPDATE host_claims SET proof_url = ? WHERE id = ?
  `).bind(proofUrl, claimId).run()

  // Send review email to hi@stagebase.app
  const approveToken = crypto.randomUUID()
  const rejectToken  = crypto.randomUUID()
  const expires72h   = Math.floor(Date.now() / 1000) + 72 * 3600

  await env.DB.prepare(`
    INSERT INTO host_review_tokens (id, claim_id, action, expires_at) VALUES (?, ?, 'approve', ?)
  `).bind(approveToken, claimId, expires72h).run()
  await env.DB.prepare(`
    INSERT INTO host_review_tokens (id, claim_id, action, expires_at) VALUES (?, ?, 'reject', ?)
  `).bind(rejectToken, claimId, expires72h).run()

  const base = 'https://stagebase.app'
  await sendReviewEmail({
    claimId, hostName: claim.host_name, hostEmail: claim.host_email,
    hostPhone: claim.host_phone, seriesName: claim.series_name,
    role: claim.role, method: claim.method, code: claim.code,
    approveUrl: `${base}/api/host/claim/${claimId}/approve/${approveToken}`,
    rejectUrl:  `${base}/api/host/claim/${claimId}/reject/${rejectToken}`,
    apiKey: env.MANDRILL_API_KEY,
  })

  console.log(JSON.stringify({ event: 'host_claim_submitted', claim_id: claimId }))
  return json({ ok: true })
}

// ── Host: admin approve or reject ─────────────────────────────────────────────

async function handleClaimDecide(
  claimId: string,
  token: string,
  action: 'approve' | 'reject',
  env: Env,
): Promise<Response> {
  const now = Math.floor(Date.now() / 1000)

  const rt = await env.DB.prepare(`
    SELECT id, action, expires_at, used_at FROM host_review_tokens
    WHERE id = ? AND claim_id = ? AND action = ?
  `).bind(token, claimId, action).first<{
    id: string; action: string; expires_at: number; used_at: number | null
  }>()

  if (!rt) return htmlPage('Invalid link', 'This link is not valid.', 400)
  if (rt.used_at) return htmlPage('Already used', 'This link has already been used.', 400)
  if (rt.expires_at < now) return htmlPage('Expired', 'This link has expired.', 400)

  // Mark token used
  await env.DB.prepare(`UPDATE host_review_tokens SET used_at = ? WHERE id = ?`)
    .bind(now, rt.id).run()

  const newStatus = action === 'approve' ? 'approved' : 'rejected'
  await env.DB.prepare(`
    UPDATE host_claims SET status = ?, decided_at = ? WHERE id = ?
  `).bind(newStatus, now, claimId).run()

  // Notify host
  if (env.MANDRILL_API_KEY) {
    const claim = await env.DB.prepare(`
      SELECT hc.id, hc.series_id,
             h.name AS host_name, h.email AS host_email, s.name AS series_name
      FROM host_claims hc
      JOIN hosts h ON h.id = hc.host_id
      JOIN series s ON s.id = hc.series_id
      WHERE hc.id = ?
    `).bind(claimId).first<{
      id: string; series_id: string
      host_name: string; host_email: string; series_name: string
    }>()
    if (claim) {
      await sendDecisionEmail({
        to: claim.host_email, hostName: claim.host_name,
        seriesName: claim.series_name,
        decision: action === 'approve' ? 'approved' : 'rejected',
        hostPendingUrl: `https://stagebase.app/-/host/${claimId}`,
        apiKey: env.MANDRILL_API_KEY,
      })
    }
  }

  console.log(JSON.stringify({ event: 'host_claim_decided', claim_id: claimId, action }))
  return htmlPage(
    action === 'approve' ? 'Approved' : 'Rejected',
    action === 'approve'
      ? 'The host claim has been approved. The host has been notified.'
      : 'The host claim has been rejected. The host has been notified.',
    200
  )
}

function htmlPage(title: string, body: string, status: number): Response {
  return new Response(
    `<!DOCTYPE html><html><head><title>${title} · Stagebase</title></head>
<body style="font-family:system-ui,sans-serif;padding:40px;max-width:480px;background:#0f0f11;color:#e8e8ea">
  <h2 style="font-size:20px">${title}</h2>
  <p style="color:#a0a0b8">${body}</p>
  <p><a href="/" style="color:#8080ff">Back to Stagebase</a></p>
</body></html>`,
    { status, headers: { 'Content-Type': 'text/html;charset=utf-8' } }
  )
}

// ── Host: venue-email verification trigger ────────────────────────────────────

async function handleVenueEmail(request: Request, env: Env): Promise<Response> {
  // For now: re-send the review email with the venue-email method noted.
  // Full venue-email verification (send link to venue@domain) is Build C scope.
  if (!env.MANDRILL_API_KEY) return err('Email not configured', 503)

  let body: { claim_id?: string }
  try { body = await request.json() } catch { return err('Invalid JSON', 400) }
  const claimId = (body.claim_id ?? '').trim()
  if (!claimId) return err('claim_id required', 400)

  const claim = await env.DB.prepare(`
    SELECT hc.id, hc.host_id, hc.series_id, hc.role, hc.method, hc.code, hc.status,
           h.name AS host_name, h.email AS host_email, h.phone AS host_phone,
           s.name AS series_name
    FROM host_claims hc JOIN hosts h ON h.id = hc.host_id JOIN series s ON s.id = hc.series_id
    WHERE hc.id = ?
  `).bind(claimId).first<{
    id: string; host_id: string; series_id: string
    role: string; method: string; code: string | null; status: string
    host_name: string; host_email: string; host_phone: string | null
    series_name: string
  }>()
  if (!claim) return err('Claim not found', 404)

  const approveToken = crypto.randomUUID()
  const rejectToken  = crypto.randomUUID()
  const expires72h   = Math.floor(Date.now() / 1000) + 72 * 3600
  await env.DB.prepare(`
    INSERT INTO host_review_tokens (id, claim_id, action, expires_at) VALUES (?, ?, 'approve', ?)
  `).bind(approveToken, claimId, expires72h).run()
  await env.DB.prepare(`
    INSERT INTO host_review_tokens (id, claim_id, action, expires_at) VALUES (?, ?, 'reject', ?)
  `).bind(rejectToken, claimId, expires72h).run()

  const base = 'https://stagebase.app'
  await sendReviewEmail({
    claimId, hostName: claim.host_name, hostEmail: claim.host_email,
    hostPhone: claim.host_phone, seriesName: claim.series_name,
    role: claim.role, method: 'venue_email', code: null,
    approveUrl: `${base}/api/host/claim/${claimId}/approve/${approveToken}`,
    rejectUrl:  `${base}/api/host/claim/${claimId}/reject/${rejectToken}`,
    apiKey: env.MANDRILL_API_KEY,
  })

  return json({ ok: true })
}

// ── Describe listing (AI field extraction) ────────────────────────────────────

const DESCRIBE_SYSTEM = `You are a structured data extractor for open mic listings.
Given a free-form description of an open mic or jam, extract the structured fields.
Respond ONLY with valid JSON matching the schema below. No markdown, no explanation.
If a field is not mentioned, omit it.

Schema:
{
  "when": "schedule as plain English if mentioned",
  "description": "what the room is like, who it's for (keep under 200 chars)",
  "cost": "cost as plain English (e.g. 'Free', 'Free, one drink minimum', '$5 cover')",
  "setLength": "set length as plain English (e.g. '5 minutes', '3 songs or 10 minutes')",
  "bringer": "bringer description if mentioned (e.g. 'Yes, 2 people each')",
  "clean": "true if clean/no profanity mic",
  "doBetter": "true if Do Better Comedy guidelines apply",
  "otherNotes": "anything else important (light cues, equipment, etc., under 150 chars)"
}`

async function handleDescribeListing(request: Request, env: Env): Promise<Response> {
  if (!env.GATEWAY_TOKEN) {
    return err('AI is not available', 503)
  }

  let body: {
    category?: string; name?: string; venue?: string
    schedule_description?: string; description?: string
  }
  try { body = await request.json() } catch { return err('Invalid JSON', 400) }

  const description = body.description ? String(body.description).slice(0, 2000) : ''
  if (!description.trim()) return err('description is required', 400)

  const userMsg = [
    `Mic name: ${body.name ?? 'unknown'}`,
    `Venue: ${body.venue ?? 'unknown'}`,
    `Category: ${body.category ?? 'Comedy'}`,
    body.schedule_description ? `Schedule (already known): ${body.schedule_description}` : null,
    `Host's description:\n${description}`,
  ].filter(Boolean).join('\n')

  try {
    const result = await callGateway(env.GATEWAY_TOKEN, DESCRIBE_SYSTEM, userMsg, 600)
    // Check stop_reason
    if (result.stopReason === 'max_tokens') {
      console.warn('[describe-listing] truncated response')
    }
    let parsed: Record<string, unknown>
    try {
      parsed = JSON.parse(result.text) as Record<string, unknown>
    } catch {
      return err('AI returned invalid JSON. Please try again.', 500)
    }
    return json(parsed)
  } catch (e) {
    console.error('[describe-listing] error', e)
    return err('AI extraction failed. Please try again.', 500)
  }
}

// ── List mic (create pending listing) ─────────────────────────────────────────

async function handleListMic(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  let body: {
    name?: string; venue?: string; category?: string
    schedule_rule?: Record<string, unknown>
    details?: Record<string, unknown>
    parsed?: Record<string, unknown> | null
    contact?: {
      hostName?: string; hostEmail?: string; hostPhone?: string
      checkInPref?: string; proveMethod?: string
    }
  }
  try { body = await request.json() } catch { return err('Invalid JSON', 400) }

  const name        = String(body.name ?? '').trim().slice(0, 200)
  const venue       = String(body.venue ?? '').trim().slice(0, 200)
  const category    = String(body.category ?? 'Comedy').slice(0, 50)
  const contact     = body.contact ?? {}
  const hostName    = String(contact.hostName  ?? '').trim().slice(0, 200)
  const hostEmail   = String(contact.hostEmail ?? '').trim().toLowerCase().slice(0, 300)
  const hostPhone   = String(contact.hostPhone ?? '').trim().slice(0, 30)
  const checkInPref = ['email','text','both'].includes(contact.checkInPref ?? '') ? contact.checkInPref! : 'email'
  const proveMethod = contact.proveMethod === 'venue_email' ? 'venue_email' : 'code'

  if (!name || !venue || !hostName || !hostEmail) {
    return err('name, venue, hostName, hostEmail are required', 400)
  }

  const now = Math.floor(Date.now() / 1000)
  const seriesId = genId('s')
  const hostId   = genId('h')
  const claimId  = genId('c')

  const details = body.details as Record<string, unknown> ?? {}
  const ruleJson = body.schedule_rule ? JSON.stringify(body.schedule_rule) : null

  const categoryMap: Record<string, string> = {
    Comedy: 'comedy', Music: 'music', Poetry: 'poetry',
    'Open jam': 'jam', Variety: 'variety',
  }
  const catDb = categoryMap[category] ?? 'comedy'

  try {
    // Upsert host by email (email is UNIQUE)
    const existingHost = await env.DB
      .prepare('SELECT id FROM hosts WHERE email = ?')
      .bind(hostEmail).first<{ id: string }>()

    const resolvedHostId = existingHost?.id ?? hostId
    if (!existingHost) {
      await env.DB.prepare(
        'INSERT INTO hosts (id, name, email, phone, contact_pref, created_at) VALUES (?,?,?,?,?,?)'
      ).bind(hostId, hostName, hostEmail, hostPhone || null, checkInPref, now).run()
    }

    // Find or create venue
    const venueParts = venue.split(',').map(s => s.trim())
    const venueName = venueParts[0]
    const venueCity = venueParts.length > 1 ? venueParts[venueParts.length - 1] : 'Phoenix'
    let venueId: string
    const existingVenue = await env.DB
      .prepare('SELECT id FROM venues WHERE LOWER(name) = LOWER(?) LIMIT 1')
      .bind(venueName).first<{ id: string }>()
    if (existingVenue) {
      venueId = existingVenue.id
    } else {
      venueId = genId('v')
      await env.DB.prepare(
        'INSERT INTO venues (id, name, city, source_url) VALUES (?,?,?,?)'
      ).bind(venueId, venueName, venueCity, 'stagebase://host-submitted').run()
    }

    // Create series with status='pending'
    await env.DB.prepare(
      `INSERT INTO series
         (id, name, venue_id, category, status, source_url, created_at, updated_at,
          description, cost_kind, cover_amount, purchase_text,
          set_minutes, set_songs, bringer, bringer_count, bucket, is_clean, do_better, notes)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    ).bind(
      seriesId, name,
      venueId,
      catDb, 'pending', 'stagebase://host-submitted', now, now,
      String(details.description ?? '').slice(0, 2000) || null,
      details.costKind ?? 'free',
      details.coverAmount ?? null,
      details.purchaseText ?? null,
      details.setMinutes ?? null,
      details.setSongs ?? null,
      details.bringer ? 1 : 0,
      details.bringerCount ?? null,
      details.bucket ? 1 : 0,
      details.clean ? 1 : 0,
      details.doBetter ? 1 : 0,
      String(details.notes ?? '').slice(0, 1000) || null,
    ).run()

    // Store schedule rule
    if (ruleJson) {
      await env.DB.prepare(
        'INSERT OR REPLACE INTO series_schedule (series_id, rule_json) VALUES (?,?)'
      ).bind(seriesId, ruleJson).run()
    }

    // Create host claim
    await env.DB.prepare(
      `INSERT INTO host_claims
         (id, host_id, series_id, role, method, status, created_at)
       VALUES (?,?,?,?,?,?,?)`
    ).bind(claimId, resolvedHostId, seriesId, 'host', proveMethod, 'pending', now).run()

    // Build a plain-text details summary (host email/phone values never included).
    const detailParts: string[] = []
    if (details.description) detailParts.push(String(details.description))
    const costLabel = details.costKind === 'cover'
      ? `Cover: ${details.coverAmount ?? '?'}`
      : details.costKind === 'purchase'
        ? `Purchase required: ${details.purchaseText ?? ''}`
        : 'Free'
    detailParts.push(`Cost: ${costLabel}`)
    if (details.setMinutes) detailParts.push(`Set: ${details.setMinutes} min`)
    else if (details.setSongs) detailParts.push(`Set: ${details.setSongs} songs`)
    if (details.bringer) detailParts.push(`Bringer: yes${details.bringerCount ? ` (${details.bringerCount})` : ''}`)
    if (details.clean) detailParts.push('Clean mic')
    if (details.doBetter) detailParts.push('Do Better Comedy guidelines')
    if (details.notes) detailParts.push(`Notes: ${String(details.notes).slice(0, 300)}`)
    const detailsText = detailParts.join(' | ')

    // Forward submission to reflect in the background — never delays the
    // host's response or turns a forward failure into a submission failure.
    const submissionRow: ListingSubmissionRow = {
      series_id:     seriesId,
      series_name:   name,
      venue_name:    venueName,
      city:          venueCity,
      category:      catDb,
      rule_json:     ruleJson,
      details_text:  detailsText,
      has_host_email: hostEmail ? 1 : 0,
      has_host_phone: hostPhone ? 1 : 0,
      created_at:    now,
    }
    ctx.waitUntil(forwardSubmissionToReflect(env, submissionRow))

    // Send submission confirmation email — non-blocking; never delays the
    // host's response or turns an email failure into a submission failure.
    if (env.MANDRILL_API_KEY) {
      const signinToken = await createSigninToken(env.DB, resolvedHostId)
      const signinUrl   = `https://stagebase.app/api/host/signin/${signinToken}`
      ctx.waitUntil(
        sendSubmissionConfirmEmail({
          to: hostEmail,
          hostName,
          micName: name,
          venueName,
          signinUrl,
          apiKey: env.MANDRILL_API_KEY,
        }).catch(e => console.error('[list-mic] confirm email failed', e))
      )
    }

    return json({ ok: true, seriesId, claimId })
  } catch (e) {
    console.error('[list-mic] db error', e)
    return err('Could not submit listing. Please try again.', 500)
  }
}

// ── GET /api/host/me ──────────────────────────────────────────────────────────

async function handleHostMe(request: Request, env: Env): Promise<Response> {
  const host = await requireHost(request, env.DB)
  if (!host) return err('Unauthorized', 401)

  const row = await env.DB.prepare(`
    SELECT id, name, email, phone,
           COALESCE(contact_pref, 'email') AS contact_pref,
           checkin_email,
           checkin_email_pending
    FROM hosts WHERE id = ?
  `).bind(host.id).first<{
    id: string; name: string; email: string; phone: string | null
    contact_pref: 'email' | 'text' | 'both'
    checkin_email: string | null; checkin_email_pending: string | null
  }>()

  if (!row) return err('Not found', 404)
  return json(row)
}

// ── GET /api/host/series ──────────────────────────────────────────────────────

async function handleHostSeries(request: Request, env: Env): Promise<Response> {
  const host = await requireHost(request, env.DB)
  if (!host) return err('Unauthorized', 401)

  const rows = await env.DB.prepare(`
    SELECT
      hc.id          AS claim_id,
      hc.status      AS claim_status,
      hc.code        AS claim_code,
      s.id           AS series_id,
      s.name,
      s.start_time,
      s.rrule,
      v.name         AS venue_name,
      v.city         AS venue_city,
      CASE WHEN sp.id IS NOT NULL THEN 1 ELSE 0 END AS is_paused,
      (
        SELECT date(e.start_dt, 'localtime')
        FROM events e
        WHERE e.series_id = s.id
          AND e.start_dt >= datetime('now')
        ORDER BY e.start_dt ASC LIMIT 1
      ) AS next_date,
      (
        SELECT date(oe.exception_date)
        FROM occurrence_exceptions oe
        WHERE oe.series_id = s.id
          AND oe.exception_type = 'skip'
          AND oe.exception_date >= ?
        ORDER BY oe.exception_date ASC LIMIT 1
      ) AS next_skip_date,
      (
        SELECT COUNT(*) FROM reminders r
        WHERE r.series_id = s.id AND r.unsubscribed_at IS NULL
      ) AS reminder_count
    FROM host_claims hc
    JOIN series s ON s.id = hc.series_id
    LEFT JOIN venues v ON v.id = s.venue_id
    LEFT JOIN series_pause sp ON sp.series_id = s.id
    WHERE hc.host_id = ?
    ORDER BY hc.created_at DESC
  `).bind(todayPhoenix(), host.id).all<{
    claim_id: string; claim_status: string; claim_code: string | null
    series_id: string; name: string; start_time: string | null; rrule: string | null
    venue_name: string; venue_city: string
    is_paused: number; next_date: string | null; next_skip_date: string | null
    reminder_count: number
  }>()

  return json({ series: rows.results })
}

// ── POST /api/host/me/reach ───────────────────────────────────────────────────

async function handleHostReach(request: Request, env: Env): Promise<Response> {
  const host = await requireHost(request, env.DB)
  if (!host) return err('Unauthorized', 401)

  let body: {
    phone?: string | null
    contact_pref?: string
    checkin_email_same?: boolean
    checkin_email?: string | null
  }
  try { body = await request.json() } catch { return err('Invalid JSON', 400) }

  const phone = body.phone?.trim() || null
  const contactPref = ['email','text','both'].includes(body.contact_pref ?? '')
    ? body.contact_pref as 'email' | 'text' | 'both'
    : 'email'

  if (body.checkin_email_same) {
    // Clear checkin_email (null = use sign-in email) and any pending confirmation.
    await env.DB.prepare(`
      UPDATE hosts
      SET phone = ?, contact_pref = ?,
          checkin_email = NULL,
          checkin_email_pending = NULL,
          checkin_email_pending_at = NULL
      WHERE id = ?
    `).bind(phone, contactPref, host.id).run()
    return json({ ok: true })
  }

  const newEmail = body.checkin_email?.trim() || null

  // Load current state to detect a changed email.
  const current = await env.DB.prepare(`
    SELECT checkin_email, checkin_email_pending FROM hosts WHERE id = ?
  `).bind(host.id).first<{ checkin_email: string | null; checkin_email_pending: string | null }>()

  const emailChanged = newEmail !== null && newEmail !== (current?.checkin_email ?? null)
  const alreadyPending = current?.checkin_email_pending === newEmail

  if (emailChanged && !alreadyPending) {
    // Store as pending and send confirmation email.
    const now = Math.floor(Date.now() / 1000)
    await env.DB.prepare(`
      UPDATE hosts
      SET phone = ?, contact_pref = ?,
          checkin_email_pending = ?,
          checkin_email_pending_at = ?
      WHERE id = ?
    `).bind(phone, contactPref, newEmail, now, host.id).run()

    if (env.MANDRILL_API_KEY) {
      const token = await createEmailConfirmToken(env.DB, host.id, newEmail)
      const confirmUrl = `https://stagebase.app/api/host/confirm-checkin-email?token=${token}`
      const reachUrl = `https://stagebase.app/-/host?reach=1`
      await sendCheckinEmailConfirm({
        to: newEmail,
        hostName: host.name,
        confirmUrl,
        reachUrl,
        apiKey: env.MANDRILL_API_KEY,
      }).catch(e => console.error('[reach] confirm email failed', e))
    }
    return json({ ok: true, pending: true })
  }

  // No new email or same value already pending — just update phone/pref.
  await env.DB.prepare(`
    UPDATE hosts SET phone = ?, contact_pref = ? WHERE id = ?
  `).bind(phone, contactPref, host.id).run()

  return json({ ok: true })
}

// ── GET /api/host/confirm-checkin-email?token=... ─────────────────────────────

async function handleConfirmCheckinEmail(
  url: URL,
  env: Env,
): Promise<Response> {
  const token = url.searchParams.get('token') ?? ''
  if (!token) {
    return new Response('Missing token', { status: 400 })
  }

  const result = await redeemEmailConfirmToken(env.DB, token)
  if (!result) {
    // Invalid, expired, or already used — redirect to reach settings with error flag.
    return Response.redirect('https://stagebase.app/-/host?reach=1&confirm=invalid', 302)
  }

  // Confirm: move checkin_email_pending → checkin_email, clear pending state.
  await env.DB.prepare(`
    UPDATE hosts
    SET checkin_email = ?,
        checkin_email_pending = NULL,
        checkin_email_pending_at = NULL
    WHERE id = ? AND checkin_email_pending = ?
  `).bind(result.email, result.hostId, result.email).run()

  return Response.redirect('https://stagebase.app/-/host?reach=1&confirm=ok', 302)
}

// ── Host check-in (GET) ───────────────────────────────────────────────────────

async function handleGetCheckin(url: URL, env: Env): Promise<Response> {
  const token = url.searchParams.get('token')
  if (!token) return err('Missing token', 400)

  const row = await env.DB.prepare(`
    SELECT t.id, t.host_id, t.series_id, t.occurrence_date, t.kind,
           t.expires_at, t.used_at,
           h.name AS host_name,
           s.name AS series_name,
           s.start_time
    FROM host_checkin_tokens t
    JOIN hosts  h ON h.id = t.host_id
    JOIN series s ON s.id = t.series_id
    WHERE t.id = ?
  `).bind(token).first<{
    id: string; host_id: string; series_id: string
    occurrence_date: string; kind: string
    expires_at: number; used_at: number | null
    host_name: string; series_name: string; start_time: string | null
  }>()

  if (!row) return json({ status: 'not_found' }, 404)
  const now = Math.floor(Date.now() / 1000)
  if (row.expires_at < now) return json({ status: 'expired' }, 410)
  if (row.used_at) return json({ status: 'used', data: row })
  return json({ status: 'ok', data: row })
}

// ── Host check-in (POST) ──────────────────────────────────────────────────────

async function handlePostCheckin(request: Request, env: Env): Promise<Response> {
  let body: {
    token: string
    choice: 'happening' | 'skipping' | 'paused' | 'discontinued'
    pauseKind?: 'date' | 'indefinitely'
    pauseDate?: string
    note?: string
  }
  try {
    body = await request.json()
  } catch {
    return err('Invalid JSON', 400)
  }

  const { token, choice, pauseKind, pauseDate, note } = body
  if (!token) return err('Missing token', 400)
  if (!['happening','skipping','paused','discontinued'].includes(choice)) {
    return err('Invalid choice', 400)
  }

  // Load and validate token
  const row = await env.DB.prepare(`
    SELECT t.id, t.host_id, t.series_id, t.occurrence_date, t.kind,
           t.expires_at, t.used_at,
           s.name AS series_name
    FROM host_checkin_tokens t
    JOIN series s ON s.id = t.series_id
    WHERE t.id = ?
  `).bind(token).first<{
    id: string; host_id: string; series_id: string
    occurrence_date: string; kind: string
    expires_at: number; used_at: number | null
    series_name: string
  }>()

  if (!row) return err('Token not found', 404)
  const now = Math.floor(Date.now() / 1000)
  if (row.expires_at < now) return err('Token expired', 410)
  if (row.used_at)          return err('Token already used', 409)

  // Mark token used
  await env.DB.prepare(
    `UPDATE host_checkin_tokens SET used_at = ? WHERE id = ?`
  ).bind(now, token).run()

  // Write occurrence_exceptions (and notify subscribers) based on choice
  const seriesId      = row.series_id
  const occurrenceDate = row.occurrence_date
  const noteText      = note?.trim() || null

  if (choice === 'happening') {
    // Confirm the occurrence: remove any existing exception for this date
    await env.DB.prepare(`
      DELETE FROM occurrence_exceptions
      WHERE series_id = ? AND date = ?
    `).bind(seriesId, occurrenceDate).run()
    // Also update the event's status to 'confirmed' if it exists
    await env.DB.prepare(`
      UPDATE events SET status = 'confirmed', confirmed_at = ?, updated_at = ?
      WHERE series_id = ? AND date = ?
    `).bind(now, now, seriesId, occurrenceDate).run()
    // Update series last_confirmed_at
    await env.DB.prepare(`
      UPDATE series SET last_confirmed_at = ?, updated_at = ?
      WHERE id = ?
    `).bind(now, now, seriesId).run()

  } else {
    // Determine exception status
    let exStatus: 'skipped' | 'paused' | 'ended'
    let exNote = noteText
    if (choice === 'skipping')     exStatus = 'skipped'
    else if (choice === 'paused')  exStatus = 'paused'
    else                           exStatus = 'ended'

    // For paused + until a date, prepend the date to the note
    if (choice === 'paused' && pauseKind === 'date' && pauseDate) {
      const datePrefix = `Paused until ${pauseDate}`
      exNote = exNote ? `${datePrefix}. ${exNote}` : datePrefix
    }

    // Upsert occurrence_exceptions
    const exId = genId()
    await env.DB.prepare(`
      INSERT INTO occurrence_exceptions (id, series_id, date, status, note, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, 'host', ?)
      ON CONFLICT(series_id, date) DO UPDATE SET
        status = excluded.status,
        note   = excluded.note
    `).bind(exId, seriesId, occurrenceDate, exStatus, exNote, now).run()

    // Notify reminder subscribers
    try {
      const changeLabel = exStatus === 'skipped'
        ? 'this occurrence is skipped'
        : exStatus === 'paused'
          ? 'the series is paused'
          : 'the series has ended'
      await notifyReminderSubscribers(env, seriesId, occurrenceDate, changeLabel, exNote)
    } catch (e) {
      console.error(JSON.stringify({ event: 'checkin_notify_error', error: String(e) }))
    }
  }

  // Count subscribers for the confirmation screen
  const subResult = await env.DB.prepare(`
    SELECT COUNT(*) AS n FROM reminders
    WHERE series_id = ? AND unsubscribed_at IS NULL
    AND (occurrence_date = ? OR occurrence_date IS NULL)
  `).bind(seriesId, occurrenceDate).first<{ n: number }>()
  const subscriberCount = subResult?.n ?? 0

  console.log(JSON.stringify({
    event: 'host_checkin_submitted',
    series_id: seriesId, occurrence_date: occurrenceDate,
    choice, subscriber_count: subscriberCount,
  }))

  return json({
    ok: true,
    seriesId,
    seriesName: row.series_name,
    occurrenceDate,
    choice,
    subscriberCount,
  })
}

// ── POST /api/host/:seriesId/schedule ─────────────────────────────────────────

async function handleHostSaveSchedule(
  seriesId: string,
  request: Request,
  env: Env,
): Promise<Response> {
  const host = await requireHost(request, env.DB)
  if (!host) return err('Unauthorized', 401)
  if (!(await hostCanEdit(host, seriesId, env.DB))) return err('Forbidden', 403)

  let body: { rule?: unknown }
  try { body = await request.json() as { rule?: unknown } } catch { return err('Bad request', 400) }
  if (!body.rule || typeof body.rule !== 'object') return err('Missing rule', 400)

  const ruleJson = JSON.stringify(body.rule)
  const now = Math.floor(Date.now() / 1000)

  await env.DB.prepare(
    `INSERT INTO series_schedule (series_id, rule_json)
     VALUES (?, ?)
     ON CONFLICT(series_id) DO UPDATE SET rule_json = excluded.rule_json`,
  ).bind(seriesId, ruleJson).run()

  await env.DB.prepare(
    `UPDATE series SET host_updated_at = ? WHERE id = ?`,
  ).bind(now, seriesId).run()

  return json({ ok: true })
}

// ── POST /api/host/:seriesId/skip-dates ───────────────────────────────────────

async function handleHostSkipDate(
  seriesId: string,
  request: Request,
  env: Env,
): Promise<Response> {
  const host = await requireHost(request, env.DB)
  if (!host) return err('Unauthorized', 401)
  if (!(await hostCanEdit(host, seriesId, env.DB))) return err('Forbidden', 403)

  let body: { date?: string; note?: string }
  try { body = await request.json() as { date?: string; note?: string } } catch { return err('Bad request', 400) }
  if (!body.date || !/^\d{4}-\d{2}-\d{2}$/.test(body.date)) return err('Missing or invalid date', 400)

  const id = crypto.randomUUID()
  const now = Math.floor(Date.now() / 1000)

  await env.DB.prepare(
    `INSERT INTO occurrence_exceptions (id, series_id, date, status, note, created_by, created_at)
     VALUES (?, ?, ?, 'skipped', ?, ?, ?)
     ON CONFLICT(series_id, date) DO UPDATE SET status = 'skipped', note = excluded.note`,
  ).bind(id, seriesId, body.date, body.note || null, host.id, now).run()

  await notifyReminderSubscribers(env, seriesId, body.date, 'skipped', body.note || null)

  return json({ ok: true })
}

// ── DELETE /api/host/:seriesId/skip-dates/:date ───────────────────────────────

async function handleHostUnskipDate(
  seriesId: string,
  date: string,
  request: Request,
  env: Env,
): Promise<Response> {
  const host = await requireHost(request, env.DB)
  if (!host) return err('Unauthorized', 401)
  if (!(await hostCanEdit(host, seriesId, env.DB))) return err('Forbidden', 403)

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return err('Invalid date', 400)

  await env.DB.prepare(
    `DELETE FROM occurrence_exceptions WHERE series_id = ? AND date = ? AND status = 'skipped'`,
  ).bind(seriesId, date).run()

  await notifyReminderSubscribers(env, seriesId, date, 'restored', null)

  return json({ ok: true })
}

// ── POST /api/host/:seriesId/end ──────────────────────────────────────────────

async function handleHostEndSeries(
  seriesId: string,
  request: Request,
  env: Env,
): Promise<Response> {
  const host = await requireHost(request, env.DB)
  if (!host) return err('Unauthorized', 401)
  if (!(await hostCanEdit(host, seriesId, env.DB))) return err('Forbidden', 403)

  let body: { note?: string } = {}
  try { body = await request.json() as { note?: string } } catch { /* note is optional */ }

  const today = todayPhoenix()
  const id = crypto.randomUUID()
  const now = Math.floor(Date.now() / 1000)

  await env.DB.prepare(
    `INSERT INTO occurrence_exceptions (id, series_id, date, status, note, created_by, created_at)
     VALUES (?, ?, ?, 'ended', ?, ?, ?)
     ON CONFLICT(series_id, date) DO UPDATE SET status = 'ended', note = excluded.note`,
  ).bind(id, seriesId, today, body.note || null, host.id, now).run()

  await env.DB.prepare(
    `UPDATE series SET status = 'ended', host_updated_at = ? WHERE id = ?`,
  ).bind(now, seriesId).run()

  await notifyReminderSubscribers(env, seriesId, today, 'ended', body.note || null)

  return json({ ok: true })
}
