/**
 * Reminder dispatch logic for Stagebase.
 *
 * runReminderSweep() is called by the 15-min cron.
 * notifyReminderSubscribers() is called by listings.mjs via
 *   the /api/notify-change endpoint whenever a series status/time changes.
 */

import { sendEmail, sendSms } from './mandrill'
import { reserveSms } from './sms-cap'
import { fmtTime } from './dates'
import { NOT_SKIPPED_SQL } from './skipped'
import { emailColorSchemeMeta, emailDarkStyles } from './email-styles'

// ── Types ─────────────────────────────────────────────────────────────────────

interface ReminderRow {
  reminder_id: string
  subscriber_id: string
  subscriber_email: string | null
  subscriber_phone: string | null
  tcpa_consent: number
  series_id: string
  series_name: string
  venue_name: string | null
  occurrence_date: string   // which occurrence this reminder covers
  event_start_time: string | null
  event_status: string
  channel: string
  lead: string
  unsub_token: string
}

// ── Time helpers (America/Phoenix, UTC-7, no DST) ─────────────────────────────

function nowPhoenixHHMM(): string {
  const utc = new Date()
  const phxMs = utc.getTime() - 7 * 60 * 60 * 1000
  const phx = new Date(phxMs)
  return `${String(phx.getUTCHours()).padStart(2, '0')}:${String(phx.getUTCMinutes()).padStart(2, '0')}`
}

function todayPhoenix(): string {
  const utc = new Date()
  const phxMs = utc.getTime() - 7 * 60 * 60 * 1000
  const phx = new Date(phxMs)
  return phx.toISOString().slice(0, 10)
}

/** Returns the next-15-min window end as HH:MM in Phoenix time. */
function next15MinPhoenix(): string {
  const utc = new Date()
  const phxMs = utc.getTime() - 7 * 60 * 60 * 1000 + 15 * 60 * 1000
  const phx = new Date(phxMs)
  return `${String(phx.getUTCHours()).padStart(2, '0')}:${String(phx.getUTCMinutes()).padStart(2, '0')}`
}

/** Given HH:MM start_time, subtract `minutes` and return HH:MM. */
function subtractMinutes(hhmm: string, minutes: number): string {
  const [h, m] = hhmm.split(':').map(Number)
  const total = h * 60 + m - minutes
  const h2 = Math.floor(((total % 1440) + 1440) % 1440 / 60)
  const m2 = ((total % 1440) + 1440) % 60
  return `${String(h2).padStart(2, '0')}:${String(m2).padStart(2, '0')}`
}

/** Human-friendly date, e.g. "Sun Dec 20". */
function friendlyDate(yyyyMmDd: string): string {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const [y, mo, d] = yyyyMmDd.split('-').map(Number)
  const dt = new Date(Date.UTC(y, mo - 1, d, 12))
  return `${days[dt.getUTCDay()]} ${months[mo - 1]} ${d}`
}

// ── nanoid (8-char) ───────────────────────────────────────────────────────────

function nanoid8(): string {
  const arr = new Uint8Array(16)
  crypto.getRandomValues(arr)
  return Array.from(arr, b => b.toString(16).padStart(2, '0')).join('').slice(0, 8)
}

// ── Email templates ───────────────────────────────────────────────────────────

