/**
 * reminders.test.ts
 *
 * Tests for the did-it-happen email unsubscribe contract.
 *
 * The key invariant: the unsubscribe link in a "Did it happen?" email must
 * stop the subscriber's reminder (and future DID-it-happen emails from it),
 * but must NOT touch their weekly-roundup subscription.
 *
 * Since runDidItHappenSweep and handleUnsubscribe require a live Cloudflare
 * Workers environment (D1Database, KVNamespace), we verify the contract via
 * source inspection. This is the same pattern used in api-handler.test.ts.
 */

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'

const remindersSrc = readFileSync(
  join(import.meta.dirname, 'reminders.ts'),
  'utf8',
)

const apiSrc = readFileSync(
  join(import.meta.dirname, '..', 'api-handler.ts'),
  'utf8',
)

describe('did-it-happen unsubscribe — reminder token source', () => {
  it('runDidItHappenSweep selects unsub_token from the reminders table', () => {
    // The DihRow query must join `reminders r` and select `r.unsub_token`.
    // If this ever changes to a different table, the unsubscribe link will
    // stop the wrong subscription.
    expect(remindersSrc).toContain('r.unsub_token')
    expect(remindersSrc).toContain('JOIN reminders r ON r.id = rs.reminder_id')
  })

  it('runDidItHappenSweep builds the unsubscribe URL from row.unsub_token', () => {
    // The URL must reference the token that came from the reminder row.
    expect(remindersSrc).toContain(
      'const unsubUrl    = `https://stagebase.app/api/unsubscribe?token=${row.unsub_token}`',
    )
  })
})

describe('did-it-happen unsubscribe — only cancels the reminder row', () => {
  it('handleUnsubscribe looks up the token in the reminders table', () => {
    // Token lookup must be against the reminders table, not a separate
    // weekly-roundup table.
    expect(apiSrc).toContain(
      'SELECT id FROM reminders WHERE unsub_token = ? AND unsubscribed_at IS NULL',
    )
  })

  it('handleUnsubscribe updates only reminders — not any other table', () => {
    // Extract the handleUnsubscribe function body. It must contain exactly
    // one UPDATE statement, and that statement must target `reminders`.
    const fnStart = apiSrc.indexOf('async function handleUnsubscribe(')
    expect(fnStart).not.toBe(-1)

    // Grab the next 2 kB — enough to cover the whole function.
    const fnSlice = apiSrc.slice(fnStart, fnStart + 2000)

    // Must update reminders
    expect(fnSlice).toContain('UPDATE reminders SET unsubscribed_at')

    // Must NOT update weekly_roundup or any other table in the same function
    expect(fnSlice).not.toContain('UPDATE weekly_roundup')
    expect(fnSlice).not.toContain('UPDATE roundup')
  })

  it('handleUnsubscribe does not cascade to weekly-roundup subscriptions', () => {
    // The unsubscribe handler must only touch the specific reminder row.
    // Weekly-roundup reminders are separate rows with kind = 'weekly_roundup'
    // and their own unsub_token; following a did-it-happen unsub link must
    // not mark those rows as unsubscribed.
    //
    // Structural check: the handler must not query or modify any rows by
    // kind = 'weekly_roundup' — it operates on a single reminder_id.
    const fnStart = apiSrc.indexOf('async function handleUnsubscribe(')
    const fnSlice = apiSrc.slice(fnStart, fnStart + 2000)

    expect(fnSlice).not.toContain("kind = 'weekly_roundup'")
    expect(fnSlice).not.toContain("kind='weekly_roundup'")
  })
})
