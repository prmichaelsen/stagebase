import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { getSeriesDetailFn, getSmsEnabledFn, getOccurrenceAggFn } from '~/utils/serverFns'
import type { OccurrenceAgg } from '~/utils/serverFns'
import { StatusBadge } from '~/components/StatusBadge'
// ChatPanel is now in __root.tsx — chat state lifted to root layout
import { CorrectionSheet } from '~/components/CorrectionSheet'
import { RemindMeSheet } from '~/components/RemindMeSheet'
import { AddToCalendarSheet } from '~/components/AddToCalendarSheet'
import { ClaimRow } from '~/components/ClaimRow'
import { ClaimSheet } from '~/components/ClaimSheet'
import {
  IcoBack, IcoShare, IcoPin, IcoCal, IcoBell, IcoExtLink, IcoClock, IcoMic,
} from '~/components/icons'
import { CAT_LABEL } from '~/lib/labels'
import { fmtTime, fmtDate, fmtCheckedDate } from '~/lib/dates'
import { rruleRecurrenceLabel } from '~/lib/rrule'
import { describeSchedule, signupTimeToShow, splitHostNames, joinHostNames, type ScheduleRule } from '~/lib/schedule'
import { fmtAddressCity } from '~/lib/venues'
import { skipFor, splitNextDates } from '~/lib/next-dates'

function IcoCheckCircle() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  )
}

export const Route = createFileRoute('/-/e/$seriesId')({
  loader: async ({ params }) => {
    const [detail, { smsEnabled }, occAgg] = await Promise.all([
      getSeriesDetailFn({ data: { seriesId: params.seriesId } }),
      getSmsEnabledFn(),
      getOccurrenceAggFn({ data: { seriesId: params.seriesId } }),
    ])
    return { ...detail, smsEnabled, occAgg }
  },
  // loaderData includes: series, upcoming, hostInfo, smsEnabled
  head: ({ loaderData }) => {
    const series = loaderData?.series
    if (!series) {
      return {
        meta: [
          { title: 'Event not found · Stagebase' },
          { name: 'description', content: 'This event could not be found.' },
        ],
      }
    }
    const title = `${series.name} · Stagebase`
    const desc = series.description ??
      `Open mic at ${series.venue_name ?? 'Valley venue'}. Find open mics at stagebase.app.`
    const v = String(series.updated_at)
    const ogImage = `https://stagebase.app/og/e/${series.id}?v=${v}`

    // Build JSON-LD Event structured data for search engines.
    // Uses the next upcoming occurrence that is not skipped, when available.
    const { next: nextEvent } = splitNextDates(loaderData.upcoming, loaderData.occurrenceExceptions)
    const startTime = nextEvent?.start_time ?? series.start_time
    const startDate = nextEvent
      ? (startTime
          ? `${nextEvent.date}T${startTime}:00`
          : nextEvent.date)
      : undefined
    const endDate = nextEvent && (nextEvent.end_time ?? (startTime && series.duration_min))
      ? (() => {
          if (nextEvent.end_time) return `${nextEvent.date}T${nextEvent.end_time}:00`
          if (startTime && series.duration_min) {
            const [h, m] = startTime.split(':').map(Number)
            const totalMin = h * 60 + m + series.duration_min
            const eh = Math.floor(totalMin / 60) % 24
            const em = totalMin % 60
            return `${nextEvent.date}T${String(eh).padStart(2, '0')}:${String(em).padStart(2, '0')}:00`
          }
          return undefined
        })()
      : undefined

    const seriesStatus = loaderData?.series?.status
    const eventStatus =
      seriesStatus === 'ended' || seriesStatus === 'cancelled' ||
      nextEvent?.status === 'cancelled'
        ? 'https://schema.org/EventCancelled'
        : 'https://schema.org/EventScheduled'

    type JsonLdPlace = {
      '@type': 'Place'
      name: string
      address?: {
        '@type': 'PostalAddress'
        streetAddress: string
        addressLocality: string
        addressRegion: string
        addressCountry: string
      }
    }

    const location: JsonLdPlace = {
      '@type': 'Place',
      name: series.venue_name ?? 'Valley venue',
    }
    if (series.venue_address) {
      location.address = {
        '@type': 'PostalAddress',
        streetAddress: series.venue_address,
        addressLocality: series.venue_city ?? 'Phoenix',
        addressRegion: 'AZ',
        addressCountry: 'US',
      }
    }

    type JsonLdEvent = {
      '@context': string
      '@type': string
      name: string
      description: string
      url: string
      location: JsonLdPlace
      organizer: { '@type': string; name: string; url: string }
      eventStatus: string
      startDate?: string
      endDate?: string
    }

    const jsonLd: JsonLdEvent = {
      '@context': 'https://schema.org',
      '@type': 'Event',
      name: series.name,
      description: desc,
      url: `https://stagebase.app/-/e/${series.id}`,
      location,
      organizer: {
        '@type': 'Organization',
        name: 'Stagebase',
        url: 'https://stagebase.app',
      },
      eventStatus,
    }
    if (startDate) jsonLd.startDate = startDate
    if (endDate) jsonLd.endDate = endDate

    return {
      meta: [
        { title },
        { name: 'description', content: desc },
        { property: 'og:title', content: title },
        { property: 'og:description', content: desc },
        { property: 'og:image', content: ogImage },
        { property: 'og:image:width', content: '1200' },
        { property: 'og:image:height', content: '630' },
        { property: 'og:url', content: `https://stagebase.app/-/e/${series.id}` },
        { name: 'twitter:card', content: 'summary_large_image' },
      ],
      scripts: [
        {
          type: 'application/ld+json',
          children: JSON.stringify(jsonLd),
        },
      ],
    }
  },
  component: EventDetail,
})