function reminderEmailHtml(opts: {
  eventName: string
  venueName: string | null
  date: string
  startTime: string | null
  unsubUrl: string
}): string {
  const when = opts.startTime
    ? `${friendlyDate(opts.date)} at ${fmtTime(opts.startTime)}`
    : friendlyDate(opts.date)
  const where = opts.venueName ?? 'your venue'

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  ${emailColorSchemeMeta()}
  <title>Reminder: ${opts.eventName}</title>
  <style>${emailDarkStyles()}</style>
</head>
<body class="sb-bg" style="font-family:system-ui,sans-serif;background-color:#ffffff;
  color:#1a1a1a;padding:24px;margin:0;">
  <div style="max-width:480px;margin:0 auto;">
    <p class="sb-eyebrow" style="color:#5252cc;font-size:13px;text-transform:uppercase;
      letter-spacing:1px;margin:0 0 12px;">Stagebase reminder</p>
    <h1 class="sb-text" style="font-size:22px;margin:0 0 8px;color:#1a1a1a;">
      ${opts.eventName}
    </h1>
    <p class="sb-muted" style="margin:0 0 4px;color:#575770;font-size:16px;">
      ${when}
    </p>
    <p class="sb-muted" style="margin:0 0 24px;color:#575770;font-size:16px;">
      ${where}
    </p>
    <a class="sb-btn-primary" href="https://stagebase.app"
       style="display:inline-block;background-color:#6b6bf5;color:#ffffff;
         padding:10px 20px;border-radius:6px;text-decoration:none;
         font-weight:600;font-size:15px;border:3px solid #6b6bf5;">
      View on Stagebase
    </a>
    <p style="margin:32px 0 0;font-size:12px;">
      <a class="sb-dimmed-link" href="${opts.unsubUrl}"
         style="color:#575770;text-decoration:underline;">Unsubscribe from this reminder</a>
    </p>
  </div>
</body>
</html>`
}

function reminderEmailText(opts: {
  eventName: string
  venueName: string | null
  date: string
  startTime: string | null
  unsubUrl: string
}): string {
  const when = opts.startTime
    ? `${friendlyDate(opts.date)} at ${fmtTime(opts.startTime)}`
    : friendlyDate(opts.date)
  const where = opts.venueName ?? 'your venue'
  return [
    `Stagebase reminder: ${opts.eventName}`,
    `${when} at ${where}`,
    '',
    'View: https://stagebase.app',
    '',
    `Unsubscribe: ${opts.unsubUrl}`,
  ].join('\n')
}

function reminderSmsText(opts: {
  eventName: string
  venueName: string | null
  date: string
  startTime: string | null
  unsubUrl: string
}): string {
  const when = opts.startTime
    ? `${friendlyDate(opts.date)} at ${fmtTime(opts.startTime)}`
    : friendlyDate(opts.date)
  const where = opts.venueName ? ` @ ${opts.venueName}` : ''
  return `Stagebase: ${opts.eventName} is ${when}${where}. stagebase.app | STOP to unsub`
}

// ── Main sweep ────────────────────────────────────────────────────────────────

export async function runReminderSweep(env: Env): Promise<void> {
  if (!env.MANDRILL_API_KEY) {
    console.log(JSON.stringify({ event: 'reminder_sweep_skip', reason: 'no MANDRILL_API_KEY' }))
    return
  }

  const today = todayPhoenix()
  const nowHHMM = nowPhoenixHHMM()
  const next15HHMM = next15MinPhoenix()

  console.log(JSON.stringify({ event: 'reminder_sweep_start', today, nowHHMM, next15HHMM }))

  // Load all active reminders for events happening today (or for 'every time' reminders
  // where the series has an event today), that haven't been sent yet.
  //
  // We join: reminders → subscribers → series → events (for today)
  // Then filter by lead time window client-side (string comparison is fine for HH:MM).
  const { results: rows } = await env.DB.prepare(`
    SELECT
      r.id AS reminder_id,
      r.subscriber_id,
      sub.email AS subscriber_email,
      sub.phone AS subscriber_phone,
      sub.tcpa_consent,
      r.series_id,
      s.name AS series_name,
      v.name AS venue_name,
      e.date AS occurrence_date,
      e.start_time AS event_start_time,
      e.status AS event_status,
      r.channel,
      r.lead,
      r.unsub_token
    FROM reminders r
    JOIN subscribers sub ON sub.id = r.subscriber_id
    JOIN series s ON s.id = r.series_id
    JOIN venues v ON v.id = s.venue_id
    -- Join events for today only (occurrence_date null = every time, matches any event today)
    JOIN events e ON e.series_id = r.series_id
      AND e.date = ?
      AND e.status != 'cancelled'
      ${NOT_SKIPPED_SQL}
    -- Match: specific occurrence OR recurring (occurrence_date IS NULL)
    WHERE (r.occurrence_date = ? OR r.occurrence_date IS NULL)
    AND r.unsubscribed_at IS NULL
    -- Exclude already-sent combinations
    AND NOT EXISTS (
      SELECT 1 FROM reminder_sends rs
      WHERE rs.reminder_id = r.id
        AND rs.occurrence_date = e.date
        AND rs.channel = CASE
          WHEN r.channel = 'email' THEN 'email'
          WHEN r.channel = 'sms' THEN 'sms'
          ELSE rs.channel  -- 'both' checked per channel separately
        END
    )
  `).bind(today, today).all<ReminderRow>()

  let sent = 0
  let skipped = 0

  for (const row of rows) {
    // Skip cancelled/ended events
    if (row.event_status === 'cancelled') { skipped++; continue }

    // Check if reminder is due in the current 15-min window
    const due = isReminderDue(row, nowHHMM, next15HHMM)
    if (!due) { skipped++; continue }

    const unsubUrl = `https://stagebase.app/api/unsubscribe?token=${row.unsub_token}`
    const emailOpts = {
      eventName: row.series_name,
      venueName: row.venue_name,
      date: row.occurrence_date,
      startTime: row.event_start_time,
      unsubUrl,
    }
    const subject = `Reminder: ${row.series_name} is ${
      row.event_start_time
        ? `tonight at ${fmtTime(row.event_start_time)}`
        : friendlyDate(row.occurrence_date)
    }`

    const channels = row.channel === 'both' ? ['email', 'sms'] : [row.channel]

    for (const ch of channels) {
      // Check if this channel was already sent
      const alreadySent = await env.DB.prepare(`
        SELECT 1 FROM reminder_sends
        WHERE reminder_id = ? AND occurrence_date = ? AND channel = ?
      `).bind(row.reminder_id, row.occurrence_date, ch).first()
      if (alreadySent) continue

      let result: { ok: boolean; error?: string }

      if (ch === 'email' && row.subscriber_email) {
        result = await sendEmail(env.MANDRILL_API_KEY!, {
          to: row.subscriber_email,
          subject,
          html: reminderEmailHtml(emailOpts),
          text: reminderEmailText(emailOpts),
          tags: ['reminder', 'event'],
          headers: {
            'List-Unsubscribe': `<${unsubUrl}>`,
            'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
          },
        })
      } else if (ch === 'sms' && row.subscriber_phone && env.SMS_FROM_NUMBER
                 && row.tcpa_consent === 1) {
        // Daily cap: past it, no text goes out; the email half of 'both'
        // is unaffected because each channel is its own loop pass.
        if (!(await reserveSms(env))) continue
        result = await sendSms(env.MANDRILL_API_KEY!, {
          to: row.subscriber_phone,
          fromNumber: env.SMS_FROM_NUMBER,
          body: reminderSmsText(emailOpts),
        })
      } else {
        continue
      }

      const sendId = `snd_${nanoid8()}`
      await env.DB.prepare(`
        INSERT OR IGNORE INTO reminder_sends
          (id, reminder_id, occurrence_date, channel, sent_at, status, error_msg)
        VALUES (?, ?, ?, ?, unixepoch(), ?, ?)
      `).bind(
        sendId, row.reminder_id, row.occurrence_date, ch,
        result.ok ? 'sent' : 'failed',
        result.ok ? null : (result.error ?? 'unknown'),
      ).run()

      if (result.ok) sent++
      else {
        skipped++
        console.error(JSON.stringify({
          event: 'reminder_send_failed', channel: ch,
          reminder_id: row.reminder_id, error: result.error,
        }))
      }
    }
  }

  console.log(JSON.stringify({ event: 'reminder_sweep_done', sent, skipped }))
}

