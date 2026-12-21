/// <reference types="@cloudflare/workers-types" />
/**
 * Weblab v2 — feature-flag and experiment system for Stagebase.
 *
 * Copied from iris/worker/weblab.ts and adapted for Stagebase:
 *   - Anonymous visitors only (no login); entity ID = sb_vid cookie UUID.
 *   - businessId is never used; kept in EvalContext for API compatibility.
 *   - FEATURE_KEYS_FOR_CLIENT lists Stagebase features.
 *   - Signed override-link flow: /-/wo sets an entity grant for the visitor.
 *
 * Implements specs:
 *   S-WLv2-4 (evaluation engine)
 *   S-WLv2-5 (exposure ledger)
 *   S-WLv2-6 (rollout scheduler)
 *   S-WLv2-7 (monitor gate)
 *   S-WLv2-9 (client bundle)
 *
 * Evaluation precedence (first match wins):
 *   1. Kill switch   → treatment null
 *   2. Email override
 *   3. Entity grant — business  (Stagebase: unused, kept for compat)
 *   4. Entity grant — user      (Stagebase: visitor grant via override link)
 *   5. Ramp + treatment assignment (FNV-32 bucketing by sb_vid)
 *   6. Default treatment
 *   7. Fail safe (D1 error path)
 */

// ---------------------------------------------------------------------------
// S-WLv2-2 FR5 — FNV-32 hash (Fowler-Noll-Vo 1a, 32-bit)
// ---------------------------------------------------------------------------

export function fnv32(input: string): number {
  const FNV_OFFSET = 2166136261 // 0x811c9dc5
  const FNV_PRIME  = 16777619   // 0x01000193
  const bytes = new TextEncoder().encode(input)
  let hash = FNV_OFFSET >>> 0
  for (const b of bytes) {
    hash = ((hash ^ b) >>> 0)
    hash = Math.imul(hash, FNV_PRIME) >>> 0
  }
  return hash >>> 0
}

// ---------------------------------------------------------------------------
// S-WLv2-4 FR2 — EvalResult type
// ---------------------------------------------------------------------------

export interface EvalContext {
  userId?: string | null
  businessId?: string | null  // unused in Stagebase; kept for API compat
  email?: string | null
}

export interface EvalResult {
  treatment: string | null
  source:
    | 'kill_switch'
    | 'email_override'
    | 'entity_grant'
    | 'ramp'
    | 'default'
    | 'fail_safe'
  enrolled: boolean   // true only when source === 'ramp'
  bucket: number | null  // 0–9999 when source === 'ramp', null otherwise
}

// ---------------------------------------------------------------------------
// S-WLv2-4 — evaluateFeature
// ---------------------------------------------------------------------------