// ── OccurrenceBadge ───────────────────────────────────────────────────────────

function fmtOccDate(isoDate: string) {
  return fmtDate(isoDate)
}

function OccurrenceBadge({ agg }: { agg: OccurrenceAgg }) {
  if (!agg || agg.state === 'none') return null
  if (agg.state === 'seen_happening') {
    return (
      <div className="occ-badge occ-badge--ok">
        <span className="occ-dot occ-dot--ok" aria-hidden />
        <div>
          <strong>Seen happening</strong>
          <p>{agg.count} {agg.count === 1 ? 'person' : 'people'} who went said it happened on {fmtOccDate(agg.occurrence_date)}.</p>
        </div>
      </div>
    )
  }
  if (agg.state === 'disagree') {
    return (
      <div className="occ-badge occ-badge--warn">
        <span className="occ-dot occ-dot--warn" aria-hidden />
        <div>
          <strong>Reports disagree</strong>
          <p>{agg.happened} {agg.happened === 1 ? 'person' : 'people'} said it happened {fmtOccDate(agg.occurrence_date)}. {agg.didnt} said nobody was running it. We&apos;re rechecking.</p>
        </div>
      </div>
    )
  }
  if (agg.state === 'not_happening') {
    return (
      <div className="occ-badge occ-badge--err">
        <span className="occ-dot occ-dot--err" aria-hidden />
        <div>
          <strong>Reported not happening</strong>
          <p>{agg.count} {agg.count === 1 ? 'person' : 'people'} found no open mic on {fmtOccDate(agg.occurrence_date)}. Check with the venue before you go.</p>
        </div>
      </div>
    )
  }
  return null
}

// ── NotFound ──────────────────────────────────────────────────────────────────

function NotFound() {
  return (
    <div className="wrap det-top-pad">
      <a href="/" className="det-404-crumb"><IcoBack /> All events</a>
      <p className="det-404-msg">Event not found</p>
    </div>
  )
}

// ── EventDetail ───────────────────────────────────────────────────────────────

