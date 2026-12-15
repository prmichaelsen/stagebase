/**
 * /-/report/$token — "Did it happen?" response page.
 *
 * Email link → /api/occurrence-report?tok=X&a=Y (records answer, redirects here).
 * This page shows the follow-up: thanks + optional detail form.
 *
 * Views:
 *   a=happened  → HappenedView (thanks, variation chips, notes, next-event promo)
 *   a=didnt     → DidntView (reason picker, notes)
 *   a=didntgo   → DidntGoView (simple thanks, no form)
 */

import { createFileRoute } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { HappenedView, DidntView, DidntGoView } from '~/components/OccurrenceReportViews'
import type { OccurrenceReportData } from '~/utils/serverFns'

// ── Server fn ─────────────────────────────────────────────────────────────────

const getOccurrenceReportFn = createServerFn({ method: 'GET' })
  .validator((data: { token: string }) => data)
  .handler(async ({ data }): Promise<{ report: OccurrenceReportData | null }> => {
    const env = globalThis.__env__
    if (!env) throw new Error('No env')

    type Row = {
      series_id: string
      series_name: string
      occurrence_date: string
      answer: 'happened' | 'didnt' | 'didntgo' | null
      start_time: string | null
    }

    let row: Row | null = null
    try {
      row = await env.DB.prepare(`
        SELECT r.series_id, s.name AS series_name,
               r.occurrence_date, r.answer, s.start_time
        FROM occurrence_reports r
        JOIN series s ON s.id = r.series_id
        WHERE r.report_token = ?
      `).bind(data.token).first<Row>()
    } catch {
      return { report: null }
    }

    if (!row) return { report: null }

    // Count "happened" reports for this occurrence
    let happened_count = 1
    try {
      const cnt = await env.DB.prepare(`
        SELECT COUNT(*) AS n FROM occurrence_reports
        WHERE series_id = ? AND occurrence_date = ? AND answer = 'happened'
      `).bind(row.series_id, row.occurrence_date).first<{ n: number }>()
      happened_count = cnt?.n ?? 1
    } catch { /* ignore */ }

    // Format occurrence date label (YYYY-MM-DD → "Mon Dec 14")
    const dt = new Date(row.occurrence_date + 'T12:00:00Z')  // noon UTC = same calendar day in Phoenix
    const occurrence_date_label = dt.toLocaleDateString('en-US', {
      timeZone: 'America/Phoenix', weekday: 'short', month: 'short', day: 'numeric',
    })

    // Next upcoming event for this series
    let next_event: string | null = null
    try {
      const today = row.occurrence_date  // show events after the occurrence date
      const next = await env.DB.prepare(`
        SELECT date, start_time FROM events
        WHERE series_id = ? AND date > ? AND status = 'confirmed'
        ORDER BY date ASC LIMIT 1
      `).bind(row.series_id, today).first<{ date: string; start_time: string | null }>()
      if (next) {
        const [ny, nm, nd] = next.date.split('-').map(Number)
        const ndt = new Date(ny, nm - 1, nd)
        const dateStr = ndt.toLocaleDateString('en-US', {
          weekday: 'short', month: 'short', day: 'numeric',
        })
        const timeStr = next.start_time ?? row.start_time
        next_event = timeStr ? `${dateStr} · ${timeStr}` : dateStr
      }
    } catch { /* ignore */ }

    return {
      report: {
        series_id: row.series_id,
        series_name: row.series_name,
        occurrence_date: row.occurrence_date,
        occurrence_date_label,
        answer: row.answer,
        happened_count,
        next_event,
      },
    }
  })

// ── Route ─────────────────────────────────────────────────────────────────────

type Answer = 'happened' | 'didnt' | 'didntgo'
const VALID: Answer[] = ['happened', 'didnt', 'didntgo']

export const Route = createFileRoute('/-/report/$token')({
  validateSearch: (search: Record<string, unknown>) => ({
    a: (VALID.includes(search.a as Answer) ? search.a : 'happened') as Answer,
  }),
  loader: async ({ params }) =>
    getOccurrenceReportFn({ data: { token: params.token } }),
  head: () => ({
    meta: [
      { title: 'Did it happen? · Stagebase' },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: ReportPage,
})

// ── Component ─────────────────────────────────────────────────────────────────

function ReportPage() {
  const { report } = Route.useLoaderData()
  const { a } = Route.useSearch()

  if (!report) {
    return (
      <div className="rpt-page">
        <div className="rpt-topbar">
          <span className="rpt-logo">STAGEBASE</span>
          <span className="rpt-logo-sub">Valley open mics</span>
        </div>
        <div style={{ padding: '32px 16px', color: '#a9a9c4' }}>
          Link not found or already expired.{' '}
          <a href="/">See upcoming mics</a>
        </div>
      </div>
    )
  }

  return (
    <div className="rpt-page">
      <div className="rpt-topbar">
        <span className="rpt-logo">STAGEBASE</span>
        <span className="rpt-logo-sub">Valley open mics</span>
      </div>
      {a === 'happened' && <HappenedView data={report} tok={Route.useParams().token} />}
      {a === 'didnt'    && <DidntView    data={report} tok={Route.useParams().token} />}
      {a === 'didntgo'  && <DidntGoView />}
    </div>
  )
}
