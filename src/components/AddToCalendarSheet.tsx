/**
 * AddToCalendarSheet — "Add to calendar" chooser overlay.
 *
 * Uses FeedbackSheet as the shell (bottom sheet on mobile, centered
 * 560 px dialog on desktop — handled entirely by CSS). Offers two
 * choices:
 *   - Apple Calendar / Outlook: downloads the .ics file
 *   - Google Calendar: opens the gcal redirect in a new tab
 *
 * Closes after either choice is tapped, or on Escape / scrim / ×.
 *
 * Rules:
 *   - Icons are IcoDownload and IcoExtLink — never emoji
 *   - No horizontal overflow at 390 px
 *   - Shared time formatter (fmtDate + fmtTime) — same as detail page
 */

import { FeedbackSheet } from './FeedbackSheet'
import { IcoDownload, IcoExtLink } from './icons'
import { fmtDate, fmtTime } from '../lib/dates'

interface Props {
  eventId: string
  eventName: string
  eventDate: string        // YYYY-MM-DD
  eventStartTime: string | null
  onClose: () => void
}

export function AddToCalendarSheet({ eventId, eventName, eventDate, eventStartTime, onClose }: Props) {
  const icsHref  = `/api/events/${eventId}/ics`
  const gcalHref = `/api/events/${eventId}/gcal`

  const dateLabel = fmtDate(eventDate)
  const timeLabel = eventStartTime ? ` · ${fmtTime(eventStartTime)}` : ''

  return (
    <FeedbackSheet title="Add to calendar" onClose={onClose}>
      <p className="cal-sub">
        <b>{eventName}</b><br />
        {dateLabel}{timeLabel}
      </p>
      <div className="cal-opts">
        <a
          className="cal-opt"
          href={icsHref}
          download
          onClick={onClose}
        >
          <span className="cal-opt-ico"><IcoDownload /></span>
          <span className="cal-opt-txt">
            <b>Apple Calendar / Outlook</b>
            <small>Downloads a calendar file</small>
          </span>
        </a>
        <a
          className="cal-opt"
          href={gcalHref}
          target="_blank"
          rel="noreferrer"
          onClick={onClose}
        >
          <span className="cal-opt-ico"><IcoExtLink /></span>
          <span className="cal-opt-txt">
            <b>Google Calendar</b>
            <small>Opens in your browser</small>
          </span>
        </a>
      </div>
    </FeedbackSheet>
  )
}
