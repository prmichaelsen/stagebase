/**
 * og-handler.ts
 *
 * Two responsibilities:
 *
 * 1. handleOgRenderPage(url, env) — serve standalone HTML render pages at
 *    /og-render/home, /og-render/e/:seriesId, and /og-render/daily?date=YYYY-MM-DD.
 *    These are screenshotted by Browser Rendering. No React, no TanStack.
 *
 * 2. handleOgImage(request, url, env, ctx) — OG image endpoint.
 *    /og-home.png       → committed static home PNG from public/ (via ASSETS binding)
 *    /og/e/:id?v=:hash  → Browser Rendering pipeline with KV cache (30 days)
 *                         Falls back to static home PNG on any failure.
 *
 * KV key schema:
 *   og:v1:e:{seriesId}:{v}  → event card PNG, v = updated_at unix timestamp
 *
 * URL schema:
 *   GET /og-render/home             → home card HTML (for puppeteer preview)
 *   GET /og-render/e/:id            → event card HTML (queries D1 for series data)
 *   GET /og-render/daily?date=YYYY-MM-DD → daily Bluesky card HTML (queries D1)
 *   GET /og/e/:id?v=:ts             → event card PNG, version-keyed by updated_at
 *
 * Never return a non-image from /og/*  — fall back to static home PNG.
 */

import { startTimeOn } from './lib/seasonal.mjs'
import puppeteer from '@cloudflare/puppeteer'
import { renderHomeCard, renderEventCard, renderDailyCard, type DailyCardEvent } from './og-render'
import { renderEventSquareCard, type EventSquareCardData } from './og-render-square'
import { todayPhoenix } from './utils/event-generator'
import { NOT_SKIPPED_SQL } from './lib/skipped'

const SITE_ORIGIN = 'https://stagebase.app'
const KV_OG_TTL_S = 30 * 24 * 3600 // 30 days

// OG rate limit: applies only to uncached / Browser-Rendering requests.
// 20 per 60 seconds per IP stops crawlers from triggering many renders
// without blocking normal social-crawl traffic (which is served from KV).
const KV_OG_RL_PREFIX = 'og:rl:'
const OG_RL_LIMIT     = 20
const OG_RL_WINDOW_S  = 60

async function isOgRateLimited(kv: KVNamespace, ip: string): Promise<boolean> {
  const key = `${KV_OG_RL_PREFIX}${ip}`
  const val = await kv.get(key)
  const count = val ? parseInt(val, 10) : 0
  if (count >= OG_RL_LIMIT) return true
  await kv.put(key, String(count + 1), { expirationTtl: OG_RL_WINDOW_S })
  return false
}

// 1×1 transparent PNG — absolute last resort so /og/* always returns image/png.
const TINY_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xde, 0x00, 0x00, 0x00,
  0x0c, 0x49, 0x44, 0x41, 0x54, 0x08, 0xd7, 0x63, 0xf8, 0xcf, 0xc0, 0x00,
  0x00, 0x00, 0x02, 0x00, 0x01, 0xe2, 0x21, 0xbc, 0x33, 0x00, 0x00, 0x00,
  0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
])

async function fetchStaticHomePng(env?: Env): Promise<Response> {
  const STATIC_URL = `${SITE_ORIGIN}/og-home.png`

  // 1. CF Workers Assets binding — most reliable for internal subrequests
  if (env?.ASSETS) {
    try {
      const r = await env.ASSETS.fetch(new Request(STATIC_URL))
      if (r.ok) {
        const data = await r.arrayBuffer()
        return new Response(data, {
          headers: {
            'Content-Type':  'image/png',
            'Cache-Control': `public, max-age=${KV_OG_TTL_S}, s-maxage=${KV_OG_TTL_S}`,
            'X-OG-Cache':    'STATIC',
          },
        })
      }
    } catch (err) {
      console.error('[og-handler] ASSETS.fetch failed:', err)
    }
  }

  // 2. HTTP subrequest fallback
  try {
    const r = await fetch(STATIC_URL)
    if (r.ok) {
      const data = await r.arrayBuffer()
      return new Response(data, {
        headers: {
          'Content-Type':  'image/png',
          'Cache-Control': `public, max-age=${KV_OG_TTL_S}, s-maxage=${KV_OG_TTL_S}`,
          'X-OG-Cache':    'STATIC',
        },
      })
    }
  } catch (err) {
    console.error('[og-handler] fetchStaticHomePng HTTP subrequest failed:', err)
  }

  // 3. Last resort — 1×1 PNG so /og/* always returns image/png
  return new Response(TINY_PNG, {
    headers: { 'Content-Type': 'image/png', 'Cache-Control': 'no-cache', 'X-OG-Cache': 'FALLBACK' },
  })
}

