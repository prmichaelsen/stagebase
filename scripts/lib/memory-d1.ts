/**
 * @scry.entry
 * id: code.stagebase-memory-d1~2e22de7d
 * kind: code
 * status: active
 * weight: 0.5
 * tags: ["topic:stagebase", "stagebase", "topic:testing", "testing", "d1", "sqlite", "vitest"]
 * summary: >
 *   An in-memory D1 stand-in for Stagebase tests: node:sqlite with the real
 *   schema from migrations/, behind D1's prepare, bind, all, first and run.
 *   It runs a query for real in milliseconds, without wrangler or the local
 *   D1 file. Also: memoryD1, fake D1, test database, no such column, fast
 *   SQL test, node sqlite.
 * rationale: >
 *   The host dashboard's query named columns that do not exist and no test
 *   ran it, so it failed for every signed-in host until 2027-01-01.
 * applies: >
 *   testing a D1 query, adding a query to src/, replacing a hand-written D1 mock
 * seeded_questions:
 *   - "How do I test a Stagebase D1 query without wrangler?"
 *   - "memoryD1 vitest"
 * @scry.entry.end
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { DatabaseSync, SQLInputValue } from 'node:sqlite'

const MIGRATIONS = join(import.meta.dirname, '../../migrations')

export function memoryD1(): { db: D1Database; exec: (sql: string) => void } {
  // getBuiltinModule, because vite resolves an import of node:sqlite to "sqlite".
  const sqlite = process.getBuiltinModule('node:sqlite')
  // Foreign keys stay off: some migrations are data fixes for production rows.
  const raw: DatabaseSync = new sqlite.DatabaseSync(':memory:', { enableForeignKeyConstraints: false })
  for (const f of readdirSync(MIGRATIONS).filter(n => n.endsWith('.sql')).sort()) {
    raw.exec(readFileSync(join(MIGRATIONS, f), 'utf8'))
  }
  const statement = (sql: string, args: SQLInputValue[] = []) => ({
    bind: (...a: SQLInputValue[]) => statement(sql, a),
    all: async () => ({ results: raw.prepare(sql).all(...args) }),
    first: async () => raw.prepare(sql).get(...args) ?? null,
    run: async () => ({ meta: { changes: Number(raw.prepare(sql).run(...args).changes) } }),
  })
  return {
    db: { prepare: (sql: string) => statement(sql) } as unknown as D1Database,
    exec: sql => raw.exec(sql),
  }
}
