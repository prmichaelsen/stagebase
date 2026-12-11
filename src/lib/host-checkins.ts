/**
 * Host check-in sweep for Stagebase.
 *
 * runHostCheckinSweep() is called by the daily cron.
 *
 * Two check-in kinds:
 *   morning_after — sent the day after each occurrence (confirms the next one)
 *   week_before   — sent 7 days before an occurrence, but only for series
 *                   whose cadence is longer than weekly (i.e., yesterday is
 *                   NOT an occurrence date for that series). Weekly mics get
 *                   the morning-after the same week; no extra week-before.
 *
 * Uses host_checkin_sends for idempotency — INSERT OR IGNORE prevents double
 * sends when the cron retries.
 *
 * Email only. SMS is blocked pending SMS_FROM_NUMBER provisioning.
 */

import { sendEmail } from './mandrill'

// ── Time helpers (America/Phoenix, UTC-7, no DST) ─────────────────────────────

function todayPhoenix(): string {
  const utc = new Date()
  const phxMs = utc.getTime() - 7 * 60 * 60 * 1000
  return new Date(phxMs).toISOString().slice(0, 10)
}

function addDays(yyyyMmDd: string, n: number): string {
  const [y, mo, d] = yyyyMmDd.split('-').map(Number)
  return new Date(Date.UTC(y, mo - 1, d + n)).toISOString().slice(0, 10)
}

/** "Sun Dec 20" */
function friendlyDate(yyyyMmDd: string): string {
  const days   = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat']
  const months = ['Jan','Feb','Mar','Apr','May','Jun',
                  'Jul','Aug','Sep','Oct','Nov','Dec']
  const [y, mo, d] = yyyyMmDd.split('-').map(Number)
  const dt = new Date(Date.UTC(y, mo - 1, d, 12))
  return `${days[dt.getUTCDay()]} ${months[dt.getUTCMonth()]} ${dt.getUTCDate()}`
}

/** "6:30 PM" from "18:30" */
function fmt12h(hhmm: string | null): string | null {
  if (!hhmm) return null
  const [h, m] = hhmm.split(':').map(Number)
  const period = h < 12 ? 'AM' : 'PM'
  const h12 = h % 12 || 12
  return `${h12}:${String(m).padStart(2, '0')} ${period}`
}

// ── Types ─────────────────────────────────────────────────────────────────────