// ── Render page handler ──────────────────────────────────────────────────────

export async function handleOgRenderPage(url: URL, env: Env): Promise<Response | null> {
  const path = url.pathname

  if (path === '/og-render/home') {
    return new Response(renderHomeCard(), {
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    })
  }

  const eventMatch = path.match(/^\/og-render\/e\/([^/]+)$/)
  if (eventMatch) {
    const seriesId = eventMatch[1]
    const row = await env.DB
      .prepare(`
        SELECT s.id, s.name, s.category, s.rrule, s.start_time, s.seasonal_start, s.source_url,
               v.name AS venue_name, v.city AS venue_city,
               e.date AS next_date
        FROM series s
        JOIN venues v ON v.id = s.venue_id
        LEFT JOIN (
          SELECT e.series_id, MIN(e.date) AS date
          FROM events e
          WHERE e.date >= ? AND e.status != 'cancelled' ${NOT_SKIPPED_SQL}
          GROUP BY e.series_id
        ) e ON e.series_id = s.id
        WHERE s.id = ?
      `)
      .bind(todayPhoenix(), seriesId)
      .first<{
        id: string; name: string; category: string; rrule: string | null
        start_time: string | null; seasonal_start: string | null; source_url: string
        venue_name: string; venue_city: string; next_date: string | null
      }>()

    if (!row) {
      return new Response('Series not found', { status: 404 })
    }

    const html = renderEventCard({
      name:       row.name,
      category:   row.category,
      venue_name: row.venue_name,
      venue_city: row.venue_city,
      date:       row.next_date ?? todayPhoenix(),
      start_time: startTimeOn(row.next_date ?? todayPhoenix(), row.start_time, row.seasonal_start),
      rrule:      row.rrule,
    })

    return new Response(html, {
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    })
  }

  // /og-render/daily?date=YYYY-MM-DD  — daily Bluesky card
  if (path === '/og-render/daily') {
    const date = url.searchParams.get('date') ?? todayPhoenix()
    // Validate date format
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return new Response('Bad date', { status: 400 })
    }
    const { results: events } = await env.DB
      .prepare(`
        SELECT e.name, e.start_time, e.category, v.name AS venue_name
        FROM events e
        JOIN venues v ON v.id = e.venue_id
        WHERE e.date = ? AND e.status != 'cancelled' ${NOT_SKIPPED_SQL}
        ORDER BY e.start_time ASC NULLS LAST
        LIMIT 8
      `)
      .bind(date)
      .all<DailyCardEvent>()

    if (!events.length) {
      return new Response('No events', { status: 404 })
    }

    return new Response(renderDailyCard(events, date), {
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    })
  }

  // /og-render/event-square?date=YYYY-MM-DD&idx=N — per-event square card
  if (path === '/og-render/event-square') {
    const date = url.searchParams.get('date') ?? todayPhoenix()
    const idx  = parseInt(url.searchParams.get('idx') ?? '0', 10)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(idx) || idx < 0) {
      return new Response('Bad params', { status: 400 })
    }
    // Filter must match cron-handler.ts so idx is consistent across both queries.
    // Unverified events are excluded from Bluesky posts.
    const row = await env.DB
      .prepare(`
        SELECT e.name, e.category, e.start_time, e.status,
               v.name AS venue_name, v.city AS venue_city,
               s.cost_kind, s.cover_amount
        FROM events e
        JOIN venues v ON v.id = e.venue_id
        LEFT JOIN series s ON s.id = e.series_id
        WHERE e.date = ? AND e.status IN ('confirmed', 'likely') ${NOT_SKIPPED_SQL}
        ORDER BY e.start_time ASC NULLS LAST
        LIMIT 1 OFFSET ?
      `)
      .bind(date, idx)
      .first<EventSquareCardData & { date?: never }>()

    if (!row) {
      return new Response('Event not found', { status: 404 })
    }

    const html = renderEventSquareCard({ ...row, date })
    return new Response(html, {
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    })
  }

  return null // not an OG render path
}

