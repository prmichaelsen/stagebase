/**
 * Card for a date a series has skipped (e.g. a venue's holiday break). It has
 * no Add to calendar or Remind me buttons. Three looks, chosen by the
 * 'stagebase-skipped-events' weblab treatment: see lib/skipped-chrome.ts.
 */
import { useNavigate } from '@tanstack/react-router'
import { fmtTimeParts } from '../lib/dates'
import { CAT_LABEL } from '../lib/labels'
import { backLabel, type SkippedVariant } from '../lib/skipped-chrome'
import type { Event } from '../utils/types'
import { IcoPin, IcoChevronRight, IcoChevronDown, IcoSkipped } from './icons'

function Where({ event }: { event: Event }) {
  return (
    <div className="where">
      <IcoPin />
      <span>
        {event.venue_name ?? ''}
        {event.venue_city && <b>{event.venue_city}</b>}
      </span>
    </div>
  )
}

function DetailsChip({ path }: { path: string | null }) {
  if (!path) return null
  return (
    <div className="src-line">
      <span />
      <a className="det-chip" href={path} onClick={e => e.stopPropagation()}>
        Details <IcoChevronRight />
      </a>
    </div>
  )
}

export function SkippedEventCard({ event, variant }: { event: Event; variant: SkippedVariant }) {
  const navigate = useNavigate()
  const [hm, ap] = event.start_time ? fmtTimeParts(event.start_time) : ['TBA', '']
  const detailPath = event.series_id ? `/-/e/${event.series_id}` : null
  const back = backLabel(event.next_date)
  const note = event.skipped_note

  if (variant === 'row') {
    return (
      <details className="sk2" data-skipped>
        <summary>
          <span className="sk2-t">{hm}{ap && <small>{ap}</small>}</span>
          <span className="sk2-n">{event.name}</span>
          <span className="sk2-chip"><IcoSkipped />Skipped</span>
          <span className="sk2-ch"><IcoChevronDown /></span>
        </summary>
        <div className="sk2-body">
          {(note || back) && (
            <p className="why">{[note, back].filter(Boolean).join('. ')}</p>
          )}
          <p>{event.venue_name}{event.venue_city ? `, ${event.venue_city}` : ''}</p>
          {detailPath && <a className="det-chip" href={detailPath}>Details <IcoChevronRight /></a>}
        </div>
      </details>
    )
  }

  const inFlow = variant === 'strip-back'
  const stripEl = (
    <div className={inFlow ? 'sk-strip sk-strip--flow' : 'sk-strip'}>
      <b>Skipped</b>
      {note && <span>{note}</span>}
    </div>
  )
  const top = (
    <>
      <div className="r1">
        <span className="tm">
          <span className="time">{hm}</span>
          {ap && <small className="ap">{ap}</small>}
        </span>
        <span className="cat">{CAT_LABEL[event.category] ?? event.category}</span>
      </div>
      <h3>{event.name}</h3>
    </>
  )
  const bottom = (
    <>
      <Where event={event} />
      <div className="r3">
        <div className="tags">{event.tags.map(t => <span key={t}>{t}</span>)}</div>
        <span className="status"><IcoSkipped />Skipped</span>
      </div>
    </>
  )
  return (
    <article
      className={`card sk sk-card sk-card--${variant}`}
      data-status="skipped"
      data-skipped
      aria-label={`Skipped: ${event.name}${note ? `, ${note}` : ''}`}
      onClick={e => {
        if ((e.target as HTMLElement).closest('a,button')) return
        if (detailPath) void navigate({ to: detailPath as never })
      }}
      style={detailPath ? { cursor: 'pointer' } : undefined}
    >
      {inFlow ? (
        // T2: the strip sits in the flow between the name and the venue, so it
        // covers nothing, and the return date goes right under it.
        <>
          <div className="faded">{top}</div>
          {stripEl}
          {back && <p className="sk-back">{back}</p>}
          <div className="faded">{bottom}</div>
        </>
      ) : (
        <>
          <div className="faded">{top}{bottom}</div>
          {stripEl}
        </>
      )}
      <DetailsChip path={detailPath} />
    </article>
  )
}