function isReminderDue(
  row: ReminderRow,
  nowHHMM: string,
  next15HHMM: string,
): boolean {
  if (row.lead === 'morning') {
    // Due at 10:00 AM Phoenix — fires in the 09:45–10:00 window
    const dueTime = '10:00'
    return nowHHMM <= dueTime && dueTime <= next15HHMM
  }

  if (row.lead === '2h') {
    if (!row.event_start_time) return false
    // Due at start_time - 2h
    const dueTime = subtractMinutes(row.event_start_time, 120)
    return nowHHMM <= dueTime && dueTime <= next15HHMM
  }

  return false
}

// ── Change notices ────────────────────────────────────────────────────────────

export async function notifyReminderSubscribers(
  env: Env,
  seriesId: string,
  occurrenceDate: string | null,
  change: string,
  note: string | null,
): Promise<void> {
  if (!env.MANDRILL_API_KEY) return

  // Find all active subscribers for this series
  type SubRow = {
    subscriber_email: string | null
    subscriber_phone: string | null
    tcpa_consent: number
    series_name: string
    venue_name: string | null
    channel: string
    unsub_token: string
  }
  const { results: subs } = await env.DB.prepare(`
    SELECT sub.email AS subscriber_email,
           sub.phone AS subscriber_phone,
           sub.tcpa_consent,
           s.name AS series_name,
           v.name AS venue_name,
           r.channel,
           r.unsub_token
    FROM reminders r
    JOIN subscribers sub ON sub.id = r.subscriber_id
    JOIN series s ON s.id = r.series_id
    JOIN venues v ON v.id = s.venue_id
    WHERE r.series_id = ?
    AND r.unsubscribed_at IS NULL
    AND (r.occurrence_date = ? OR r.occurrence_date IS NULL OR ? IS NULL)
  `).bind(seriesId, occurrenceDate, occurrenceDate).all<SubRow>()

  for (const sub of subs) {
    const unsubUrl = `https://stagebase.app/api/unsubscribe?token=${sub.unsub_token}`
    const dateStr = occurrenceDate ? ` on ${friendlyDate(occurrenceDate)}` : ''
    const noteStr = note ? ` Note: ${note}` : ''
    const subject = `Update: ${sub.series_name}${dateStr}`
    const body = `The status of ${sub.series_name}${dateStr} has changed: ${change}.${noteStr}`

    if ((sub.channel === 'email' || sub.channel === 'both') && sub.subscriber_email) {
      const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  ${emailColorSchemeMeta()}
  <title>${subject}</title>
  <style>${emailDarkStyles()}</style>
</head>
<body class="sb-bg" style="font-family:system-ui,sans-serif;background-color:#ffffff;
  color:#1a1a1a;padding:24px;margin:0;">
  <div style="max-width:480px;margin:0 auto;">
    <p class="sb-eyebrow" style="color:#5252cc;font-size:13px;text-transform:uppercase;
      letter-spacing:1px;margin:0 0 12px;">Stagebase update</p>
    <h1 class="sb-text" style="font-size:20px;margin:0 0 12px;color:#1a1a1a;">${sub.series_name}</h1>
    <p class="sb-muted" style="margin:0 0 24px;color:#575770;font-size:16px;">${body}</p>
    <a class="sb-btn-primary" href="https://stagebase.app"
      style="display:inline-block;background-color:#6b6bf5;color:#ffffff;
        padding:10px 20px;border-radius:6px;text-decoration:none;font-weight:600;
        font-size:15px;border:3px solid #6b6bf5;">
      View on Stagebase</a>
    <p style="margin:32px 0 0;font-size:12px;">
      <a class="sb-dimmed-link" href="${unsubUrl}"
        style="color:#575770;text-decoration:underline;">Unsubscribe</a></p>
  </div>
</body>
</html>`
      await sendEmail(env.MANDRILL_API_KEY!, {
        to: sub.subscriber_email, subject,
        html, text: `${body}\n\nView: https://stagebase.app\nUnsubscribe: ${unsubUrl}`,
        tags: ['change-notice'],
        headers: {
          'List-Unsubscribe': `<${unsubUrl}>`,
          'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        },
      })
    }

    if ((sub.channel === 'sms' || sub.channel === 'both')
        && sub.subscriber_phone && env.SMS_FROM_NUMBER && sub.tcpa_consent === 1
        && (await reserveSms(env))) {
      const sms = await sendSms(env.MANDRILL_API_KEY!, {
        to: sub.subscriber_phone,
        fromNumber: env.SMS_FROM_NUMBER,
        body: `Stagebase: ${sub.series_name}${dateStr} — ${change}. stagebase.app | STOP to unsub`,
      })
      if (!sms.ok) {
        console.error(JSON.stringify({
          event: 'change_notice_sms_failed', series_id: seriesId, error: sms.error,
        }))
      }
    }
  }

  console.log(JSON.stringify({
    event: 'change_notice_sent', series_id: seriesId,
    occurrence_date: occurrenceDate, change, count: subs.length,
  }))
}