// ── OG image handler ─────────────────────────────────────────────────────────

export async function handleOgImage(
  request: Request,
  url: URL,
  env: Env,
  ctx: ExecutionContext,
): Promise<Response | null> {
  const path = url.pathname

  // /og/e/:seriesId — Browser Rendering pipeline with static-PNG fallback
  const eventMatch = path.match(/^\/og\/e\/([^/]+)$/)
  if (!eventMatch) return null

  const seriesId = eventMatch[1]
  const v        = url.searchParams.get('v') ?? '0'
  // v2: cache prefix bumped to bust all og:v1 entries after font-fit fix
  const kvKey    = `og:v2:e:${seriesId}:${v}`
  const renderUrl = `${SITE_ORIGIN}/og-render/e/${seriesId}`

  // 1. Cache hit — serve from KV without counting against rate limit.
  //    Cached hits don't use Browser Rendering, so they're cheap.
  const cached = await env.KV.get(kvKey, 'arrayBuffer')
  if (cached) {
    return new Response(cached, {
      headers: {
        'Content-Type':  'image/png',
        'Cache-Control': `public, max-age=${KV_OG_TTL_S}, s-maxage=${KV_OG_TTL_S}`,
        'X-OG-Cache':    'HIT',
      },
    })
  }

  // 2. Rate-limit uncached render requests (they trigger Browser Rendering).
  //    Cached hits (above) are exempt — they cost nothing.
  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown'
  if (await isOgRateLimited(env.KV, ip)) {
    console.log(JSON.stringify({ event: 'og_rate_limited_429', path, ip }))
    // /og/* must always return image/png — return a small placeholder PNG
    // with a Retry-After header instead of a JSON 429.
    const headers = new Headers({
      'Content-Type':  'image/png',
      'Retry-After':   String(OG_RL_WINDOW_S),
      'Cache-Control': 'no-store',
    })
    return new Response(
      new Uint8Array([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
        0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
        0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xde, 0x00, 0x00, 0x00,
        0x0c, 0x49, 0x44, 0x41, 0x54, 0x08, 0xd7, 0x63, 0xf8, 0xcf, 0xc0, 0x00,
        0x00, 0x00, 0x02, 0x00, 0x01, 0xe2, 0x21, 0xbc, 0x33, 0x00, 0x00, 0x00,
        0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
      ]),
      { status: 429, headers },
    )
  }

  // 3. No BROWSER binding — fall back to static home PNG.
  //    Wrangler binding key: "browser": {"binding": "BROWSER"}
  if (!env.BROWSER) {
    console.warn('[og-handler] BROWSER binding not configured — serving static home PNG fallback')
    return fetchStaticHomePng(env)
  }

  // 3. Browser Rendering → KV
  let png: ArrayBuffer
  try {
    const browser = await puppeteer.launch(env.BROWSER)
    try {
      const page = await browser.newPage()
      await page.setViewport({ width: 1200, height: 630 })
      await page.goto(renderUrl, { waitUntil: 'networkidle0', timeout: 20_000 })
      // Wait for the font-fit script to finish (sets data-ready="1" on <html>).
      // Fallback: proceed after 5s even without the flag (home card, error pages).
      await page.waitForFunction(
        `document.documentElement.dataset.ready==='1'`,
        { timeout: 5_000 },
      ).catch(() => {})
      png = await page.screenshot({ type: 'png' }) as unknown as ArrayBuffer
    } finally {
      await browser.close()
    }
  } catch (err) {
    console.error('[og-handler] render failed:', err)
    return fetchStaticHomePng(env)
  }

  ctx.waitUntil(
    env.KV.put(kvKey, png, { expirationTtl: KV_OG_TTL_S }),
  )

  return new Response(png, {
    headers: {
      'Content-Type':  'image/png',
      'Cache-Control': `public, max-age=${KV_OG_TTL_S}, s-maxage=${KV_OG_TTL_S}`,
      'X-OG-Cache':    'MISS',
    },
  })
}
