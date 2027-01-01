/**
 * Host check-in sweep for Stagebase.
 *
 * runHostCheckinSweep() is called by the daily cron.
 *
 * Two check-in kinds:
 *   morning_after — sent the day after each occurrence, asks about the next
 *                   date that is on.
 *   week_before   — sent 7 days before an occurrence, only when the series has
 *                   no other date from today until then. A weekly mic gets the
 *                   morning-after the same week, so it gets no week-before.
 *
 * A date is "on" when its event is not cancelled and the series does not skip
 * it. The check-in token holds the date the host is asked about, because the
 * answer is applied to that date.
 *
 * Uses host_checkin_sends for idempotency — INSERT OR IGNORE prevents double
 * sends when the cron retries.
 *
 * Email only. SMS is blocked pending SMS_FROM_NUMBER provisioning.
 */

import { sendEmail } from './mandrill'
import { fmtDate, todayPhoenix } from './dates'
import { emailColorSchemeMeta, emailDarkStyles } from './email-styles'
import { NOT_SKIPPED_SQL } from './skipped'

// ── Time helpers (America/Phoenix, UTC-7, no DST) ─────────────────────────────

function addDays(yyyyMmDd: string, n: number): string {
  const [y, mo, d] = yyyyMmDd.split('-').map(Number)
  return new Date(Date.UTC(y, mo - 1, d + n)).toISOString().slice(0, 10)
}

/** Unix seconds of the midnight that ends this date in Phoenix (UTC-7). */
function endOfDayPhoenix(yyyyMmDd: string): number {
  const [y, mo, d] = yyyyMmDd.split('-').map(Number)
  return Date.UTC(y, mo - 1, d + 1, 7) / 1000
}

// ── Types ─────────────────────────────────────────────────────────────────────

type HostSeries = {
  series_id:      string
  series_name:    string
  host_id:        string
  host_name:      string
  host_email:     string
  checkin_email:  string | null
}

// ── Core sweep ────────────────────────────────────────────────────────────────

export async function runHostCheckinSweep(env: Env): Promise<void> {
  if (!env.MANDRILL_API_KEY) {
    console.log(JSON.stringify({ event: 'checkin_sweep_skip', reason: 'no_mandrill_key' }))
    return
  }

  const today     = todayPhoenix()
  const yesterday = addDays(today, -1)
  const weekAhead = addDays(today, 7)

  console.log(JSON.stringify({ event: 'checkin_sweep_start', today, yesterday, weekAhead }))

  // Find all series with an approved host, joined with host contact info.
  const { results: hostSeries } = await env.DB.prepare(`
    SELECT
      s.id        AS series_id,
      s.name      AS series_name,
      h.id        AS host_id,
      h.name      AS host_name,
      h.email     AS host_email,
      h.checkin_email
    FROM series s
    JOIN host_claims hc ON hc.series_id = s.id AND hc.status = 'approved'
    JOIN hosts h        ON h.id = hc.host_id
    WHERE s.status = 'active'
  `).all<HostSeries>()

  if (!hostSeries.length) {
    console.log(JSON.stringify({ event: 'checkin_sweep_done', sent: 0 }))
    return
  }

  // Each series' dates that are on, from yesterday, soonest first.
  const placeholders = hostSeries.map(() => '?').join(',')
  const { results: onDates } = await env.DB.prepare(`
    SELECT DISTINCT e.series_id, e.date FROM events e
    WHERE e.series_id IN (${placeholders}) AND e.date >= ? AND e.status != 'cancelled'
    ${NOT_SKIPPED_SQL}
    ORDER BY e.date ASC
  `).bind(...hostSeries.map((r: HostSeries) => r.series_id), yesterday)
    .all<{ series_id: string; date: string }>()

  let sent = 0
  for (const hs of hostSeries) {
    const dates = onDates
      .filter((r: { series_id: string }) => r.series_id === hs.series_id)
      .map((r: { date: string }) => r.date)
    const next = dates.find((d: string) => d >= today)
    if (!next) continue

    if (dates[0] === yesterday) {
      const ok = await sendCheckin(env, hs, {
        kind: 'morning_after', askDate: next, sendKey: yesterday,
        expiresAt: Math.floor(Date.now() / 1000) + 48 * 3600,
        expiryText: 'in 48 hours',
      })
      if (ok) sent++
    } else if (next === weekAhead) {
      const ok = await sendCheckin(env, hs, {
        kind: 'week_before', askDate: next, sendKey: next,
        expiresAt: endOfDayPhoenix(next),
        expiryText: `after ${fmtDate(next)}`,
      })
      if (ok) sent++
    }
  }

  console.log(JSON.stringify({ event: 'checkin_sweep_done', sent }))
}

