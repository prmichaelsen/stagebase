/**
 * Tests for Stagebase Weblab v2 — evaluation engine, bucketing, monitor gate,
 * rollout advance, exposure writes.
 *
 * Adapted from iris/tests/weblab.test.ts.
 * Key difference: entity ID = sb_vid anonymous visitor UUID (no email/business).
 */
import { describe, it, expect } from 'vitest'
import {
  fnv32,
  checkMonitors,
  type MonitorFn,
  evaluateFeature,
  writeExposure,
  runWeblabRolloutAdvances,
} from '../src/weblab'

// ---------------------------------------------------------------------------
// Pure bucket math (extracted for testability, mirrors src/weblab.ts)
// ---------------------------------------------------------------------------

function enrollmentBucket(entityId: string, featureKey: string): number {
  return fnv32(entityId + ':' + featureKey) % 10000
}

function assignTreatment(
  entityId: string,
  featureKey: string,
  treatments: { treatment_key: string; allocation_bp: number }[],
): string | null {
  const sorted = [...treatments].sort((a, b) => a.treatment_key.localeCompare(b.treatment_key))
  const sumAlloc = sorted.reduce((s, t) => s + t.allocation_bp, 0)
  if (sumAlloc === 0) return null
  const bucket = fnv32(entityId + ':' + featureKey + ':treatment') % sumAlloc
  let cum = 0
  for (const t of sorted) {
    cum += t.allocation_bp
    if (bucket < cum) return t.treatment_key
  }
  return null
}

// ---------------------------------------------------------------------------
// D1 mock helper
// ---------------------------------------------------------------------------

function makeMockD1(queryResultMap: Record<string, unknown[]>): D1Database {
  const makeStmt = <T>(sql: string) => {
    const key = Object.keys(queryResultMap).find((k) => sql.includes(k))
    const rows = key ? (queryResultMap[key] as T[]) : []
    const stmt = {
      async all(): Promise<{ results: T[] }> { return { results: rows } },
      async run(): Promise<{ success: boolean }> { return { success: true } },
      async first(): Promise<T | null> { return rows[0] ?? null },
      bind: (..._args: unknown[]) => stmt,
    }
    return stmt
  }
  return {
    prepare: (sql: string) => makeStmt(sql),
    dump: async () => new ArrayBuffer(0),
    batch: async () => [],
    exec: async () => ({ results: [], success: true, meta: {} } as unknown as D1ExecResult),
    withSession: (arg: unknown) => arg as D1Database,
  } as unknown as D1Database
}

// ---------------------------------------------------------------------------
// FNV-32 determinism
// ---------------------------------------------------------------------------

describe('fnv32 (exported)', () => {
  it('deterministic — same input → same output', () => {
    expect(fnv32('visitor-abc:stagebase-distance')).toBe(fnv32('visitor-abc:stagebase-distance'))
  })

  it('differs for different inputs', () => {
    expect(fnv32('visitor-1:stagebase-distance')).not.toBe(fnv32('visitor-2:stagebase-distance'))
  })

  it('output is in [0, 2^32)', () => {
    const h = fnv32('any-string')
    expect(h).toBeGreaterThanOrEqual(0)
    expect(h).toBeLessThan(2 ** 32)
  })
})

// ---------------------------------------------------------------------------
// Enrollment bucket
// ---------------------------------------------------------------------------

describe('enrollmentBucket', () => {
  it('is in [0, 9999]', () => {
    for (const id of ['a', 'b', 'visitor-uuid', '550e8400-e29b-41d4-a716-446655440000']) {
      const b = enrollmentBucket(id, 'stagebase-distance')
      expect(b).toBeGreaterThanOrEqual(0)
      expect(b).toBeLessThan(10000)
    }
  })

  it('ramp_bp=10000 → all entities enroll (bucket always < 10000)', () => {
    expect(enrollmentBucket('anyone', 'stagebase-distance')).toBeLessThan(10000)
  })
})

