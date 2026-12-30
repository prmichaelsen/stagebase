/**
 * @scry.entry
 * id: code.stagebase-seasonal-start~235f9815
 * kind: code
 * status: active
 * weight: 0.5
 * tags: ["topic:stagebase", "stagebase", "topic:schedule", "schedule",
 *        "seasonal", "start-time", "series", "cron", "drift-check"]
 * summary: >
 *   Seasonal start times for a Stagebase series. series.seasonal_start
 *   (JSON [{"months":[6,7,8,9],"start_time":"19:00"}]) overrides
 *   series.start_time in the listed months. Every place that gives a date a
 *   time reads it: the nightly cron, `listings.mjs series update`,
 *   drift-check, the venue list, the series share card and the chat context.
 *   Also: summer hours, summer start time, --seasonal-start, per-month start.
 * rationale: >
 *   Black Mountain's Friday jam starts at 7pm June to September and 6pm
 *   otherwise; a series held one start time.
 * applies: >
 *   a venue with summer or winter hours, reading series.start_time for a
 *   date, generating or rewriting event times
 * seeded_questions:
 *   - "How do I give a Stagebase series a summer start time?"
 *   - "listings.mjs --seasonal-start"
 * @scry.entry.end
 */

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

/** The stored rules, or [] for none or unreadable JSON. */
export function seasonalRules(json) {
  if (!json) return []
  try {
    const rules = JSON.parse(json)
    if (!Array.isArray(rules)) return []
    return rules.filter(r => Array.isArray(r?.months) && TIME.test(r?.start_time ?? ''))
  } catch {
    return []
  }
}

/** Start time of the series on a YYYY-MM-DD date. */
export function startTimeOn(date, startTime, seasonalJson) {
  const month = Number(date.slice(5, 7))
  const rule = seasonalRules(seasonalJson).find(r => r.months.includes(month))
  return rule ? rule.start_time : startTime ?? null
}

/**
 * The --seasonal-start flag, "6,7,8,9=19:00" (";" between several rules),
 * as the stored JSON. "" clears it (json null). Returns { error } for
 * anything else, including a month named twice.
 */
export function parseSeasonalStart(spec) {
  if (String(spec).trim() === '') return { json: null }
  const rules = []
  const seen = new Set()
  for (const part of String(spec).split(';')) {
    const [list, time, extra] = part.split('=').map(x => x.trim())
    if (extra !== undefined || !TIME.test(time ?? '')) return { error: `"${part}" is not MONTHS=HH:MM` }
    const months = []
    for (const tok of list.split(',').map(x => x.trim())) {
      const m = /^\d{1,2}$/.test(tok) ? Number(tok) : 0
      if (m < 1 || m > 12) return { error: `"${tok}" is not a month number 1..12` }
      if (seen.has(m)) return { error: `month ${m} is given twice` }
      seen.add(m)
      months.push(m)
    }
    rules.push({ months, start_time: time })
  }
  return { json: JSON.stringify(rules) }
}

/**
 * SQL expression for startTimeOn, for statements that compare or rewrite
 * event rows. dateCol is the event's date column, s the series table alias.
 */
export function seasonalStartSql(dateCol, s) {
  return `COALESCE((SELECT json_extract(r.value, '$.start_time') FROM json_each(${s}.seasonal_start) r ` +
    `WHERE EXISTS (SELECT 1 FROM json_each(r.value, '$.months') m ` +
    `WHERE m.value = CAST(substr(${dateCol}, 6, 2) AS INTEGER))), ${s}.start_time)`
}
