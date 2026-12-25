/**
 * Script side of src/lib/verdict-rule.mjs: read a series' latest valid check
 * and bring its future generator/crawler events to the matching status.
 * `db` is { query, exec, esc } as in listings.mjs.
 */

import {
  statusFromVerdict, latestValidChecksSql,
  SERIES_WITH_FUTURE_EVENTS_SQL, MISALIGNED_EVENTS_WHERE,
} from '../../src/lib/verdict-rule.mjs'

const RANK = { unverified: 0, likely: 1, confirmed: 2 }

/** Fill `?` placeholders. Numbers stay unquoted so comparisons stay numeric. */
function bind(esc, sql, ...params) {
  let i = 0
  return sql.replace(/\?/g, () => {
    const p = params[i++]
    return typeof p === 'number' ? String(p) : esc(p)
  })
}

const nowSec = () => Math.floor(Date.now() / 1000)

/** The status a series' events should carry now, and the check behind it. */
export function seriesTarget({ query, esc }, seriesId) {
  const [check] = query(latestValidChecksSql(`AND series_id = ${esc(seriesId)}`))
  const checkedAt = check?.checked_at ?? 0
  const status = statusFromVerdict(check?.new_status ?? null, check?.checked_at ?? null, nowSec())
  return { status, checkedAt }
}

/**
 * Set one series' future generator/crawler events to its target status.
 *
 * @returns {{ status: string, upgraded: number, downgraded: number }}
 */
export function alignSeriesEvents(db, seriesId, today) {
  const { query, exec, esc } = db
  const { status, checkedAt } = seriesTarget(db, seriesId)
  const where = bind(esc, MISALIGNED_EVENTS_WHERE, seriesId, today, status, checkedAt)
  let upgraded = 0
  let downgraded = 0
  for (const row of query(`SELECT status, COUNT(*) AS cnt FROM events WHERE ${where} GROUP BY status`)) {
    if (RANK[row.status] < RANK[status]) upgraded += row.cnt
    else downgraded += row.cnt
  }
  if (upgraded + downgraded > 0) {
    exec(`UPDATE events SET status = ${esc(status)}, updated_at = unixepoch() WHERE ${where};`)
  }
  return { status, upgraded, downgraded }
}

/** Align every series that has future generator/crawler events. */
export function alignAllSeriesEvents(db, today) {
  const series = db.query(bind(db.esc, SERIES_WITH_FUTURE_EVENTS_SQL, today))
  const total = { series_checked: series.length, events_upgraded: 0, events_downgraded: 0 }
  for (const { series_id } of series) {
    const r = alignSeriesEvents(db, series_id, today)
    total.events_upgraded += r.upgraded
    total.events_downgraded += r.downgraded
  }
  return total
}