// ---------------------------------------------------------------------------
// Treatment assignment
// ---------------------------------------------------------------------------

describe('assignTreatment', () => {
  it('pure gate — control:0, T1:10000 → everyone gets T1', () => {
    const t = [
      { treatment_key: 'control', allocation_bp: 0 },
      { treatment_key: 'T1', allocation_bp: 10000 },
    ]
    expect(assignTreatment('visitor-abc', 'stagebase-distance', t)).toBe('T1')
    expect(assignTreatment('visitor-xyz', 'stagebase-distance', t)).toBe('T1')
  })

  it('sum_alloc=0 → returns null (fall through to default)', () => {
    const t = [
      { treatment_key: 'control', allocation_bp: 0 },
      { treatment_key: 'T1', allocation_bp: 0 },
    ]
    expect(assignTreatment('visitor-abc', 'stagebase-distance', t)).toBeNull()
  })

  it('50/50 split covers both branches for a population', () => {
    const t = [
      { treatment_key: 'control', allocation_bp: 5000 },
      { treatment_key: 'T1', allocation_bp: 5000 },
    ]
    const counts = { control: 0, T1: 0 }
    for (let i = 0; i < 1000; i++) {
      const result = assignTreatment(`visitor-${i}`, 'stagebase-test', t)
      if (result === 'control') counts.control++
      else if (result === 'T1') counts.T1++
    }
    expect(counts.control).toBeGreaterThan(400)
    expect(counts.T1).toBeGreaterThan(400)
  })

  it('deterministic — same visitor always same treatment', () => {
    const t = [
      { treatment_key: 'control', allocation_bp: 5000 },
      { treatment_key: 'T1', allocation_bp: 5000 },
    ]
    const r1 = assignTreatment('stable-visitor', 'stagebase-distance', t)
    const r2 = assignTreatment('stable-visitor', 'stagebase-distance', t)
    expect(r1).toBe(r2)
  })
})

// ---------------------------------------------------------------------------
// S-WLv2-7 — checkMonitors
// ---------------------------------------------------------------------------

describe('checkMonitors', () => {
  it('no active monitor rows → true (auto-advance)', async () => {
    const db = makeMockD1({ 'weblab_monitors': [] })
    const registry = new Map<string, MonitorFn>()
    expect(await checkMonitors(db, registry, 'stagebase-distance')).toBe(true)
  })

  it('active monitor, registered, green → true', async () => {
    const db = makeMockD1({ 'weblab_monitors': [{ monitor_key: 'my-monitor' }] })
    const registry = new Map<string, MonitorFn>([
      ['my-monitor', async () => ({ green: true })],
    ])
    expect(await checkMonitors(db, registry, 'stagebase-distance')).toBe(true)
  })

  it('active monitor, registered, red → false (skip cycle)', async () => {
    const db = makeMockD1({ 'weblab_monitors': [{ monitor_key: 'my-monitor' }] })
    const registry = new Map<string, MonitorFn>([
      ['my-monitor', async () => ({ green: false, detail: 'error rate high' })],
    ])
    expect(await checkMonitors(db, registry, 'stagebase-distance')).toBe(false)
  })

  it('unregistered monitor → green (forward-compat)', async () => {
    const db = makeMockD1({ 'weblab_monitors': [{ monitor_key: 'future-monitor' }] })
    const registry = new Map<string, MonitorFn>()
    expect(await checkMonitors(db, registry, 'stagebase-distance')).toBe(true)
  })

  it('D1 error → green (safe default)', async () => {
    const db = {
      prepare: () => ({
        bind: () => ({
          all: async () => { throw new Error('D1 unavailable') },
        }),
      }),
    } as unknown as D1Database
    const registry = new Map<string, MonitorFn>()
    expect(await checkMonitors(db, registry, 'stagebase-distance')).toBe(true)
  })
})