// ── Weekly roundup ────────────────────────────────────────────────────────────

/** Returns today's Phoenix date as YYYY-MM-DD (used as the week-start key). */
function weekStartPhoenix(): string {
  return todayPhoenix()
}

/** Returns the date 6 days from today in Phoenix time (Saturday of the week). */
function weekEndPhoenix(): string {
  const utc = new Date()
  const phxMs = utc.getTime() - 7 * 60 * 60 * 1000 + 6 * 24 * 60 * 60 * 1000
  const phx = new Date(phxMs)
  return phx.toISOString().slice(0, 10)
}

interface RoundupEvent {
  date: string
  series_name: string
  venue_name: string | null
  city: string | null
  start_time: string | null
  category: string | null
  series_id: string
}

function roundupEmailHtml(opts: {
  weekStart: string
  weekEnd: string
  events: RoundupEvent[]
  unsubUrl: string
}): string {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const fmtDate = (d: string) => {
    const [y, mo, day] = d.split('-').map(Number)
    const dt = new Date(Date.UTC(y, mo - 1, day, 12))
    return `${days[dt.getUTCDay()]} ${months[mo - 1]} ${day}`
  }

  const rows = opts.events.map(ev => {
    const when = ev.start_time ? `${fmtDate(ev.date)} · ${fmtTime(ev.start_time)}` : fmtDate(ev.date)
    const where = ev.venue_name ? (ev.city ? `${ev.venue_name}, ${ev.city}` : ev.venue_name) : ''
    const url = `https://stagebase.app/-/e/${ev.series_id}`
    return `
    <tr>
      <td class="sb-divider" style="padding:12px 0;border-bottom:1px solid #d0d0e0;">
        <a class="sb-event-link" href="${url}"
          style="color:#5252cc;text-decoration:underline;font-weight:600;font-size:16px;">
          ${ev.series_name}</a>
        <div class="sb-event-meta"
          style="color:#575770;font-size:14px;margin-top:2px;">${when}</div>
        ${where ? `<div class="sb-event-venue" style="color:#686880;font-size:13px;">${where}</div>` : ''}
      </td>
    </tr>`
  }).join('\n')

  const rangeStr = `${fmtDate(opts.weekStart)} – ${fmtDate(opts.weekEnd)}`
  const countStr = opts.events.length === 0
    ? 'No upcoming events this week.'
    : `${opts.events.length} event${opts.events.length === 1 ? '' : 's'} this week`

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  ${emailColorSchemeMeta()}
  <title>Stagebase weekly roundup</title>
  <style>${emailDarkStyles()}</style>
</head>
<body class="sb-bg" style="font-family:system-ui,sans-serif;background-color:#ffffff;
  color:#1a1a1a;padding:24px;margin:0;">
  <div style="max-width:520px;margin:0 auto;">
    <p class="sb-eyebrow" style="color:#5252cc;font-size:13px;text-transform:uppercase;
      letter-spacing:1px;margin:0 0 8px;">Stagebase weekly roundup</p>
    <h1 class="sb-text" style="font-size:20px;margin:0 0 4px;color:#1a1a1a;">
      Open mics &amp; jams this week</h1>
    <p class="sb-dimmed" style="margin:0 0 20px;color:#686880;font-size:14px;">
      ${rangeStr} · ${countStr}</p>
    ${opts.events.length > 0
      ? `<table style="width:100%;border-collapse:collapse;">${rows}</table>`
      : ''}
    <p style="margin:28px 0 0;">
      <a class="sb-btn-primary" href="https://stagebase.app"
         style="display:inline-block;background-color:#6b6bf5;color:#ffffff;
           padding:10px 20px;border-radius:6px;text-decoration:none;
           font-weight:600;font-size:15px;border:3px solid #6b6bf5;">
        See all on Stagebase</a>
    </p>
    <p style="margin:28px 0 0;font-size:12px;">
      <a class="sb-dimmed-link" href="${opts.unsubUrl}"
        style="color:#575770;text-decoration:underline;">Unsubscribe from weekly roundup</a>
    </p>
  </div>
</body>
</html>`
}

function roundupEmailText(opts: {
  weekStart: string
  weekEnd: string
  events: RoundupEvent[]
  unsubUrl: string
}): string {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const fmtDate = (d: string) => {
    const [y, mo, day] = d.split('-').map(Number)
    const dt = new Date(Date.UTC(y, mo - 1, day, 12))
    return `${days[dt.getUTCDay()]} ${months[mo - 1]} ${day}`
  }
  const lines = [
    `Stagebase weekly roundup — ${fmtDate(opts.weekStart)} to ${fmtDate(opts.weekEnd)}`,
    '',
    ...opts.events.map(ev => {
      const when = ev.start_time
        ? `${fmtDate(ev.date)} at ${fmtTime(ev.start_time)}`
        : fmtDate(ev.date)
      const where = ev.venue_name ?? ''
      return `${ev.series_name} — ${when}${where ? ` @ ${where}` : ''}\nhttps://stagebase.app/-/e/${ev.series_id}`
    }),
    '',
    opts.events.length === 0 ? 'No events this week.' : `${opts.events.length} event${opts.events.length === 1 ? '' : 's'} listed.`,
    '',
    `See all: https://stagebase.app`,
    `Unsubscribe: ${opts.unsubUrl}`,
  ]
  return lines.join('\n')
}

