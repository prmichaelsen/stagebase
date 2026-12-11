/**
 * MonthPicker — bottom-sheet calendar picker for Stagebase.
 *
 * Flow: open → 12-month grid → tap a month → that month's calendar
 *       → tap a day → close + jump.
 * "< Months" back button returns to the grid. X and scrim close the sheet.
 */
import { useEffect, useState, useMemo } from 'react'
import type { Series } from '../utils/types'
import {
  todayStr, parseByday, dowOfYmd, daysInMonth,
  ymdToStr,
  MONTH_SHORT, MONTH_LONG, DAY_LONG,
} from '../utils/calendarUtils'

// ── Icons ─────────────────────────────────────────────────────────────────────

const IcoChevL = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"
    strokeLinecap="round" strokeLinejoin="round">
    <path d="m15 18-6-6 6-6"/>
  </svg>
)
const IcoChevR = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"
    strokeLinecap="round" strokeLinejoin="round">
    <path d="m9 18 6-6-6-6"/>
  </svg>
)
const IcoX = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"
    strokeLinecap="round">
    <path d="M18 6 6 18"/><path d="m6 6 12 12"/>
  </svg>
)

// ── Helpers ───────────────────────────────────────────────────────────────────

function seriesCountForDow(series: Series[], dow: number, activeCat: string): number {
  return series.filter(s =>
    s.status === 'active' &&
    (activeCat === 'all' || s.category === activeCat) &&
    parseByday(s.rrule ?? '').includes(dow)
  ).length
}

// ── Props ─────────────────────────────────────────────────────────────────────

interface Props {
  series: Series[]
  activeCat: string
  selectedDate: string
  onSelect: (date: string) => void
  onClose: () => void
}

// ── Month grid ────────────────────────────────────────────────────────────────

function MonthGrid({ series, activeCat, currentDate, onSelectMonth }: {
  series: Series[]
  activeCat: string
  currentDate: string
  onSelectMonth: (year: number, month: number) => void
}) {
  const today = useMemo(() => todayStr(), [])
  const [ty, tm] = today.split('-').map(Number)
  const [cy, cm] = currentDate.split('-').map(Number)

  const months = Array.from({ length: 12 }, (_, i) => {
    const month = (tm - 1 + i) % 12
    const year  = tm + i > 12 ? ty + 1 : ty
    return { year, month }
  })

  function countForMonth(year: number, month: number): number {
    const days = daysInMonth(year, month)
    let total = 0
    for (let d = 1; d <= days; d++) {
      const dateStr = ymdToStr(year, month, d)
      if (dateStr < today) continue
      total += seriesCountForDow(series, dowOfYmd(year, month, d), activeCat)
    }
    return total
  }

  return (
    <div className="mgrid">
      {months.map(({ year, month }, i) => {
        const isCurrent = year === cy && month === cm - 1
        const count = countForMonth(year, month)
        const showYear = month === 0 || i === 0
        return (
          <button key={`${year}-${month}`} type="button"
            aria-current={isCurrent ? 'true' : undefined}
            onClick={() => onSelectMonth(year, month)}>
            {MONTH_SHORT[month]}
            {showYear && <small>{year}</small>}
            <small>{count} event{count !== 1 ? 's' : ''}</small>
          </button>
        )
      })}
    </div>
  )
}

// ── Month calendar ────────────────────────────────────────────────────────────