// ---------------------------------------------------------------------------
// S-WLv2-4 — evaluateFeature (7-step precedence)
// ---------------------------------------------------------------------------

describe('evaluateFeature', () => {
  it('step 1: kill_switch → treatment null', async () => {
    const db = makeMockD1({
      'weblab_features': [{ feature_key: 'f', kill_switch: 1, default_treatment: 'control', fail_mode: 'closed', ramp_bp: 0 }],
    })
    const result = await evaluateFeature(db, 'f', {})
    expect(result.treatment).toBeNull()
    expect(result.source).toBe('kill_switch')
  })

  it('step 2: email override → treatment from override', async () => {
    const db = makeMockD1({
      'weblab_features': [{ feature_key: 'f', kill_switch: 0, default_treatment: 'control', fail_mode: 'closed', ramp_bp: 0 }],
      'weblab_email_overrides': [{ treatment: 'T1' }],
    })
    const result = await evaluateFeature(db, 'f', { email: 'test@example.com' })
    expect(result.treatment).toBe('T1')
    expect(result.source).toBe('email_override')
  })

  it('step 4: entity grant — user (visitor override link)', async () => {
    const db = makeMockD1({
      'weblab_features': [{ feature_key: 'f', kill_switch: 0, default_treatment: 'control', fail_mode: 'closed', ramp_bp: 0 }],
      'weblab_email_overrides': [],
      'weblab_entity_grants': [{ treatment: 'T1' }],
    })
    const result = await evaluateFeature(db, 'f', { userId: 'visitor-uuid-123' })
    expect(result.treatment).toBe('T1')
    expect(result.source).toBe('entity_grant')
  })

  it('entity grant off → treatment null', async () => {
    const db = makeMockD1({
      'weblab_features': [{ feature_key: 'f', kill_switch: 0, default_treatment: 'control', fail_mode: 'closed', ramp_bp: 0 }],
      'weblab_email_overrides': [],
      'weblab_entity_grants': [{ treatment: 'off' }],
    })
    const result = await evaluateFeature(db, 'f', { userId: 'visitor-uuid-456' })
    expect(result.treatment).toBeNull()
    expect(result.source).toBe('entity_grant')
  })

  it('step 6: default treatment when ramp_bp=0 and no overrides', async () => {
    const db = makeMockD1({
      'weblab_features': [{ feature_key: 'f', kill_switch: 0, default_treatment: 'control', fail_mode: 'closed', ramp_bp: 0 }],
      'weblab_email_overrides': [],
      'weblab_entity_grants': [],
      'weblab_treatments': [],
    })
    const result = await evaluateFeature(db, 'f', {})
    expect(result.source).toBe('default')
    expect(result.treatment).toBe('control')
    expect(result.enrolled).toBe(false)
  })

  it('step 7: D1 error → fail_safe treatment null', async () => {
    const db = {
      prepare: (sql: string) => ({
        bind: (..._args: unknown[]) => ({
          first: async () => { throw new Error('D1 down') },
          all: async () => { throw new Error('D1 down') },
        }),
        all: async () => { throw new Error('D1 down') },
        first: async () => { throw new Error('D1 down') },
      }),
    } as unknown as D1Database
    const result = await evaluateFeature(db, 'f', {})
    expect(result.source).toBe('fail_safe')
  })

  it('unknown feature → fail_safe (closed mode)', async () => {
    const db = makeMockD1({ 'weblab_features': [] })
    const result = await evaluateFeature(db, 'unknown-feature', {})
    expect(result.source).toBe('fail_safe')
    expect(result.treatment).toBeNull()
  })
})

// ---------------------------------------------------------------------------
// S-WLv2-5 — writeExposure
// ---------------------------------------------------------------------------