type Checkin = {
  kind: 'morning_after' | 'week_before'
  askDate: string      // the date the host is asked about; the answer applies to it
  sendKey: string      // occurrence_date of the host_checkin_sends row (no double sends)
  expiresAt: number    // unix seconds
  expiryText: string   // "in 48 hours" | "after Thu Jan 14"
}

/** Create the link and send one check-in. False when already sent or refused. */
async function sendCheckin(env: Env, hs: HostSeries, c: Checkin): Promise<boolean> {
  const claimed = await env.DB.prepare(`
    INSERT OR IGNORE INTO host_checkin_sends
      (series_id, host_id, occurrence_date, kind, channel)
    VALUES (?, ?, ?, ?, 'email')
  `).bind(hs.series_id, hs.host_id, c.sendKey, c.kind).run()
  if (claimed.meta.changes === 0) return false

  const tokenId = crypto.randomUUID()
  await env.DB.prepare(`
    INSERT INTO host_checkin_tokens
      (id, host_id, series_id, occurrence_date, kind, expires_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).bind(tokenId, hs.host_id, hs.series_id, c.askDate, c.kind, c.expiresAt).run()

  const dateLabel = fmtDate(c.askDate)
  const email = {
    seriesName: hs.series_name,
    question: c.kind === 'morning_after'
      ? `Is it on for the next one, ${dateLabel}?`
      : `Is it happening on ${dateLabel}?`,
    expiryText: c.expiryText,
    checkinUrl: `https://stagebase.app/-/host/checkin/${tokenId}`,
  }
  const result = await sendEmail(env.MANDRILL_API_KEY!, {
    to: hs.checkin_email ?? hs.host_email, toName: hs.host_name,
    subject: `Is ${hs.series_name} on for ${dateLabel}?`,
    html: checkinHtml(email), text: checkinText(email),
    fromEmail: 'host@stagebase.app', fromName: 'Stagebase',
    tags: ['host-checkin', c.kind.replace('_', '-')],
  })
  console.log(JSON.stringify({
    event: 'checkin_send', kind: c.kind,
    series_id: hs.series_id, ok: result.ok,
    error: result.error ?? null,
  }))
  return result.ok
}

// ── Email templates ───────────────────────────────────────────────────────────

interface CheckinEmailOpts {
  seriesName: string
  question:   string   // "Is it on for the next one, Sun Dec 20?"
  expiryText: string   // "in 48 hours"
  checkinUrl: string
}

function checkinHtml(o: CheckinEmailOpts): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  ${emailColorSchemeMeta()}
  <title>${o.question}</title>
  <style>${emailDarkStyles()}</style>
</head>
<body class="sb-bg" style="font-family:system-ui,sans-serif;background-color:#ffffff;
  color:#1a1a1a;padding:24px;margin:0;">
  <div style="max-width:480px;margin:0 auto;">
    <p class="sb-eyebrow" style="color:#5252cc;font-size:13px;text-transform:uppercase;
      letter-spacing:1px;margin:0 0 12px;">Stagebase · host check-in</p>
    <h1 class="sb-text" style="font-size:22px;margin:0 0 8px;color:#1a1a1a;">
      ${o.seriesName}
    </h1>
    <p class="sb-muted" style="margin:0 0 24px;color:#575770;font-size:16px;">
      ${o.question}
    </p>
    <a class="sb-btn-primary" href="${o.checkinUrl}"
       style="display:inline-block;background-color:#6b6bf5;color:#ffffff;
         padding:12px 24px;border-radius:6px;text-decoration:none;
         font-weight:600;font-size:15px;border:3px solid #6b6bf5;">
      Report status
    </a>
    <p class="sb-muted" style="margin:24px 0 0;font-size:13px;color:#575770;">
      This link works without signing in and expires ${o.expiryText}.
    </p>
    <p style="margin:8px 0 0;font-size:12px;">
      <span class="sb-dimmed" style="color:#686880;">
        You're receiving this because you host ${o.seriesName} on Stagebase.
      </span>
    </p>
  </div>
</body>
</html>`
}

function checkinText(o: CheckinEmailOpts): string {
  return [
    `${o.seriesName} · Host check-in`,
    '',
    o.question,
    '',
    `Report status: ${o.checkinUrl}`,
    '',
    `This link works without signing in and expires ${o.expiryText}.`,
    `You're receiving this because you host ${o.seriesName} on Stagebase.`,
  ].join('\n')
}