function EventDetail() {
  const { series, upcoming, hostInfo, smsEnabled, occurrenceExceptions, occAgg } = Route.useLoaderData()
  const [correctionOpen, setCorrectionOpen] = useState(false)
  const [remindOpen, setRemindOpen]         = useState(false)
  const [claimOpen, setClaimOpen]           = useState(false)
  const [calendarOpen, setCalendarOpen]     = useState(false)

  if (!series) return <NotFound />

  const { next: nextEvent, others: otherDates } = splitNextDates(upcoming, occurrenceExceptions)
  // Both 'ended' and 'cancelled' mean the series is discontinued.
  const isEnded      = series.status === 'ended' || series.status === 'cancelled'
  // For discontinued series, always show 'cancelled' in the status badge.
  const displayStatus = isEnded ? 'cancelled' : ((nextEvent ?? upcoming[0])?.status ?? 'unverified')
  const catLabel   = CAT_LABEL[series.category] ?? series.category
  // Prefer the structured schedule rule; fall back to old rrule label.
  const recLabel = series.schedule_rule_json
    ? (() => {
        try { return describeSchedule(JSON.parse(series.schedule_rule_json!) as ScheduleRule) }
        catch { return rruleRecurrenceLabel(series.rrule) }
      })()
    : rruleRecurrenceLabel(series.rrule)
  const checkedDate = fmtCheckedDate(series.last_confirmed_at)

  // Address display: venue name on its own line, then address without stray separator.
  const hasName    = Boolean(series.venue_name)
  const hasAddress = Boolean(series.venue_address)
  const hasCity    = Boolean(series.venue_city)
  const signupTime = signupTimeToShow(series.schedule_rule_json)
  const hostNames  = splitHostNames(series.host_names)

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
        {isEnded ? (
          <div className="det-ended-notice">This series is no longer running</div>
        ) : nextEvent ? (
          <div className="det-when">
            {fmtDate(nextEvent.date)}{nextEvent.start_time ? ` · ${fmtTime(nextEvent.start_time)}` : ''}
          </div>
        ) : null}
        {recLabel && <div className="det-rec">{recLabel}</div>}
      </section>

      <div className="det-body">
        <div className="det-acts">
          {nextEvent ? (
            <button
              type="button"
              className="det-btn det-btn-pri"
              onClick={() => setCalendarOpen(true)}
            >
              <IcoCal />Add to calendar
            </button>
          ) : (
            <span className="det-btn det-btn-pri det-btn-disabled">
              <IcoCal />Add to calendar
            </span>
          )}
          <button type="button" className="det-btn" onClick={() => setRemindOpen(true)}>
            <IcoBell />Remind me
          </button>
        </div>

        {(hasName || hasAddress || hasCity || signupTime || hostNames.length > 0) && (
          <div className="det-facts">
            <div className="det-fact">
              <IcoPin />
              <span>
                {hasName && <b>{series.venue_name}</b>}
                {(hasAddress || hasCity) && (
                  <span className="det-fact-addr">
                    {fmtAddressCity(series.venue_address, series.venue_city)}
                  </span>
                )}
              </span>
            </div>
            {signupTime && (
              <div className="det-fact">
                <IcoClock />
                <span>Sign-up {fmtTime(signupTime)}</span>
              </div>
            )}
            {hostNames.length > 0 && (
              <div className="det-fact">
                <IcoMic />
                <span>Hosted by {joinHostNames(hostNames)}</span>
              </div>
            )}
          </div>
        )}

        {series.description && <p className="det-desc">{series.description}</p>}

        <OccurrenceBadge agg={occAgg} />

        {series.tags.length > 0 && (
          <div className="tags">
            {series.tags.map(tag => <span key={tag}>{tag}</span>)}
          </div>
        )}

        <section className="src-box">
          <h2>
            Where this comes from
            <StatusBadge status={displayStatus} />
          </h2>

          {hostInfo ? (
            <div className="src-hosted">
              <span className="src-hosted-ico"><IcoCheckCircle /></span>
              <div className="src-hosted-body">
                <p className="src-hosted-label">Kept current by the host</p>
                <p className="src-hosted-note">
                  {series.description
                    ? `Updated by ${hostInfo.name}, host.`
                    : `Maintained by ${hostInfo.name}, host.`}
                </p>
              </div>
            </div>
          ) : (
            <>
              {series.source_note && (
              <p className="src-why">{series.source_note}</p>
            )}
              {series.source_url && (
                <a className="src-lk" href={series.source_url} target="_blank" rel="noopener noreferrer">
                  <IcoExtLink />
                  {series.source_url.replace(/^https?:\/\//, '').replace(/\/$/, '')}
                </a>
              )}
              <div className="src-meta">
                {series.last_confirmed_at ? `Checked ${checkedDate}` : 'Not yet checked from a primary source'}
              </div>
              <ClaimRow seriesName={series.name} onClick={() => setClaimOpen(true)} />
            </>
          )}
        </section>

        {otherDates.length > 0 && (
          <section className="det-more">
            <h2>Next dates</h2>
            <ul>
              {otherDates.map(e => {
                const skip = skipFor(occurrenceExceptions, e.date)
                return (
                  <li key={e.id} className={skip ? 'det-more__skipped' : ''}>
                    <time dateTime={e.date}>{fmtDate(e.date)}</time>
                    {skip
                      ? <span className="det-more__skip-label">
                          skipped{skip.note ? ` · ${skip.note}` : ''}
                        </span>
                      : <span>{e.start_time ? fmtTime(e.start_time) : 'TBA'}</span>
                    }
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        <div className="empty-day-links">
          <button
            type="button"
            className="empty-day-suggest"
            onClick={() => setCorrectionOpen(true)}
          >
            Something wrong? Tell us
          </button>
          <a href="/-/list" className="lmf-entry-link">Run a mic? List it</a>
        </div>
      </div>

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
      {calendarOpen && nextEvent && (
        <AddToCalendarSheet
          eventId={nextEvent.id}
          eventName={series.name}
          eventDate={nextEvent.date}
          eventStartTime={nextEvent.start_time ?? null}
          onClose={() => setCalendarOpen(false)}
        />
      )}
      {claimOpen && (
        <ClaimSheet
          seriesId={series.id}
          seriesName={series.name}
          smsEnabled={smsEnabled}
          onClose={() => setClaimOpen(false)}
        />
      )}
    </div>
  )
}