export async function evaluateFeature(
  db: D1Database,
  featureKey: string,
  context: EvalContext = {},
  env?: { WEBLAB_FAIL_MODE?: string },
): Promise<EvalResult> {
  try {
    const feature = await db
      .prepare(
        `SELECT kill_switch, fail_mode, default_treatment, ramp_bp
         FROM weblab_features WHERE feature_key = ?`,
      )
      .bind(featureKey)
      .first<{
        kill_switch: number
        fail_mode: string
        default_treatment: string
        ramp_bp: number
      }>()

    if (!feature) {
      const mode = env?.WEBLAB_FAIL_MODE ?? 'closed'
      return {
        treatment: mode === 'open' ? 'control' : null,
        source: 'fail_safe',
        enrolled: false,
        bucket: null,
      }
    }

    // Step 1: Kill switch
    if (feature.kill_switch === 1) {
      return { treatment: null, source: 'kill_switch', enrolled: false, bucket: null }
    }

    // Step 2: Email override
    if (context.email) {
      const override = await db
        .prepare(
          `SELECT treatment FROM weblab_email_overrides
           WHERE feature_key = ? AND email = ? AND revoked_at IS NULL LIMIT 1`,
        )
        .bind(featureKey, context.email.toLowerCase())
        .first<{ treatment: string }>()
      if (override) {
        return { treatment: override.treatment, source: 'email_override', enrolled: false, bucket: null }
      }
    }

    // Step 3: Entity grant — business (Stagebase: businessId always null)
    if (context.businessId) {
      const grant = await db
        .prepare(
          `SELECT treatment FROM weblab_entity_grants
           WHERE feature_key = ? AND entity_type = 'business'
             AND entity_id = ? AND revoked_at IS NULL LIMIT 1`,
        )
        .bind(featureKey, context.businessId)
        .first<{ treatment: string }>()
      if (grant) {
        return {
          treatment: grant.treatment === 'off' ? null : grant.treatment,
          source: 'entity_grant',
          enrolled: false,
          bucket: null,
        }
      }
    }

    // Step 4: Entity grant — user (Stagebase: visitor grant via override link)
    if (context.userId) {
      const grant = await db
        .prepare(
          `SELECT treatment FROM weblab_entity_grants
           WHERE feature_key = ? AND entity_type = 'user'
             AND entity_id = ? AND revoked_at IS NULL LIMIT 1`,
        )
        .bind(featureKey, context.userId)
        .first<{ treatment: string }>()
      if (grant) {
        return {
          treatment: grant.treatment === 'off' ? null : grant.treatment,
          source: 'entity_grant',
          enrolled: false,
          bucket: null,
        }
      }
    }

    // Step 5: Ramp (uses sb_vid as userId)
    if (feature.ramp_bp > 0 && (context.userId || context.businessId)) {
      const entityId = context.userId ?? context.businessId!
      const enrollmentBucket = fnv32(entityId + ':' + featureKey) % 10000
      if (enrollmentBucket < feature.ramp_bp) {
        const rows = await db
          .prepare(
            `SELECT treatment_key, allocation_bp FROM weblab_treatments
             WHERE feature_key = ? ORDER BY treatment_key ASC`,
          )
          .bind(featureKey)
          .all<{ treatment_key: string; allocation_bp: number }>()
        const treatments = rows.results ?? []
        const sumAlloc = treatments.reduce((s, t) => s + t.allocation_bp, 0)
        if (sumAlloc > 0) {
          const treatmentBucket = fnv32(entityId + ':' + featureKey + ':treatment') % sumAlloc
          let cum = 0
          for (const t of treatments) {
            cum += t.allocation_bp
            if (treatmentBucket < cum) {
              return { treatment: t.treatment_key, source: 'ramp', enrolled: true, bucket: enrollmentBucket }
            }
          }
        }
      }
    }

    // Step 6: Default
    return {
      treatment: feature.default_treatment,
      source: 'default',
      enrolled: false,
      bucket: null,
    }

  } catch (err) {
    console.error(`[weblab] evaluateFeature error for ${featureKey}:`, err)
    return { treatment: null, source: 'fail_safe', enrolled: false, bucket: null }
  }
}

// ---------------------------------------------------------------------------
// S-WLv2-5 — writeExposure
// ---------------------------------------------------------------------------

