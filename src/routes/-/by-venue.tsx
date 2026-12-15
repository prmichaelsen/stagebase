/**
 * /-/by-venue — venues grouped by area, each with their recurring mics.
 *
 * Behind weblab flag 'stagebase-by-venue'. Control/null visitors are
 * redirected to '/' once the treatment resolves. T1 = full page rendered.
 *
 * Data: venues with active series, grouped by city (Phoenix, Tempe, …).
 * Mock: agent/design/mocks/stagebase-by-venue/option-b.html (commit 6cb7da9).
 */

import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useEffect } from 'react'
import { getByVenueDataFn } from '~/utils/serverFns'
import type { ByVenueArea } from '~/utils/serverFns'
import { useWeblab } from '~/useWeblab'
import { CAT_LABEL } from '~/lib/labels'
import { fmtTime } from '~/lib/dates'
import { IcoPin, IcoChevronRight } from '~/components/icons'

export const Route = createFileRoute('/-/by-venue')({
  loader: async () => {
    return getByVenueDataFn()
  },
  head: () => ({
    meta: [
      { title: 'By Venue · Stagebase' },
      { name: 'description', content: 'Open mics and jams in the Valley, organized by venue.' },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: ByVenuePage,
})

// ── ByVenueSeries row ────────────────────────────────────────────────────────

function SeriesRows({ series }: {
  series: { id: string; name: string; category: string; startTime: string | null; days: string[] }[]
}) {
  return (
    <div className="bv-event-list">
      {series.flatMap(s => {
        const timeStr = s.startTime ? fmtTime(s.startTime) : 'TBA'
        const catLabel = CAT_LABEL[s.category] ?? s.category
        if (s.days.length === 0) {
          return (
            <div key={s.id} className="bv-event-item">
              <span className="bv-ev-day">—</span>
              <span className="bv-ev-sep">·</span>
              <span className="bv-ev-time">{timeStr}</span>
              <span className="bv-ev-cat">{catLabel}</span>
            </div>
          )
        }
        return s.days.map(day => (
          <div key={`${s.id}-${day}`} className="bv-event-item">
            <span className="bv-ev-day">{day}</span>
            <span className="bv-ev-sep">·</span>
            <span className="bv-ev-time">{timeStr}</span>
            <span className="bv-ev-cat">{catLabel}</span>
          </div>
        ))
      })}
    </div>
  )
}

// ── Area group ────────────────────────────────────────────────────────────────

function AreaGroup({ area }: { area: ByVenueArea }) {
  return (
    <div className="bv-area">
      <div className="bv-area-label">{area.name}</div>
      {area.venues.map(venue => (
        <div key={venue.id} className="bv-venue">
          <div className="bv-venue-head">
            <span className="bv-venue-name">{venue.name}</span>
            {venue.address && (
              <span className="bv-venue-loc">
                <IcoPin />
                {venue.address}
              </span>
            )}
          </div>
          <SeriesRows series={venue.series} />
          <div className="bv-venue-actions">
            {venue.series[0] && (
              <Link
                to="/-/e/$seriesId"
                params={{ seriesId: venue.series[0].id }}
                className="bv-btn-details"
              >
                Details <IcoChevronRight />
              </Link>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}

// ── Page component ────────────────────────────────────────────────────────────

function ByVenuePage() {
  const { areas, totalVenues, totalSeries } = Route.useLoaderData()
  const { treatment, loading } = useWeblab('stagebase-by-venue')
  const navigate = useNavigate()

  // Redirect control/null visitors home once treatment resolves.
  // useEffect is deferred so the redirect fires only after the hook
  // completes — not during the initial loading flash.
  useEffect(() => {
    if (!loading && treatment !== 'T1') {
      void navigate({ to: '/' })
    }
  }, [loading, treatment, navigate])

  // Loading: treatment unknown, hold.
  if (loading) return null
  // Not T1: redirect in progress (navigate called above).
  if (treatment !== 'T1') return null

  const venueWord = totalVenues === 1 ? 'venue' : 'venues'
  const micWord   = totalSeries  === 1 ? 'mic'   : 'mics'

  return (
    <div className="wrap">
      <header className="top">
        <a className="brand mis" data-t="Stagebase" href="/">Stagebase</a>
        <span className="ey">Valley open mics</span>
      </header>

      <div className="bv-page-title">
        <h1>By Venue</h1>
        <p>{totalVenues} {venueWord} · {totalSeries} recurring {micWord}</p>
      </div>

      {areas.map(area => (
        <AreaGroup key={area.name} area={area} />
      ))}
    </div>
  )
}