export async function runWeeklyRoundupSweep(env: Env): Promise<void> {
  if (!env.MANDRILL_API_KEY) {
    console.log(JSON.stringify({ event: 'roundup_sweep_skip', reason: 'no MANDRILL_API_KEY' }))
    return
  }

  const weekStart = weekStartPhoenix()
  const weekEnd   = weekEndPhoenix()

  console.log(JSON.stringify({ event: 'roundup_sweep_start', weekStart, weekEnd }))

  // Load all active weekly_roundup subscribers
  type SubRow = {
    reminder_id: string
    subscriber_email: string | null
    unsub_token: string
    roundup_categories: string | null
  }
  const { results: subs } = await env.DB.prepare(`
    SELECT r.id AS reminder_id,
           sub.email AS subscriber_email,
           r.unsub_token,
           r.roundup_categories
    FROM reminders r
    JOIN subscribers sub ON sub.id = r.subscriber_id
    WHERE r.kind = 'weekly_roundup'
    AND r.unsubscribed_at IS NULL
    AND sub.email IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM reminder_sends rs
      WHERE rs.reminder_id = r.id
        AND rs.occurrence_date = ?
        AND rs.channel = 'email'
    )
  `).bind(weekStart).all<SubRow>()

  if (subs.length === 0) {
    console.log(JSON.stringify({ event: 'roundup_sweep_done', sent: 0, reason: 'no subscribers' }))
    return
  }

  // Load all events for the next 7 days (not cancelled)
  const { results: allEvents } = await env.DB.prepare(`
    SELECT e.date, s.name AS series_name, v.name AS venue_name,
           v.city, e.start_time, s.category, s.id AS series_id
    FROM events e
    JOIN series s ON s.id = e.series_id
    JOIN venues v ON v.id = s.venue_id
    WHERE e.date >= ? AND e.date <= ?
      AND e.status != 'cancelled'
      ${NOT_SKIPPED_SQL}
    ORDER BY e.date ASC, e.start_time ASC NULLS LAST
  `).bind(weekStart, weekEnd).all<RoundupEvent>()

  let sent = 0
  for (const sub of subs) {
    const cats: string[] | null = sub.roundup_categories
      ? JSON.parse(sub.roundup_categories) as string[]
      : null
    const events = cats
      ? allEvents.filter(ev => cats.includes(ev.category ?? ''))
      : allEvents

    const unsubUrl = `https://stagebase.app/api/unsubscribe?token=${sub.unsub_token}`
    const result = await sendEmail(env.MANDRILL_API_KEY!, {
      to: sub.subscriber_email!,
      subject: `This week's open mics and jams — Stagebase`,
      html: roundupEmailHtml({ weekStart, weekEnd, events, unsubUrl }),
      text: roundupEmailText({ weekStart, weekEnd, events, unsubUrl }),
      tags: ['weekly-roundup'],
      headers: {
        'List-Unsubscribe': `<${unsubUrl}>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
    })

    const sendId = `snd_${nanoid8()}`
    await env.DB.prepare(`
      INSERT OR IGNORE INTO reminder_sends
        (id, reminder_id, occurrence_date, channel, sent_at, status, error_msg)
      VALUES (?, ?, ?, 'email', unixepoch(), ?, ?)
    `).bind(
      sendId, sub.reminder_id, weekStart,
      result.ok ? 'sent' : 'failed',
      result.ok ? null : (result.error ?? 'unknown'),
    ).run()

    if (result.ok) sent++
  }

  console.log(JSON.stringify({ event: 'roundup_sweep_done', sent, total: subs.length }))
}

// ── Did-It-Happen sweep ───────────────────────────────────────────────────────

/**
 * Sends "Did it happen last night?" emails to subscribers who received a
 * reminder for an event that occurred YESTERDAY.
 *
 * Run daily at 7 AM Phoenix (0 14 * * * UTC). The email links record the
 * subscriber's response in the `occurrence_reports` table.
 */
export async function runDidItHappenSweep(env: Env): Promise<void> {
  if (!env.MANDRILL_API_KEY) {
    console.log(JSON.stringify({ event: 'dih_sweep_skip', reason: 'no MANDRILL_API_KEY' }))
    return
  }

  // Yesterday in Phoenix time (UTC-7, no DST)
  const utc = new Date()
  const phxMsYesterday = utc.getTime() - 7 * 60 * 60 * 1000 - 24 * 60 * 60 * 1000
  const phxYesterday = new Date(phxMsYesterday).toISOString().slice(0, 10)

  console.log(JSON.stringify({ event: 'dih_sweep_start', yesterday: phxYesterday }))

  // Find all email reminder_sends for yesterday's events, joined to subscriber info.
  // Only email (SMS is not asked for follow-up).
  // Exclude unsubscribed reminders.
  type DihRow = {
    series_id:         string
    series_name:       string
    venue_name:        string | null
    subscriber_id:     string
    subscriber_email:  string
    unsub_token:       string
  }

  const { results: rows } = await env.DB.prepare(`
    SELECT DISTINCT
      e.series_id,
      s.name AS series_name,
      v.name AS venue_name,
      sub.id AS subscriber_id,
      sub.email AS subscriber_email,
      r.unsub_token
    FROM reminder_sends rs
    JOIN reminders r ON r.id = rs.reminder_id
    JOIN subscribers sub ON sub.id = r.subscriber_id
    JOIN events e ON e.series_id = r.series_id AND e.date = rs.occurrence_date
    JOIN series s ON s.id = e.series_id
    LEFT JOIN venues v ON v.id = s.venue_id
    WHERE rs.occurrence_date = ?
      AND rs.channel = 'email'
      AND rs.status = 'sent'
      AND sub.email IS NOT NULL
      AND r.unsubscribed_at IS NULL
      -- Skip subscribers who already have a report for this series+date
      AND NOT EXISTS (
        SELECT 1 FROM occurrence_reports orp
        WHERE orp.series_id  = e.series_id
          AND orp.occurrence_date = ?
          AND orp.subscriber_id  = sub.id
      )
  `).bind(phxYesterday, phxYesterday).all<DihRow>()

  let sent = 0

  for (const row of rows) {
    // Generate a fresh report token and create the pending row
    const reportId    = `orpt_${nanoid8()}`
    const reportToken = `${nanoid8()}${nanoid8()}`   // 16-char opaque token

    try {
      await env.DB.prepare(`
        INSERT INTO occurrence_reports
          (id, series_id, occurrence_date, report_token, subscriber_id, sent_at)
        VALUES (?, ?, ?, ?, ?, unixepoch())
      `).bind(reportId, row.series_id, phxYesterday, reportToken, row.subscriber_id).run()
    } catch (e) {
      // Could be a unique-constraint race; skip this row
      console.error(JSON.stringify({ event: 'dih_insert_error', error: String(e) }))
      continue
    }

    const base    = 'https://stagebase.app/api/occurrence-report'
    const happenedUrl = `${base}?tok=${reportToken}&a=happened`
    const didntUrl    = `${base}?tok=${reportToken}&a=didnt`
    const didntgoUrl  = `${base}?tok=${reportToken}&a=didntgo`
    const unsubUrl    = `https://stagebase.app/api/unsubscribe?token=${row.unsub_token}`

    const subject  = `Did ${row.series_name} happen last night?`
    const when     = friendlyDate(phxYesterday)
    const venueStr = row.venue_name ?? 'the venue'

    const html = didItHappenEmailHtml({
      seriesName: row.series_name,
      venueName:  venueStr,
      date:       when,
      happenedUrl,
      didntUrl,
      didntgoUrl,
      unsubUrl,
    })

    const text = [
      `You set a reminder for ${row.series_name} at ${venueStr} on ${when}. Did it happen?`,
      '',
      `It did:    ${happenedUrl}`,
      `It didn't: ${didntUrl}`,
      `I didn't go: ${didntgoUrl}`,
      '',
      `Stop these: ${unsubUrl}`,
    ].join('\n')

    const result = await sendEmail(env.MANDRILL_API_KEY!, {
      to:      row.subscriber_email,
      subject,
      html,
      text,
      tags:    ['did-it-happen'],
      headers: {
        'List-Unsubscribe':      `<${unsubUrl}>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
    })

    if (result.ok) {
      sent++
    } else {
      console.error(JSON.stringify({ event: 'dih_send_failed', series_id: row.series_id, error: result.error }))
      // Don't delete the report row — the token is still valid if they get it later
    }
  }

  console.log(JSON.stringify({ event: 'dih_sweep_done', yesterday: phxYesterday, sent, total: rows.length }))
}

function didItHappenEmailHtml(opts: {
  seriesName:  string
  venueName:   string
  date:        string
  happenedUrl: string
  didntUrl:    string
  didntgoUrl:  string
  unsubUrl:    string
}): string {
  const btn = (href: string, label: string, primary: boolean) => {
    const cls = primary ? 'sb-btn-primary' : 'sb-btn-secondary'
    const bg  = primary ? '#6b6bf5' : '#ffffff'
    const fg  = primary ? '#ffffff' : '#3a3a8a'
    const shadow = primary ? 'box-shadow:3px 3px 0 #4040c0;' : ''
    return `<a class="${cls}" href="${href}"
      style="display:block;text-align:center;padding:13px 16px;
        margin-bottom:8px;text-decoration:none;font-weight:700;font-size:15px;
        letter-spacing:0.5px;text-transform:uppercase;
        background-color:${bg};color:${fg};
        border:3px solid #6b6bf5;${shadow}"
    >${label}</a>`
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  ${emailColorSchemeMeta()}
  <title>${opts.seriesName} — did it happen?</title>
  <style>${emailDarkStyles()}</style>
</head>
<body class="sb-bg" style="font-family:system-ui,'Archivo',sans-serif;background-color:#ffffff;
  color:#1a1a1a;padding:24px;margin:0;">
  <div style="max-width:480px;margin:0 auto;">
    <p class="sb-eyebrow" style="color:#5252cc;font-size:13px;text-transform:uppercase;
      letter-spacing:1px;margin:0 0 16px;">Stagebase</p>
    <p class="sb-text" style="margin:0 0 20px;font-size:17px;line-height:1.5;color:#1a1a1a;">
      You set a reminder for <strong class="sb-strong"
        style="color:#1a1a1a;">${opts.seriesName}</strong>
      at ${opts.venueName} on ${opts.date}.<br>
      <strong class="sb-strong" style="color:#1a1a1a;">Did it happen?</strong>
    </p>
    ${btn(opts.happenedUrl, 'It did', true)}
    ${btn(opts.didntUrl,    "It didn't", false)}
    ${btn(opts.didntgoUrl,  "I didn't go", false)}
    <p style="margin:28px 0 0;font-size:12px;">
      <a class="sb-dimmed-link" href="${opts.unsubUrl}"
        style="color:#575770;text-decoration:underline;">Stop these follow-up emails</a>
    </p>
  </div>
</body>
</html>`
}
