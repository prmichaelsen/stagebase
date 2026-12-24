/**
 * Daily cap on outgoing text messages.
 *
 * Every SMS costs Mandrill credits that Stagebase pays and does not
 * charge to subscribers, so the Worker refuses to send past a daily
 * limit. The count lives in KV under one key per Phoenix day.
 * The limit is env.SMS_DAILY_CAP (a whole number) and defaults to 100.
 * KV read-then-write is not atomic; the sends come from one cron sweep
 * at a time, so the cap can be exceeded by at most a few messages.
 */

import { todayPhoenix } from './dates'

export const DEFAULT_SMS_DAILY_CAP = 100

export function smsDailyCap(env: Pick<Env, 'SMS_DAILY_CAP'>): number {
  const n = Number.parseInt(env.SMS_DAILY_CAP ?? '', 10)
  return Number.isFinite(n) && n >= 0 ? n : DEFAULT_SMS_DAILY_CAP
}

/**
 * Takes one slot from today's SMS budget. Returns true when the caller
 * may send, false when the cap is reached (caller must not send).
 */
export async function reserveSms(
  env: Pick<Env, 'KV' | 'SMS_DAILY_CAP'>,
  day: string = todayPhoenix(),
): Promise<boolean> {
  const key = `sms:count:${day}`
  const used = Number.parseInt((await env.KV.get(key)) ?? '0', 10) || 0
  if (used >= smsDailyCap(env)) {
    console.error(JSON.stringify({ event: 'sms_daily_cap_reached', day, used }))
    return false
  }
  await env.KV.put(key, String(used + 1), { expirationTtl: 3 * 24 * 60 * 60 })
  return true
}
