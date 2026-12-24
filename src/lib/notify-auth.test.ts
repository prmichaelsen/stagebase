/**
 * notify-auth.test.ts
 *
 * The script-only endpoints (POST /api/notify-change, POST
 * /api/admin/bsky-test-post) must refuse a request when the Worker has no
 * NOTIFY_SECRET, and when the request does not carry it. Before
 * 2026-12-24 the check was skipped when the secret was unset, and
 * production had none.
 */

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'
import { checkNotifySecret } from './notify-auth'
import { handleApi } from '../api-handler'

describe('checkNotifySecret', () => {
  it('secret unset: request refused with 503, even with a header', () => {
    for (const secret of [undefined, null, '', '   ']) {
      expect(checkNotifySecret(secret, null)).toEqual({ ok: false, status: 503, message: 'Not configured' })
      expect(checkNotifySecret(secret, 'Bearer anything').ok).toBe(false)
      // A header built from the empty secret must not pass either.
      expect(checkNotifySecret(secret, `Bearer ${secret ?? ''}`).ok).toBe(false)
      expect(checkNotifySecret(secret, 'Bearer undefined').ok).toBe(false)
    }
  })

  it('secret set, no Authorization header: 401', () => {
    expect(checkNotifySecret('s3cret', null)).toEqual({ ok: false, status: 401, message: 'Unauthorized' })
    expect(checkNotifySecret('s3cret', '')).toMatchObject({ ok: false, status: 401 })
  })

  it('secret set, wrong header: 401', () => {
    for (const h of ['Bearer wrong', 'Bearer s3cre', 'Bearer s3cret ', 's3cret', 'bearer s3cret', 'Basic s3cret']) {
      expect(checkNotifySecret('s3cret', h)).toMatchObject({ ok: false, status: 401 })
    }
  })

  it('secret set, matching Bearer header: allowed', () => {
    expect(checkNotifySecret('s3cret', 'Bearer s3cret')).toEqual({ ok: true })
  })
})

// A database that fails the test if a refused request reaches it.
const untouchableDb = new Proxy({}, {
  get() { throw new Error('a refused request reached the database') },
})

async function post(path: string, env: Record<string, unknown>, headers: Record<string, string>, body: string) {
  const url = new URL(`https://stagebase.app${path}`)
  const request = new Request(url, { method: 'POST', headers, body })
  const ctx = { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext
  return handleApi(request, url, { DB: untouchableDb, ...env } as unknown as Env, ctx)
}

const ENDPOINTS = ['/api/notify-change', '/api/admin/bsky-test-post']
const REAL_BODY = JSON.stringify({ series_id: 's_real', change: 'cancelled', date: '2099-01-01' })

describe('script-only endpoints refuse requests without the secret', () => {
  for (const path of ENDPOINTS) {
    it(`${path}: secret unset on the Worker, request refused with 503`, async () => {
      for (const headers of [{}, { Authorization: 'Bearer ' }, { Authorization: 'Bearer undefined' }]) {
        const res = await post(path, {}, headers, REAL_BODY)
        expect(res.status).toBe(503)
      }
      expect((await post(path, { NOTIFY_SECRET: '' }, {}, REAL_BODY)).status).toBe(503)
    })

    it(`${path}: secret set, no Authorization header, 401`, async () => {
      const res = await post(path, { NOTIFY_SECRET: 's3cret' }, {}, REAL_BODY)
      expect(res.status).toBe(401)
      expect(await res.json()).toEqual({ error: 'Unauthorized' })
    })

    it(`${path}: secret set, wrong Authorization header, 401`, async () => {
      const res = await post(path, { NOTIFY_SECRET: 's3cret' }, { Authorization: 'Bearer nope' }, REAL_BODY)
      expect(res.status).toBe(401)
    })
  }

  it('/api/notify-change: the right secret gets past the check (400 on a body that names nothing)', async () => {
    const res = await post('/api/notify-change', { NOTIFY_SECRET: 's3cret' }, { Authorization: 'Bearer s3cret' }, 'not-json')
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Invalid JSON' })
  })

  it('/api/admin/bsky-test-post: the right secret gets past the check (skips, no Bluesky credentials in the test)', async () => {
    const res = await post('/api/admin/bsky-test-post', { NOTIFY_SECRET: 's3cret' }, { Authorization: 'Bearer s3cret' }, '{}')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ skipped: 'no credentials' })
  })

  it('no endpoint in api-handler.ts skips the check when NOTIFY_SECRET is unset', () => {
    const src = readFileSync(join(import.meta.dirname, '..', 'api-handler.ts'), 'utf8')
    expect(src).not.toContain('if (env.NOTIFY_SECRET)')
    expect(src).not.toMatch(/Bearer \$\{env\.NOTIFY_SECRET\}/)
  })
})