function MonthCalendar({ series, activeCat, year, month, selectedDate, onSelectDay, onJumpToday }: {
  series: Series[]
  activeCat: string
  year: number
  month: number
  selectedDate: string
  onSelectDay: (date: string) => void
  onJumpToday: () => void
}) {
  const today = useMemo(() => todayStr(), [])
  const firstDow = dowOfYmd(year, month, 1)
  const totalDays = daysInMonth(year, month)

  return (
    <div>
      <div className="pick-cal">
        <div className="wd">
          {['S','M','T','W','T','F','S'].map((w, i) => <span key={i}>{w}</span>)}
        </div>
        <div className="cells">
          {/* leading blank cells */}
          {Array.from({ length: firstDow }, (_, i) => <i key={`b${i}`} />)}
          {/* day cells */}
          {Array.from({ length: totalDays }, (_, i) => {
            const day     = i + 1
            const dateStr = ymdToStr(year, month, day)
            const dow     = dowOfYmd(year, month, day)
            const isPast  = dateStr < today
            const isToday = dateStr === today
            const isSel   = dateStr === selectedDate
            const count   = isPast ? 0 : seriesCountForDow(series, dow, activeCat)
            return (
              <button key={day} type="button"
                className={[isPast ? 'past' : '', isToday ? 'tdy' : ''].filter(Boolean).join(' ')}
                aria-pressed={isSel}
                aria-label={`${DAY_LONG[dow]} ${MONTH_LONG[month]} ${day}${isPast ? ' (past)' : ''}`}
                disabled={isPast}
                onClick={() => !isPast && onSelectDay(dateStr)}>
                {day}
                <span className="dots">
                  {Array.from({ length: Math.min(count, 3) }, (_, j) => <b key={j} />)}
                </span>
              </button>
            )
          })}
        </div>
      </div>
      <button className="pick-done" type="button" onClick={onJumpToday}>
        Jump to today
      </button>
    </div>
  )
}

// ── Main component ────────────────────────────────────────────────────────────

export function MonthPicker({ series, activeCat, selectedDate, onSelect, onClose }: Props) {
  const today = useMemo(() => todayStr(), [])
  const [ty, tm] = today.split('-').map(Number)

  const [view, setView]       = useState<'months' | 'calendar'>('months')
  const [calYear, setCalYear]  = useState(ty)
  const [calMonth, setCalMonth] = useState(tm - 1) // 0-based
  const [visible, setVisible]   = useState(false)

  // Trigger CSS open transition after mount
  useEffect(() => {
    const id = requestAnimationFrame(() => setVisible(true))
    return () => cancelAnimationFrame(id)
  }, [])

  // Escape key
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  function handleSelectMonth(year: number, month: number) {
    setCalYear(year)
    setCalMonth(month)
    setView('calendar')
  }

  function handleSelectDay(date: string) {
    onSelect(date)
  }

  function prevMonth() {
    const d = new Date(Date.UTC(calYear, calMonth - 1, 1))
    if (d.getUTCFullYear() * 12 + d.getUTCMonth() < ty * 12 + (tm - 1)) return
    setCalYear(d.getUTCFullYear())
    setCalMonth(d.getUTCMonth())
  }

  function nextMonth() {
    const d = new Date(Date.UTC(calYear, calMonth + 1, 1))
    setCalYear(d.getUTCFullYear())
    setCalMonth(d.getUTCMonth())
  }

  const cls = visible ? ' open' : ''

  return (
    <>
      <div
        className={`pick-scrim${cls}`}
        onClick={onClose}
        aria-hidden="true"
      />
      <section
        className={`pick-sheet${cls}`}
        role="dialog" aria-modal aria-label="Pick a date"
      >
        <div className="pick-head">
          <div className="pick-head-left">
            {view === 'calendar' ? (
              <button className="pick-back" type="button" onClick={() => setView('months')}>
                <IcoChevL /> Months
              </button>
            ) : (
              <span className="pick-title-label">Next 12 months</span>
            )}
          </div>
          <div className="pick-head-right">
            {view === 'calendar' && (
              <>
                <button className="pick-ib" type="button" aria-label="Previous month" onClick={prevMonth}>
                  <IcoChevL />
                </button>
                <span className="pick-cal-label">
                  {MONTH_SHORT[calMonth]} {calYear}
                </span>
                <button className="pick-ib" type="button" aria-label="Next month" onClick={nextMonth}>
                  <IcoChevR />
                </button>
              </>
            )}
            <button className="pick-ib" type="button" aria-label="Close" onClick={onClose}>
              <IcoX />
            </button>
          </div>
        </div>

        {view === 'months' ? (
          <MonthGrid
            series={series}
            activeCat={activeCat}
            currentDate={selectedDate}
            onSelectMonth={handleSelectMonth}
          />
        ) : (
          <MonthCalendar
            series={series}
            activeCat={activeCat}
            year={calYear}
            month={calMonth}
            selectedDate={selectedDate}
            onSelectDay={handleSelectDay}
            onJumpToday={() => handleSelectDay(today)}
          />
        )}
      </section>
    </>
  )
}