export async function writeExposure(
  db: D1Database,
  result: EvalResult,
  context: {
    featureKey: string
    entityType: 'user' | 'business'
    entityId: string | null
    requestId?: string
  },
): Promise<void> {
  if (!context.entityId) return  // INV-EXP-ANON-SKIP: skip anonymous
  if (result.source === 'kill_switch') return
  try {
    await db
      .prepare(
        `INSERT INTO weblab_exposures
           (feature_key, entity_type, entity_id, evaluated_at, bucket,
            treatment, source, request_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        context.featureKey,
        context.entityType,
        context.entityId,
        new Date().toISOString(),
        result.bucket,
        result.treatment ?? '',
        result.source,
        context.requestId ?? null,
      )
      .run()
  } catch (err) {
    console.error('[weblab] writeExposure error:', err)  // INV-EXP-NOTHROW
  }
}

// ---------------------------------------------------------------------------
// S-WLv2-9 — Client bundle
// ---------------------------------------------------------------------------

/** Feature keys sent to Stagebase React components. Add flags here. */
export const FEATURE_KEYS_FOR_CLIENT = [
  'stagebase-by-venue',
  'stagebase-distance',
  'stagebase-skipped-events',
] as const satisfies readonly string[]

export interface ClientBundleContext {
  userId: string | null    // sb_vid visitor ID
  businessId: string | null
  email: string | null
  featureKeys: readonly string[]
}

export interface ClientBundle {
  features: Record<string, { treatment: string | null; enrolled: boolean }>
}

export async function buildClientBundle(
  db: D1Database,
  ctx: ClientBundleContext,
  executionCtx?: ExecutionContext,
): Promise<ClientBundle> {
  const bundle: ClientBundle = { features: {} }
  const evalCtx: EvalContext = {
    userId: ctx.userId ?? undefined,
    businessId: ctx.businessId ?? undefined,
    email: ctx.email ?? undefined,
  }
  for (const featureKey of ctx.featureKeys) {
    const result = await evaluateFeature(db, featureKey, evalCtx)
    bundle.features[featureKey] = { treatment: result.treatment, enrolled: result.enrolled }
    if (executionCtx && ctx.userId) {
      executionCtx.waitUntil(
        writeExposure(db, result, {
          featureKey,
          entityType: 'user',
          entityId: ctx.userId,
        }),
      )
    }
  }
  return bundle
}

// ---------------------------------------------------------------------------
// S-WLv2-6 — Rollout state machine
// ---------------------------------------------------------------------------

const EXPERIMENT_STEPS: number[] = [100, 500, 1000, 2500, 5000]
const LAUNCH_STEPS: number[]     = [5000, 6250, 7500, 8750, 10000]
const H24 = 24 * 60 * 60 * 1000
const H48 = 48 * 60 * 60 * 1000

function isoNow(): string { return new Date().toISOString() }
function isoPlus(ms: number): string { return new Date(Date.now() + ms).toISOString() }

async function emitAudit(
  db: D1Database,
  featureKey: string,
  changedBy: string,
  fieldChanged: string,
  oldValue: string | null,
  newValue: string | null,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO weblab_audit
         (feature_key, changed_at, changed_by, field_changed, old_value, new_value)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .bind(featureKey, isoNow(), changedBy, fieldChanged, oldValue, newValue)
    .run()
}

export async function startRollout(db: D1Database, featureKey: string): Promise<void> {
  const row = await db
    .prepare('SELECT rollout_state FROM weblab_features WHERE feature_key = ?')
    .bind(featureKey).first<{ rollout_state: string }>()
  if (!row || row.rollout_state !== 'off') throw new Error(`start: state must be 'off', got '${row?.rollout_state}'`)
  const now = isoNow()
  await db
    .prepare(
      `UPDATE weblab_features SET
         rollout_state = 'experiment', rollout_step_index = 0, ramp_bp = 100,
         rollout_started_at = ?, rollout_next_step_at = ?, updated_at = ?
       WHERE feature_key = ?`,
    )
    .bind(now, isoPlus(H24), now, featureKey).run()
  await emitAudit(db, featureKey, 'admin-script', 'rollout_state', 'off', 'experiment')
}

export async function launchRollout(db: D1Database, featureKey: string): Promise<void> {
  const row = await db
    .prepare('SELECT rollout_state FROM weblab_features WHERE feature_key = ?')
    .bind(featureKey).first<{ rollout_state: string }>()
  if (!row || row.rollout_state !== 'experiment_hold') throw new Error(`launch: state must be 'experiment_hold', got '${row?.rollout_state}'`)
  const now = isoNow()
  await db
    .prepare(
      `UPDATE weblab_features SET
         rollout_state = 'launch', rollout_step_index = 0,
         rollout_next_step_at = ?, updated_at = ?
       WHERE feature_key = ?`,
    )
    .bind(isoPlus(H48), now, featureKey).run()
  await emitAudit(db, featureKey, 'admin-script', 'rollout_state', 'experiment_hold', 'launch')
}

export async function pauseRollout(db: D1Database, featureKey: string): Promise<void> {
  const row = await db
    .prepare('SELECT rollout_state FROM weblab_features WHERE feature_key = ?')
    .bind(featureKey).first<{ rollout_state: string }>()
  if (!row || !['experiment', 'launch'].includes(row.rollout_state)) {
    throw new Error(`pause: state must be experiment or launch, got '${row?.rollout_state}'`)
  }
  const now = isoNow()
  await db
    .prepare(
      `UPDATE weblab_features SET rollout_state = 'paused', rollout_next_step_at = NULL,
         updated_at = ? WHERE feature_key = ?`,
    )
    .bind(now, featureKey).run()
  await emitAudit(db, featureKey, 'admin-script', 'rollout_state', row.rollout_state, 'paused')
}

export async function resumeRollout(db: D1Database, featureKey: string): Promise<void> {
  const row = await db
    .prepare('SELECT rollout_state FROM weblab_features WHERE feature_key = ?')
    .bind(featureKey).first<{ rollout_state: string }>()
  if (!row || row.rollout_state !== 'paused') {
    throw new Error(`resume: state must be 'paused', got '${row?.rollout_state}'`)
  }
  const audit = await db
    .prepare(
      `SELECT new_value FROM weblab_audit
       WHERE feature_key = ? AND field_changed = 'rollout_state'
         AND new_value IN ('experiment', 'launch')
       ORDER BY changed_at DESC LIMIT 1`,
    )
    .bind(featureKey).first<{ new_value: string }>()
  const prior = audit?.new_value ?? 'experiment'
  const interval = prior === 'launch' ? H48 : H24
  const now = isoNow()
  await db
    .prepare(
      `UPDATE weblab_features SET rollout_state = ?, rollout_next_step_at = ?,
         updated_at = ? WHERE feature_key = ?`,
    )
    .bind(prior, isoPlus(interval), now, featureKey).run()
  await emitAudit(db, featureKey, 'admin-script', 'rollout_state', 'paused', prior)
}

export async function killFeature(db: D1Database, featureKey: string): Promise<void> {
  const row = await db
    .prepare('SELECT kill_switch FROM weblab_features WHERE feature_key = ?')
    .bind(featureKey).first<{ kill_switch: number }>()
  const now = isoNow()
  await db
    .prepare(
      `UPDATE weblab_features SET kill_switch = 1, rollout_state = 'killed',
         rollout_next_step_at = NULL, updated_at = ? WHERE feature_key = ?`,
    )
    .bind(now, featureKey).run()
  await emitAudit(db, featureKey, 'admin-script', 'kill_switch', String(row?.kill_switch ?? 0), '1')
  await emitAudit(db, featureKey, 'admin-script', 'rollout_state', null, 'killed')
}

export async function reviveFeature(db: D1Database, featureKey: string): Promise<void> {
  const now = isoNow()
  await db
    .prepare(
      `UPDATE weblab_features SET kill_switch = 0, rollout_state = 'off',
         updated_at = ? WHERE feature_key = ?`,
    )
    .bind(now, featureKey).run()
  await emitAudit(db, featureKey, 'admin-script', 'kill_switch', '1', '0')
  await emitAudit(db, featureKey, 'admin-script', 'rollout_state', 'killed', 'off')
}

export async function resetRollout(db: D1Database, featureKey: string): Promise<void> {
  const row = await db
    .prepare('SELECT rollout_state FROM weblab_features WHERE feature_key = ?')
    .bind(featureKey).first<{ rollout_state: string }>()
  const now = isoNow()
  await db
    .prepare(
      `UPDATE weblab_features SET rollout_state = 'off', ramp_bp = 0, rollout_step_index = 0,
         rollout_started_at = NULL, rollout_next_step_at = NULL, updated_at = ?
       WHERE feature_key = ?`,
    )
    .bind(now, featureKey).run()
  await emitAudit(db, featureKey, 'admin-script', 'rollout_state', row?.rollout_state ?? null, 'off')
}

export async function setRamp(db: D1Database, featureKey: string, rampBp: number): Promise<void> {
  if (rampBp < 0 || rampBp > 10000) throw new Error(`ramp_bp must be 0–10000, got ${rampBp}`)
  const row = await db
    .prepare('SELECT ramp_bp FROM weblab_features WHERE feature_key = ?')
    .bind(featureKey).first<{ ramp_bp: number }>()
  const now = isoNow()
  await db
    .prepare(`UPDATE weblab_features SET ramp_bp = ?, updated_at = ? WHERE feature_key = ?`)
    .bind(rampBp, now, featureKey).run()
  await emitAudit(db, featureKey, 'admin-script', 'ramp_bp', String(row?.ramp_bp ?? 0), String(rampBp))
}

// ---------------------------------------------------------------------------
// S-WLv2-7 — Monitor Gate
// ---------------------------------------------------------------------------

export type MonitorFn = (
  db: D1Database,
  featureKey: string,
) => Promise<{ green: boolean; detail?: string }>

export const monitorRegistry = new Map<string, MonitorFn>()

export async function checkMonitors(
  db: D1Database,
  registry: Map<string, MonitorFn>,
  featureKey: string,
): Promise<boolean> {
  try {
    const rows = await db
      .prepare(
        `SELECT monitor_key FROM weblab_monitors
         WHERE feature_key = ? AND is_active = 1`,
      )
      .bind(featureKey)
      .all<{ monitor_key: string }>()

    const activeKeys = rows.results ?? []
    if (activeKeys.length === 0) return true

    for (const { monitor_key } of activeKeys) {
      const fn = registry.get(monitor_key)
      if (!fn) continue
      const result = await fn(db, featureKey)
      if (!result.green) {
        console.log(`[weblab] monitor ${monitor_key} red for ${featureKey}: ${result.detail ?? ''}`)
        return false
      }
    }
    return true
  } catch (err) {
    console.warn(`[weblab] checkMonitors error for ${featureKey}:`, err)
    return true  // INV-MG-NOTHROW
  }
}

// ---------------------------------------------------------------------------
// S-WLv2-6 FR5 — advance() — cron-driven step advancement
// ---------------------------------------------------------------------------

interface FeatureRow {
  feature_key: string
  rollout_state: string
  rollout_step_index: number
  rollout_next_step_at: string | null
  ramp_bp: number
}

async function advanceFeature(
  db: D1Database,
  f: FeatureRow,
  registry: Map<string, MonitorFn>,
): Promise<void> {
  const now = Date.now()
  const nextAt = f.rollout_next_step_at ? new Date(f.rollout_next_step_at).getTime() : null
  if (!nextAt || now < nextAt) return

  const isExperiment = f.rollout_state === 'experiment'
  const isLaunch = f.rollout_state === 'launch'
  if (!isExperiment && !isLaunch) return

  const allGreen = await checkMonitors(db, registry, f.feature_key)
  if (!allGreen) {
    console.log(`[weblab] monitor hold — skipping advance for ${f.feature_key}`)
    return
  }

  const steps = isExperiment ? EXPERIMENT_STEPS : LAUNCH_STEPS
  const stepInterval = isExperiment ? H24 : H48
  const idx = f.rollout_step_index

  if (idx < 4) {
    const newIdx = idx + 1
    const newRamp = steps[newIdx]
    const nextStep = isoPlus(stepInterval)
    const nowIso = isoNow()
    await db
      .prepare(
        `UPDATE weblab_features SET ramp_bp = ?, rollout_step_index = ?,
           rollout_next_step_at = ?, updated_at = ? WHERE feature_key = ?`,
      )
      .bind(newRamp, newIdx, nextStep, nowIso, f.feature_key).run()
    await emitAudit(db, f.feature_key, 'cron-advance', 'ramp_bp', String(f.ramp_bp), String(newRamp))
    await emitAudit(db, f.feature_key, 'cron-advance', 'rollout_step_index', String(idx), String(newIdx))
    console.log(`[weblab] advanced ${f.feature_key}: step ${newIdx}, ramp_bp ${newRamp}`)
  } else {
    const nowIso = isoNow()
    if (isExperiment) {
      await db
        .prepare(
          `UPDATE weblab_features SET rollout_state = 'experiment_hold', ramp_bp = 5000,
             rollout_next_step_at = NULL, updated_at = ? WHERE feature_key = ?`,
        )
        .bind(nowIso, f.feature_key).run()
      await emitAudit(db, f.feature_key, 'cron-advance', 'rollout_state', 'experiment', 'experiment_hold')
    } else {
      await db
        .prepare(
          `UPDATE weblab_features SET rollout_state = 'full', ramp_bp = 10000,
             rollout_next_step_at = NULL, updated_at = ? WHERE feature_key = ?`,
        )
        .bind(nowIso, f.feature_key).run()
      await emitAudit(db, f.feature_key, 'cron-advance', 'rollout_state', 'launch', 'full')
    }
  }
}

export async function runWeblabRolloutAdvances(
  db: D1Database,
  registry: Map<string, MonitorFn> = monitorRegistry,
): Promise<void> {
  try {
    const rows = await db
      .prepare(
        `SELECT feature_key, rollout_state, rollout_step_index, rollout_next_step_at, ramp_bp
         FROM weblab_features
         WHERE rollout_state IN ('experiment', 'launch')
           AND rollout_next_step_at IS NOT NULL
           AND rollout_next_step_at <= datetime('now')`,
      )
      .all<FeatureRow>()
    for (const row of rows.results ?? []) {
      await advanceFeature(db, row, registry).catch((e) =>
        console.error(`[weblab] advance error for ${row.feature_key}:`, e),
      )
    }
  } catch (err) {
    console.error('[weblab] runWeblabRolloutAdvances error:', err)
  }
}
