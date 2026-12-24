/**
 * Local D1 helpers shared by the listings.mjs integration tests.
 * Every child process is async (lesson.vitest-execsync-ontaskupdate-timeout~a5e8a501).
 */
import { execFile } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'

const ROOT = join(import.meta.dirname, '../..')
const NODE = process.execPath
const WRANGLER = join(ROOT, 'node_modules/.bin/wrangler')
const DB = 'stagebase-db'

// Every child process is async. A synchronous wrangler call blocks the
// vitest worker for seconds and it misses its "onTaskUpdate" RPC to the
// main process (lesson.vitest-execsync-ontaskupdate-timeout~a5e8a501).
const run = promisify(execFile)
const ENV = {
  ...process.env,
  CI: 'true',
  PATH: `${join(ROOT, 'node_modules/.bin')}:${process.env.PATH ?? ''}`,
}

export async function wrangler(args: string[]): Promise<string> {
  const { stdout } = await run(WRANGLER, args, { cwd: ROOT, env: ENV, maxBuffer: 16 << 20 })
  return stdout
}

// ── D1 helpers ─────────────────────────────────────────────────────────────

export async function d1Query(sql: string): Promise<Record<string, unknown>[]> {
  const raw = await wrangler(['d1', 'execute', DB, '--local', '--command', sql, '--json'])
  const parsed = JSON.parse(raw.trim())
  return (parsed[0]?.results ?? []) as Record<string, unknown>[]
}

export async function d1Exec(sql: string): Promise<void> {
  await wrangler(['d1', 'execute', DB, '--local', '--command', sql])
}

export async function runListings(args: string): Promise<string> {
  const { stdout } = await run(
    NODE,
    [join(ROOT, 'scripts/listings.mjs'), '--local', ...args.split(' ')],
    { cwd: ROOT, env: ENV, maxBuffer: 16 << 20 },
  )
  return stdout
}

/**
 * Bring local D1 up to date with migrations/. A fresh worktree has an
 * empty local database. Some migrations are data fixes aimed at
 * production rows (0018 inserts events for prod venues) and fail on an
 * empty database with a foreign-key error, which stops `migrations apply`
 * and leaves later tables missing. Such a migration is recorded as
 * applied locally, with a warning, and the apply is retried.
 */
export async function ensureLocalSchema(): Promise<void> {
  const skipped: string[] = []
  for (let attempt = 0; attempt < 20; attempt++) {
    try {
      await wrangler(['d1', 'migrations', 'apply', DB, '--local'])
      if (skipped.length) {
        console.warn(`local D1: skipped migrations that failed on an empty DB: ${skipped.join(', ')}`)
      }
      return
    } catch (e) {
      // wrangler records each migration as it applies, so the one that
      // failed is the first file in migrations/ that d1_migrations lacks.
      const failed = await firstUnappliedMigration()
      if (!failed || skipped.includes(failed)) throw e
      skipped.push(failed)
      await d1Exec(`INSERT INTO d1_migrations (name) VALUES ('${failed}')`)
    }
  }
  throw new Error('local D1: migrations did not converge after 20 attempts')
}

async function firstUnappliedMigration(): Promise<string | null> {
  let applied = new Set<string>()
  try {
    applied = new Set((await d1Query('SELECT name FROM d1_migrations')).map(r => String(r.name)))
  } catch { /* table not created yet */ }
  const files = readdirSync(join(ROOT, 'migrations')).filter(f => f.endsWith('.sql')).sort()
  return files.find(f => !applied.has(f)) ?? null
}

/**
 * Run listings.mjs --local with an argument list (values may hold spaces).
 * `extraEnv` adds or overrides environment variables for that one run.
 */
export async function runListingsArgs(
  args: string[], extraEnv: Record<string, string> = {},
): Promise<string> {
  const { stdout } = await run(
    NODE,
    [join(ROOT, 'scripts/listings.mjs'), '--local', ...args],
    { cwd: ROOT, env: { ...ENV, ...extraEnv }, maxBuffer: 16 << 20 },
  )
  return stdout
}
