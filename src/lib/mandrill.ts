/**
 * Mandrill (Mailchimp Transactional) helper for Stagebase.
 * Sends transactional email and SMS reminder messages.
 *
 * Email: POST to messages/send via Mandrill REST API.
 * SMS: POST to messages/send-sms via Mandrill SMS API.
 *
 * Both are gated on MANDRILL_API_KEY being set.
 * SMS is additionally gated on SMS_FROM_NUMBER being set.
 */

const MANDRILL_BASE = 'https://mandrillapp.com/api/1.0'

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

export async function sendSms(
  apiKey: string,
  msg: MandrillSmsMessage,
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(`${MANDRILL_BASE}/messages/send-sms.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        key: apiKey,
        message: {
          to: msg.to,
          from_number: msg.fromNumber,
          body: msg.body,
        },
      }),
    })
    if (!res.ok) {
      const body = await res.text().catch(() => '')
      return { ok: false, error: `HTTP ${res.status}: ${body.slice(0, 200)}` }
    }
    const data: { status?: string; error?: string } = await res.json()
    if (data.status && data.status !== 'sent' && data.status !== 'queued') {
      return { ok: false, error: `status=${data.status}` }
    }
    return { ok: true }
  } catch (e) {
    return { ok: false, error: String(e) }
  }
}
