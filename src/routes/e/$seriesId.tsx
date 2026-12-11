import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { getSeriesDetailFn, getSmsEnabledFn } from '../../utils/serverFns'
import { StatusBadge } from '../../components/StatusBadge'
import { ChatOverlay, AskButton } from '../../components/ChatOverlay'
import { CorrectionSheet } from '../../components/CorrectionSheet'
import { RemindMeSheet } from '../../components/RemindMeSheet'
import {
  IcoBack, IcoShare, IcoPin, IcoCal, IcoBell, IcoExtLink,
} from '../../components/icons'
import { CAT_LABEL, STATUS_DESC } from '../../lib/labels'
import { fmtTime, fmtDate, fmtCheckedDate, rruleRecurrenceLabel } from '../../lib/dates'
import { sourceDomain } from '../../lib/sources'
import { describeSchedule, type ScheduleRule } from '../../lib/schedule'

export const Route = createFileRoute('/e/$seriesId')({
  loader: async ({ params }) => {
    const [detail, { smsEnabled }] = await Promise.all([
      getSeriesDetailFn({ data: { seriesId: params.seriesId } }),
      getSmsEnabledFn(),
    ])
    return { ...detail, smsEnabled }
  },
  head: ({ loaderData }) => {
    const series = loaderData?.series
    if (!series) return {}
    const title = `${series.name} · Stagebase`
    const desc = series.description ??
      `Open mic at ${series.venue_name ?? 'Valley venue'}. Find open mics at stagebase.app.`
    const v = String(series.updated_at)
    const ogImage = `https://stagebase.app/og/e/${series.id}?v=${v}`
    return {
      meta: [
        { title },
        { name: 'description', content: desc },
        { property: 'og:title', content: title },
        { property: 'og:description', content: desc },
        { property: 'og:image', content: ogImage },
        { property: 'og:image:width', content: '1200' },
        { property: 'og:image:height', content: '630' },
        { property: 'og:url', content: `https://stagebase.app/e/${series.id}` },
        { name: 'twitter:card', content: 'summary_large_image' },
      ],
    }
  },
  component: EventDetail,
})

// ── NotFound ──────────────────────────────────────────────────────────────────

function NotFound() {
  return (
    <div className="wrap det-404">
      <div className="det-crumb">
        <a href="/"><IcoBack /> All events</a>
      </div>
      <p className="det-404-msg">Event not found</p>
    </div>
  )
}

// ── EventDetail ───────────────────────────────────────────────────────────────