describe('writeExposure', () => {
  const baseResult = { treatment: 'control', source: 'default' as const, enrolled: false, bucket: null }

  it('anonymous entity (null) → skips INSERT', async () => {
    let insertCalled = false
    const db = {
      prepare: () => ({
        bind: (..._args: unknown[]) => ({ run: async () => { insertCalled = true; return { success: true } } }),
      }),
    } as unknown as D1Database
    await writeExposure(db, baseResult, { featureKey: 'stagebase-distance', entityType: 'user', entityId: null })
    expect(insertCalled).toBe(false)
  })

  it('visitor entity → INSERT called', async () => {
    let insertCalled = false
    const db = {
      prepare: () => ({
        bind: (..._args: unknown[]) => ({ run: async () => { insertCalled = true; return { success: true } } }),
      }),
    } as unknown as D1Database
    await writeExposure(db, baseResult, { featureKey: 'stagebase-distance', entityType: 'user', entityId: 'visitor-uuid' })
    expect(insertCalled).toBe(true)
  })

  it('D1 error → swallows without throwing (INV-EXP-NOTHROW)', async () => {
    const db = {
      prepare: () => ({
        bind: () => ({ run: async () => { throw new Error('INSERT failed') } }),
      }),
    } as unknown as D1Database
    await expect(
      writeExposure(db, baseResult, { featureKey: 'stagebase-distance', entityType: 'user', entityId: 'visitor-abc' }),
    ).resolves.not.toThrow()
  })
})

// ---------------------------------------------------------------------------
// S-WLv2-6 — runWeblabRolloutAdvances
// ---------------------------------------------------------------------------

describe('runWeblabRolloutAdvances', () => {
  it('no eligible features → completes without error', async () => {
    const db = makeMockD1({ 'weblab_features': [] })
    await expect(runWeblabRolloutAdvances(db)).resolves.not.toThrow()
  })

  it('monitor red → no UPDATE fired', async () => {
    const updatesRun: string[] = []
    const makeSqlStmt = (sql: string) => {
      const stmt = {
        all: async () => {
          if (sql.includes('weblab_features')) return { results: [{ feature_key: 'f', rollout_state: 'experiment', rollout_step_index: 0, rollout_next_step_at: '2020-01-01T00:00:00Z', ramp_bp: 100 }] }
          if (sql.includes('weblab_monitors')) return { results: [{ monitor_key: 'red-mon' }] }
          return { results: [] }
        },
        run: async () => { updatesRun.push(sql); return { success: true } },
        first: async () => null,
        bind: (..._args: unknown[]) => stmt,
      }
      return stmt
    }
    const db = { prepare: makeSqlStmt } as unknown as D1Database
    const registry = new Map<string, MonitorFn>([['red-mon', async () => ({ green: false })]])
    await runWeblabRolloutAdvances(db, registry)
    expect(updatesRun.filter((s) => s.includes('UPDATE'))).toHaveLength(0)
  })

  it('monitor green → UPDATE and audit rows fired', async () => {
    const statementsSql: string[] = []
    const makeSqlStmt = (sql: string) => {
      const stmt = {
        all: async () => {
          if (sql.includes('weblab_features')) return { results: [{ feature_key: 'f', rollout_state: 'experiment', rollout_step_index: 0, rollout_next_step_at: '2020-01-01T00:00:00Z', ramp_bp: 100 }] }
          if (sql.includes('weblab_monitors')) return { results: [] }
          return { results: [] }
        },
        run: async () => { statementsSql.push(sql); return { success: true } },
        first: async () => null,
        bind: (..._args: unknown[]) => stmt,
      }
      return stmt
    }
    const db = { prepare: makeSqlStmt } as unknown as D1Database
    const registry = new Map<string, MonitorFn>()
    await runWeblabRolloutAdvances(db, registry)
    const updates = statementsSql.filter((s) => s.includes('UPDATE'))
    const audits = statementsSql.filter((s) => s.includes('weblab_audit'))
    expect(updates.length).toBeGreaterThanOrEqual(1)
    expect(audits.length).toBeGreaterThanOrEqual(2)
  })
})
