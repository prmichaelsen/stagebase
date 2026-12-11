#!/usr/bin/env node
/**
 * Stagebase feedback script — read path for stagebase-validator (corrections)
 * and stagebase-scout (suggestions).
 *
 * Subcommands:
 *   list [--kind correction|suggestion] [--status open|done|rejected] [--limit N]
 *   close <id> --status done|rejected --by <track> [--note "..."]
 *
 * Global flags:
 *   --local   use local D1 (for tests)
 *
 * Examples:
 *   node scripts/feedback.mjs list --kind correction --status open
 *   node scripts/feedback.mjs list --kind suggestion
 *   node scripts/feedback.mjs close fb_abc123 --status done \
 *       --by stagebase-validator --note "Verified, updated schedule"
 *   node scripts/feedback.mjs close fb_abc123 --status rejected \
 *       --by stagebase-validator --note "test"
 */

import { execSync } from 'node:child_process'

const DB = 'stagebase-db'

// ── helpers ───────────────────────────────────────────────────────────────

function isLocal() { return process.argv.includes('--local') }
function dbFlag() { return isLocal() ? '--local' : '--remote' }

function getArg(argv, flag) {
  const i = argv.indexOf(flag)
  return i !== -1 && i + 1 < argv.length ? argv[i + 1] : null
}

function esc(v) {
  if (v == null) return 'NULL'
  return `'${String(v).replace(/'/g, "''")}'`
}

function flatSql(sql) {
  // Collapse whitespace so the SQL is a single line — avoids shell
  // interpretation of \n when passed as a JSON.stringify'd argument.
  return sql.replace(/\s+/g, ' ').trim()
}

function query(sql) {
  const result = execSync(
    `npx wrangler d1 execute ${DB} ${dbFlag()} --json --command ${JSON.stringify(flatSql(sql))}`,
    { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] },
  )
  const parsed = JSON.parse(result)
  return parsed[0]?.results ?? []
}

function execute(sql) {
  execSync(
    `npx wrangler d1 execute ${DB} ${dbFlag()} --command ${JSON.stringify(flatSql(sql))}`,
    { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] },
  )
}

// ── subcommands ───────────────────────────────────────────────────────────

function cmdList(argv) {
  const kind   = getArg(argv, '--kind')
  const status = getArg(argv, '--status') ?? 'open'
  const limit  = parseInt(getArg(argv, '--limit') ?? '50', 10)

  const clauses = [`f.status = ${esc(status)}`]
  if (kind) clauses.push(`f.kind = ${esc(kind)}`)

  const sql = `
    SELECT f.id, f.kind, f.series_id, f.reasons, f.body,
           f.source_url, f.email, f.created_at, f.status,
           f.handled_by, f.note, s.name AS series_name
    FROM feedback f
    LEFT JOIN series s ON s.id = f.series_id
    WHERE ${clauses.join(' AND ')}
    ORDER BY f.created_at DESC
    LIMIT ${limit}
  `
  const rows = query(sql)
  if (rows.length === 0) {
    console.log(`No ${status} feedback${kind ? ` of kind ${kind}` : ''}.`)
    return
  }
  for (const r of rows) {
    console.log('---')
    console.log(`id:         ${r.id}`)
    console.log(`kind:       ${r.kind}`)
    if (r.series_id) console.log(`series:     ${r.series_id} (${r.series_name ?? 'unknown'})`)
    console.log(`status:     ${r.status}`)
    console.log(`created_at: ${new Date(r.created_at * 1000).toISOString()}`)
    try {
      const reasons = JSON.parse(r.reasons ?? '[]')
      if (reasons.length) console.log(`reasons:    ${reasons.join(', ')}`)
    } catch {}
    if (r.body) console.log(`body:       ${r.body.replace(/\n/g, ' ↵ ')}`)
    if (r.source_url) console.log(`source_url: ${r.source_url}`)
    if (r.email) console.log(`email:      (present — not shown)`)
    if (r.handled_by) console.log(`handled_by: ${r.handled_by}`)
    if (r.note) console.log(`note:       ${r.note}`)
  }
  console.log(`---\n${rows.length} row(s)`)
}

function cmdClose(argv) {
  const id = argv[0]
  if (!id) { console.error('Usage: feedback.mjs close <id> --status done|rejected --by <track>'); process.exit(1) }

  const status = getArg(argv, '--status')
  if (status !== 'done' && status !== 'rejected') {
    console.error('--status must be done or rejected')
    process.exit(1)
  }

  const by   = getArg(argv, '--by')
  if (!by) { console.error('--by <track> is required'); process.exit(1) }

  const note = getArg(argv, '--note')

  const sql = `
    UPDATE feedback
    SET status      = ${esc(status)},
        handled_by  = ${esc(by)},
        note        = ${esc(note)}
    WHERE id = ${esc(id)}
  `
  execute(sql)
  console.log(`Closed ${id} as ${status} by ${by}${note ? ` — "${note}"` : ''}`)
}

// ── main ──────────────────────────────────────────────────────────────────

const args = process.argv.slice(2).filter(a => a !== '--local')
const cmd  = args[0]
const rest = args.slice(1)

if (cmd === 'list') {
  cmdList(rest)
} else if (cmd === 'close') {
  cmdClose(rest)
} else {
  console.error('Usage: feedback.mjs list|close ...')
  process.exit(1)
}