function EventDetail() {
  const { series, upcoming, smsEnabled, occurrenceExceptions } = Route.useLoaderData()
  const [chatOpen, setChatOpen]           = useState(false)
  const [correctionOpen, setCorrectionOpen] = useState(false)
  const [remindOpen, setRemindOpen]       = useState(false)

  if (!series) return <NotFound />

  const nextEvent  = upcoming[0]
  const status     = nextEvent?.status ?? 'unverified'
  const catLabel   = CAT_LABEL[series.category] ?? series.category
  // Prefer the structured schedule rule; fall back to old rrule label.
  const recLabel = series.schedule_rule_json
    ? (() => {
        try { return describeSchedule(JSON.parse(series.schedule_rule_json!) as ScheduleRule) }
        catch { return rruleRecurrenceLabel(series.rrule) }
      })()
    : rruleRecurrenceLabel(series.rrule)
  const futureDates = upcoming.slice(1, 4)
  const srcDomain  = sourceDomain(series.source_url)
  const checkedDate = fmtCheckedDate(series.last_confirmed_at)
  const calLink    = nextEvent ? `/api/events/${nextEvent.id}/gcal` : null

  // Address display: venue name on its own line, then address without stray separator.
  const hasName    = Boolean(series.venue_name)
  const hasAddress = Boolean(series.venue_address)
  const hasCity    = Boolean(series.venue_city)

  return (
    <div className="wrap">
      <header className="top">
        <a className="brand mis" data-t="Stagebase" href="/">Stagebase</a>
        <span className="ey">Valley open mics</span>
      </header>

      <nav className="det-crumb">
        <a href="/"><IcoBack />All events</a>
        <button
          type="button"
          className="det-share"
          aria-label="Share"
          onClick={() => {
            const url = window.location.href
            if (navigator.share) {
              navigator.share({ title: series.name, url }).catch(() => {})
            } else {
              navigator.clipboard?.writeText(url).catch(() => {})
            }
          }}
        >
          <IcoShare />
        </button>
      </nav>

      <section className="det-hero">
        <span className="det-hero-b1" aria-hidden />
        <span className="det-hero-b2" aria-hidden />
        <span className="cat">{catLabel}</span>
        <h1>{series.name}</h1>
        {nextEvent && (
          <div className="det-when">
            {fmtDate(nextEvent.date)}{nextEvent.start_time ? ` · ${fmtTime(nextEvent.start_time)}` : ''}
          </div>
        )}
        {recLabel && <div className="det-rec">{recLabel}</div>}
      </section>

      <div className="det-body">
        <div className="det-acts">
          {calLink ? (
            <a className="det-btn det-btn-pri" href={calLink} target="_blank" rel="noreferrer">
              <IcoCal />Add to calendar
            </a>
          ) : (
            <span className="det-btn det-btn-pri det-btn-disabled">
              <IcoCal />Add to calendar
            </span>
          )}
          <button type="button" className="det-btn" onClick={() => setRemindOpen(true)}>
            <IcoBell />Remind me
          </button>
        </div>

        {(hasName || hasAddress || hasCity) && (
          <div className="det-facts">
            <div className="det-fact">
              <IcoPin />
              <span>
                {hasName && <b>{series.venue_name}</b>}
                {hasAddress && (
                  <span className="det-fact-addr">
                    {series.venue_address}{hasCity ? `, ${series.venue_city}` : ''}
                  </span>
                )}
                {!hasAddress && hasCity && (
                  <span className="det-fact-addr">{series.venue_city}</span>
                )}
              </span>
            </div>
          </div>
        )}

        {series.description && <p className="det-desc">{series.description}</p>}

        {series.tags.length > 0 && (
          <div className="tags">
            {series.tags.map(tag => <span key={tag}>{tag}</span>)}
          </div>
        )}

        <section className="src-box">
          <h2>
            Where this comes from
            <StatusBadge status={status} />
          </h2>
          <p className="src-why">{STATUS_DESC[status] ?? ''}</p>
          <a className="src-lk" href={series.source_url} target="_blank" rel="noopener noreferrer">
            <IcoExtLink />
            {series.source_url.replace(/^https?:\/\//, '').replace(/\/$/, '')}
          </a>
          <div className="src-meta">
            {srcDomain ?? 'Source'}{series.last_confirmed_at ? ` · checked ${checkedDate}` : ' · not yet checked'}
          </div>
        </section>

        {futureDates.length > 0 && (
          <section className="det-more">
            <h2>Next dates</h2>
            <ul>
              {futureDates.map(e => {
                const ex = occurrenceExceptions?.find(x => x.date === e.date)
                const isSkipped = ex?.status === 'skipped'
                return (
                  <li key={e.id} className={isSkipped ? 'det-more__skipped' : ''}>
                    {fmtDate(e.date)}
                    {isSkipped
                      ? <span className="det-more__skip-label">
                          skipped{ex?.note ? ` · ${ex.note}` : ''}
                        </span>
                      : <span>{e.start_time ? fmtTime(e.start_time) : 'TBA'}</span>
                    }
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        <button
          type="button"
          className="det-report"
          onClick={() => setCorrectionOpen(true)}
        >
          Something wrong? Tell us
        </button>
      </div>

      <AskButton onClick={() => setChatOpen(true)} />
      {chatOpen && <ChatOverlay onClose={() => setChatOpen(false)} />}
      {correctionOpen && (
        <CorrectionSheet
          seriesId={series.id}
          seriesName={series.name}
          onClose={() => setCorrectionOpen(false)}
        />
      )}
      {remindOpen && (
        <RemindMeSheet
          seriesId={series.id}
          seriesName={series.name}
          nextDate={nextEvent?.date ?? null}
          smsEnabled={smsEnabled}
          onClose={() => setRemindOpen(false)}
        />
      )}
    </div>
  )
}