type HostSeries = {
  series_id:      string
  series_name:    string
  start_time:     string | null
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
      s.start_time,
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

  const seriesIds = hostSeries.map((r: HostSeries) => r.series_id)

  // Find which of these series had an occurrence yesterday (morning-after candidates)
  const placeholders = seriesIds.map(() => '?').join(',')
  const { results: yesterdayEvents } = await env.DB.prepare(`
    SELECT DISTINCT series_id FROM events
    WHERE series_id IN (${placeholders}) AND date = ?
  `).bind(...seriesIds, yesterday).all<{ series_id: string }>()
  const morningAfterSet = new Set(
    yesterdayEvents.map((r: { series_id: string }) => r.series_id),
  )

  // Find which had an occurrence today+7 (week-before candidates)
  const { results: weekAheadEvents } = await env.DB.prepare(`
    SELECT DISTINCT series_id FROM events
    WHERE series_id IN (${placeholders}) AND date = ?
  `).bind(...seriesIds, weekAhead).all<{ series_id: string }>()
  const weekBeforeSet = new Set(
    weekAheadEvents.map((r: { series_id: string }) => r.series_id),
  )

  let sent = 0

  for (const hs of hostSeries) {
    const toEmail = hs.checkin_email ?? hs.host_email
    const isMorningAfter = morningAfterSet.has(hs.series_id)
    const isWeekBefore   = weekBeforeSet.has(hs.series_id) && !isMorningAfter

    // ── morning-after ───────────────────────────────────────────────────────
    if (isMorningAfter) {
      const tokenId = crypto.randomUUID()
      const checkinUrl = `https://stagebase.app/-/host/checkin/${tokenId}`
      // expires 48h after the occurrence date (the morning-after day + 1 day)
      const expiresAt = Math.floor(Date.now() / 1000) + 48 * 3600

      const tryInsertSend = await env.DB.prepare(`
        INSERT OR IGNORE INTO host_checkin_sends
          (series_id, host_id, occurrence_date, kind, channel)
        VALUES (?, ?, ?, 'morning_after', 'email')
      `).bind(hs.series_id, hs.host_id, yesterday).run()

      if (tryInsertSend.meta.changes === 0) {
        // Already sent
        continue
      }

      // Create the check-in token
      await env.DB.prepare(`
        INSERT INTO host_checkin_tokens
          (id, host_id, series_id, occurrence_date, kind, expires_at)
        VALUES (?, ?, ?, ?, 'morning_after', ?)
      `).bind(tokenId, hs.host_id, hs.series_id, yesterday, expiresAt).run()

      const dateLabel   = friendlyDate(yesterday)
      const nextDateLabel = friendlyDate(weekAhead)
      const timeLabel   = fmt12h(hs.start_time)
      const nextLine    = timeLabel
        ? `${nextDateLabel}, ${timeLabel} as usual`
        : nextDateLabel

      const subject = `Is ${hs.series_name} on for ${nextDateLabel}?`
      const html = checkinHtml({
        hostName: hs.host_name,
        seriesName: hs.series_name,
        question: `Is it on for the next one, ${nextDateLabel}?`,
        nextLine,
        dateLabel,
        checkinUrl,
      })
      const text = checkinText({
        hostName: hs.host_name,
        seriesName: hs.series_name,
        question: `Is it on for the next one, ${nextDateLabel}?`,
        checkinUrl,
      })

      const result = await sendEmail(env.MANDRILL_API_KEY, {
        to: toEmail, toName: hs.host_name, subject, html, text,
        fromEmail: 'host@stagebase.app', fromName: 'Stagebase',
        tags: ['host-checkin', 'morning-after'],
      })
      console.log(JSON.stringify({
        event: 'checkin_send', kind: 'morning_after',
        series_id: hs.series_id, ok: result.ok,
        error: result.error ?? null,
      }))
      if (result.ok) sent++
    }

    // ── week-before ─────────────────────────────────────────────────────────
    if (isWeekBefore) {
      const tokenId = crypto.randomUUID()
      const checkinUrl = `https://stagebase.app/-/host/checkin/${tokenId}`
      // expires at midnight after the occurrence date
      const [y, mo, d] = weekAhead.split('-').map(Number)
      const expiresAt = Math.floor(Date.UTC(y, mo - 1, d + 1) / 1000)

      const tryInsertSend = await env.DB.prepare(`
        INSERT OR IGNORE INTO host_checkin_sends
          (series_id, host_id, occurrence_date, kind, channel)
        VALUES (?, ?, ?, 'week_before', 'email')
      `).bind(hs.series_id, hs.host_id, weekAhead).run()

      if (tryInsertSend.meta.changes === 0) {
        continue
      }

      await env.DB.prepare(`
        INSERT INTO host_checkin_tokens
          (id, host_id, series_id, occurrence_date, kind, expires_at)
        VALUES (?, ?, ?, ?, 'week_before', ?)
      `).bind(tokenId, hs.host_id, hs.series_id, weekAhead, expiresAt).run()

      const dateLabel = friendlyDate(weekAhead)
      const timeLabel = fmt12h(hs.start_time)
      const nextLine  = timeLabel
        ? `${dateLabel}, ${timeLabel} as usual`
        : dateLabel

      const subject = `Is ${hs.series_name} on for ${dateLabel}?`
      const html = checkinHtml({
        hostName: hs.host_name,
        seriesName: hs.series_name,
        question: `Is it happening on ${dateLabel}?`,
        nextLine,
        dateLabel,
        checkinUrl,
      })
      const text = checkinText({
        hostName: hs.host_name,
        seriesName: hs.series_name,
        question: `Is it happening on ${dateLabel}?`,
        checkinUrl,
      })

      const result = await sendEmail(env.MANDRILL_API_KEY, {
        to: toEmail, toName: hs.host_name, subject, html, text,
        fromEmail: 'host@stagebase.app', fromName: 'Stagebase',
        tags: ['host-checkin', 'week-before'],
      })
      console.log(JSON.stringify({
        event: 'checkin_send', kind: 'week_before',
        series_id: hs.series_id, ok: result.ok,
        error: result.error ?? null,
      }))
      if (result.ok) sent++
    }
  }

  console.log(JSON.stringify({ event: 'checkin_sweep_done', sent }))
}

// ── Email templates ───────────────────────────────────────────────────────────

interface CheckinEmailOpts {
  hostName:   string
  seriesName: string
  question:   string   // "Is it on for the next one, Sun Dec 20?"
  nextLine:   string   // "Sun Dec 20, 6:30 PM as usual"
  dateLabel:  string   // "Sun Dec 20"
  checkinUrl: string
}

function checkinHtml(o: CheckinEmailOpts): string {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>${o.question}</title></head>
<body style="font-family:system-ui,sans-serif;background:#0f0f11;color:#e8e8ea;
  padding:24px;margin:0;">
  <div style="max-width:480px;margin:0 auto;">
    <p style="color:#8080ff;font-size:13px;text-transform:uppercase;
      letter-spacing:1px;margin:0 0 12px;">Stagebase · host check-in</p>
    <h1 style="font-size:22px;margin:0 0 8px;color:#e8e8ea;">
      ${o.seriesName}
    </h1>
    <p style="margin:0 0 24px;color:#a0a0b8;font-size:16px;">
      ${o.question}
    </p>
    <a href="${o.checkinUrl}"
       style="display:inline-block;background:#6b6bf5;color:#fff;
         padding:12px 24px;border-radius:6px;text-decoration:none;
         font-weight:600;font-size:15px;">
      Report status
    </a>
    <p style="margin:24px 0 0;font-size:13px;color:#a0a0b8;">
      This link works without signing in and expires after ${o.dateLabel}.
    </p>
    <p style="margin:8px 0 0;font-size:12px;color:#555570;">
      You're receiving this because you host ${o.seriesName} on Stagebase.
    </p>
  </div>
</body>
</html>`
}

function checkinText(o: { hostName: string; seriesName: string; question: string; checkinUrl: string }): string {
  return [
    `${o.seriesName} · Host check-in`,
    '',
    o.question,
    '',
    `Report status: ${o.checkinUrl}`,
    '',
    "This link works without signing in.",
    `You're receiving this because you host ${o.seriesName} on Stagebase.`,
  ].join('\n')
}
