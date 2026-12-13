import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  forwardFeedbackToReflect,
  runFeedbackForwardSweep,
  type FeedbackForwardRow,
} from './feedback-forward'

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeRow(overrides: Partial<FeedbackForwardRow> = {}): FeedbackForwardRow {
  return {
    id: 'fb_test001',
    kind: 'correction',
    series_id: 's_abc',
    reasons: '["wrong_time"]',
    body: 'The time is off by an hour.',
    has_contact_email: 0,
    created_at: 1734000000,
    ...overrides,
  }
}

/** Build a minimal D1 mock. */
function makeDb(opts: {
  seriesName?: string | null
  markForwardedCalled?: { count: number }
} = {}) {
  const { seriesName = 'Test Open Mic', markForwardedCalled } = opts

  return {
    prepare(sql: string) {
      return {
        bind(..._args: unknown[]) {
          return {
            first: async () => {
              if (sql.includes('SELECT name FROM series')) {
                return seriesName != null ? { name: seriesName } : null
              }
              return null
            },
            run: async () => {
              if (markForwardedCalled) markForwardedCalled.count++
              return { meta: { changes: 1 } }
            },
            all: async () => ({ results: [] }),
          }
        },
      }
    },
  } as unknown as D1Database
}

function makeEnv(overrides: Partial<Env> = {}): Env {
  return {
    DB: makeDb(),
    KV: {} as KVNamespace,
    ASSETS: {} as Fetcher,
    REFLECT_INBOX_TOKEN: 'test-token',
    ...overrides,
  } as unknown as Env
}

// ── forwardFeedbackToReflect ──────────────────────────────────────────────────

describe('forwardFeedbackToReflect', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('sets forwarded_at on 200', async () => {
    const marked = { count: 0 }
    const env = makeEnv({ DB: makeDb({ markForwardedCalled: marked }) })

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('{}', { status: 200 }),
    )

    await forwardFeedbackToReflect(env, makeRow())
    expect(marked.count).toBe(1)
  })

  it('does not set forwarded_at on 500', async () => {
    const marked = { count: 0 }
    const env = makeEnv({ DB: makeDb({ markForwardedCalled: marked }) })

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('error', { status: 500 }),
    )

    await forwardFeedbackToReflect(env, makeRow())
    expect(marked.count).toBe(0)
  })

  it('does not set forwarded_at when fetch throws (timeout/network error)', async () => {
    const marked = { count: 0 }
    const env = makeEnv({ DB: makeDb({ markForwardedCalled: marked }) })

    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('network error'))

    await forwardFeedbackToReflect(env, makeRow())
    expect(marked.count).toBe(0)
  })

  it('resolves without throwing when fetch throws (visitor response unaffected)', async () => {
    const env = makeEnv()
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('timeout'))

    // Must not throw — this is used inside waitUntil
    await expect(forwardFeedbackToReflect(env, makeRow())).resolves.toBeUndefined()
  })

  it('does not include email in the fetch payload', async () => {
    const env = makeEnv()
    let sentBody: Record<string, unknown> | null = null

    vi.spyOn(globalThis, 'fetch').mockImplementationOnce(
      async (_url, init) => {
        sentBody = JSON.parse(init?.body as string) as Record<string, unknown>
        return new Response('{}', { status: 200 })
      },
    )

    // Even if has_contact_email is 1, the email field must not be in the payload
    await forwardFeedbackToReflect(env, makeRow({ has_contact_email: 1 }))

    expect(sentBody).not.toBeNull()
    expect(Object.keys(sentBody!)).not.toContain('email')
    expect(sentBody!.has_contact_email).toBe(true)
  })

  it('sends the correct payload shape', async () => {
    const env = makeEnv({
      DB: makeDb({ seriesName: 'Hot City Open Mic' }),
    })
    let sentBody: Record<string, unknown> | null = null

    vi.spyOn(globalThis, 'fetch').mockImplementationOnce(
      async (_url, init) => {
        sentBody = JSON.parse(init?.body as string) as Record<string, unknown>
        return new Response('{}', { status: 200 })
      },
    )

    const row = makeRow({
      id: 'fb_abcdef',
      kind: 'suggestion',
      series_id: 's_xyz',
      reasons: '["missing_info","wrong_time"]',
    })
    await forwardFeedbackToReflect(env, row)

    expect(sentBody).toMatchObject({
      source: 'stagebase.app',
      feedback_id: 'fb_abcdef',
      kind: 'suggestion',
      series_id: 's_xyz',
      series_name: 'Hot City Open Mic',
      has_contact_email: false,
    })
    expect(Array.isArray(sentBody!.reasons)).toBe(true)
    expect(typeof sentBody!.created_at).toBe('string') // ISO 8601
  })

  it('skips when REFLECT_INBOX_TOKEN is not set', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const env = makeEnv({ REFLECT_INBOX_TOKEN: undefined })

    await forwardFeedbackToReflect(env, makeRow())
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('sends Bearer token in Authorization header', async () => {
    const env = makeEnv({ REFLECT_INBOX_TOKEN: 'my-secret-token' })
    let authHeader = ''

    vi.spyOn(globalThis, 'fetch').mockImplementationOnce(
      async (_url, init) => {
        authHeader = (init?.headers as Record<string, string>)['Authorization'] ?? ''
        return new Response('{}', { status: 200 })
      },
    )

    await forwardFeedbackToReflect(env, makeRow())
    expect(authHeader).toBe('Bearer my-secret-token')
  })
})

// ── runFeedbackForwardSweep ───────────────────────────────────────────────────

describe('runFeedbackForwardSweep', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('skips when REFLECT_INBOX_TOKEN is not set', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const env = makeEnv({ REFLECT_INBOX_TOKEN: undefined })

    await runFeedbackForwardSweep(env)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('calls forwardFeedbackToReflect for each unforwarded row', async () => {
    const rows: FeedbackForwardRow[] = [
      makeRow({ id: 'fb_one' }),
      makeRow({ id: 'fb_two' }),
    ]

    const db = {
      prepare(_sql: string) {
        return {
          bind(..._args: unknown[]) {
            return {
              all: async () => ({ results: rows }),
              first: async () => null,
              run: async () => ({ meta: { changes: 1 } }),
            }
          },
        }
      },
    } as unknown as D1Database

    const env = makeEnv({ DB: db })

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('{}', { status: 200 }),
    )

    await runFeedbackForwardSweep(env)

    // Two rows → fetch called twice (once per row for the forward)
    // Plus series-name lookups don't call fetch, so exactly 2 times.
    // Note: each forwardFeedbackToReflect calls fetch once + markForwarded DB op.
    // But markForwarded uses DB.prepare().bind().run(), not fetch.
    expect(vi.mocked(globalThis.fetch).mock.calls.length).toBe(2)
  })

  it('does nothing when no rows need forwarding', async () => {
    const db = {
      prepare(_sql: string) {
        return {
          bind(..._args: unknown[]) {
            return { all: async () => ({ results: [] }) }
          },
        }
      },
    } as unknown as D1Database

    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const env = makeEnv({ DB: db })

    await runFeedbackForwardSweep(env)
    expect(fetchSpy).not.toHaveBeenCalled()
  })
})
