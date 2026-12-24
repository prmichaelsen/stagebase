/**
 * Mandrill (Mailchimp Transactional) helper for Stagebase.
 * Sends transactional email and SMS reminder messages.
 *
 * Email: POST to messages/send via Mandrill REST API.
 * SMS: POST to api/1.1/messages/send-sms (same call Cleanbook uses).
 *
 * Both are gated on MANDRILL_API_KEY being set.
 * SMS is additionally gated on SMS_FROM_NUMBER being set.
 */

const MANDRILL_BASE = 'https://mandrillapp.com/api/1.0'
const MANDRILL_SMS_URL = 'https://mandrillapp.com/api/1.1/messages/send-sms'

export interface MandrillEmailMessage {
  to: string
  toName?: string
  subject: string
  html: string
  text: string
  fromEmail?: string
  fromName?: string
  tags?: string[]
  headers?: Record<string, string>
}

export interface MandrillSmsMessage {
  to: string   // E.164, e.g. +16025550000
  body: string
  fromNumber: string
}

export async function sendEmail(
  apiKey: string,
  msg: MandrillEmailMessage,
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(`${MANDRILL_BASE}/messages/send.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        key: apiKey,
        message: {
          html: msg.html,
          text: msg.text,
          subject: msg.subject,
          from_email: msg.fromEmail ?? 'reminders@stagebase.app',
          from_name: msg.fromName ?? 'Stagebase',
          to: [{ email: msg.to, name: msg.toName ?? '', type: 'to' }],
          tags: msg.tags ?? ['reminder'],
          headers: {
            'List-Unsubscribe': msg.headers?.['List-Unsubscribe'] ?? '',
            ...(msg.headers ?? {}),
          },
        },
      }),
    })
    if (!res.ok) {
      const body = await res.text().catch(() => '')
      return { ok: false, error: `HTTP ${res.status}: ${body.slice(0, 200)}` }
    }
    const data: Array<{ status: string; reject_reason?: string }> = await res.json()
    const first = data[0]
    if (!first || (first.status !== 'sent' && first.status !== 'queued')) {
      return { ok: false, error: `status=${first?.status} reason=${first?.reject_reason ?? ''}` }
    }
    return { ok: true }
  } catch (e) {
    return { ok: false, error: String(e) }
  }
}

/** US numbers without a leading + become +1XXXXXXXXXX; others get a + prefix. */
export function toE164(n: string): string {
  const digits = n.replace(/[^\d+]/g, '')
  if (digits.startsWith('+')) return digits
  return digits.length === 10 ? `+1${digits}` : `+${digits}`
}

/**
 * Builds the body of a Mandrill SMS send. Same shape Cleanbook uses in
 * production: POST https://mandrillapp.com/api/1.1/messages/send-sms with
 * message.sms { text, to, from, consent, track_clicks }.
 */
export function buildSmsPayload(apiKey: string, msg: MandrillSmsMessage) {
  return {
    key: apiKey,
    message: {
      sms: {
        text: msg.body,
        to: toE164(msg.to),
        from: toE164(msg.fromNumber),
        consent: 'onetime' as const,
        track_clicks: false,
      },
    },
  }
}

export async function sendSms(
  apiKey: string,
  msg: MandrillSmsMessage,
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(`${MANDRILL_SMS_URL}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildSmsPayload(apiKey, msg)),
    })
    if (!res.ok) {
      const body = await res.text().catch(() => '')
      return { ok: false, error: `HTTP ${res.status}: ${body.slice(0, 200)}` }
    }
    return parseSmsResponse(await res.json())
  } catch (e) {
    return { ok: false, error: String(e) }
  }
}

/**
 * Mandrill answers a send-sms call with an array, one entry per recipient:
 * [{ status: 'sent', to, from, ... }]. An error comes back as an object
 * with status 'error'. Only 'sent' and 'queued' count as success.
 */
export function parseSmsResponse(data: unknown): { ok: boolean; error?: string } {
  const first = (Array.isArray(data) ? data[0] : data) as
    { status?: string; reject_reason?: string; message?: string } | undefined
  if (first && (first.status === 'sent' || first.status === 'queued')) return { ok: true }
  return {
    ok: false,
    error: `status=${first?.status ?? 'none'} ${first?.reject_reason ?? first?.message ?? ''}`.trim(),
  }
}
