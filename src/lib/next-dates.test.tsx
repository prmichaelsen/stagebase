// A skipped date must never be the date a series page leads with.
// Renders the real route, because the headline and the JSON-LD each read the
// loader data on their own.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { Route } from '../routes/-/e/$seriesId'
import { splitNextDates } from './next-dates'

const NOTE = 'No open mic on Jan 7.'
const event = (date: string) => ({
  id: `evt_${date}`, series_id: 's1', date, start_time: '18:00', end_time: '21:00', status: 'confirmed',
})
const loaderData = (dates: string[], skipped: string[]) => ({
  series: {
    id: 's1', name: 'Test Open Mic', category: 'music_mic', status: 'active', tags: [],
    start_time: '18:00', venue_name: 'Test Venue', venue_city: 'Chandler', updated_at: 1,
    schedule_rule_json: null, rrule: 'FREQ=WEEKLY;BYDAY=TH', source_url: 'https://example.com',
  },
  upcoming: dates.map(event),
  occurrenceExceptions: skipped.map(date => ({ date, status: 'skipped' as const, note: NOTE })),
  hostInfo: null, smsEnabled: false, occAgg: { state: 'none' as const },
})

// The router's types want a full match context; the page reads only loaderData.
/* eslint-disable @typescript-eslint/no-explicit-any */
const options = Route.options as any

function render(data: ReturnType<typeof loaderData>) {
  vi.spyOn(Route, 'useLoaderData').mockReturnValue(data as any)
  const Page = options.component
  const html = renderToStaticMarkup(<Page />)
  const jsonLd = JSON.parse(options.head({ loaderData: data }).scripts[0].children)
  return {
    html,
    headline: html.match(/<div class="det-when">(.*?)<\/div>/)?.[1],
    list: [...html.matchAll(/<li class="(.*?)">(.*?)<\/li>/g)].map(m => ({
      skipped: m[1] === 'det-more__skipped',
      text: m[2].replace(/(<[^>]+>)+/g, ' ').trim(),
    })),
    calendarOn: !html.includes('det-btn-disabled'),
    jsonLd,
  }
}

afterEach(() => vi.restoreAllMocks())

const WEEKS = ['2027-01-07', '2027-01-14', '2027-01-21', '2027-01-28', '2027-02-04']

describe('series page whose first upcoming date is skipped', () => {
  it('leads with the next date that is on, and lists the skipped one with its note', () => {
    const page = render(loaderData(WEEKS, ['2027-01-07']))
    expect(page.headline).toBe('Thu Jan 14 · 6 PM')
    expect(page.jsonLd.startDate).toBe('2027-01-14T18:00:00')
    expect(page.jsonLd.endDate).toBe('2027-01-14T21:00:00')
    expect(page.list).toEqual([
      { skipped: true, text: `Thu Jan 7 skipped · ${NOTE}` },
      { skipped: false, text: 'Thu Jan 21 6 PM' },
      { skipped: false, text: 'Thu Jan 28 6 PM' },
      { skipped: false, text: 'Thu Feb 4 6 PM' },
    ])
  })

  it('puts the skipped date in its own element, so only the date is struck through', () => {
    const page = render(loaderData(WEEKS, ['2027-01-07']))
    expect(page.html).toContain('<li class="det-more__skipped"><time dateTime="2027-01-07">Thu Jan 7</time><span')
  })

  it('shows no headline, startDate or calendar button when every date is skipped', () => {
    const page = render(loaderData(WEEKS.slice(0, 2), WEEKS.slice(0, 2)))
    expect(page.headline).toBeUndefined()
    expect(page.jsonLd.startDate).toBeUndefined()
    expect(page.calendarOn).toBe(false)
    expect(page.list.map(d => d.skipped)).toEqual([true, true])
  })
})

describe('series page with nothing skipped before the headline', () => {
  it('is unchanged: first date leads, a later skipped date is marked in place', () => {
    const page = render(loaderData(WEEKS, ['2027-01-21']))
    expect(page.headline).toBe('Thu Jan 7 · 6 PM')
    expect(page.jsonLd.startDate).toBe('2027-01-07T18:00:00')
    expect(page.list.map(d => d.skipped)).toEqual([false, true, false])
  })
})

describe('splitNextDates', () => {
  it('only a skipped exception moves the headline', () => {
    const upcoming = WEEKS.map(event)
    const paused = [{ date: WEEKS[0], status: 'paused', note: null }]
    expect(splitNextDates(upcoming, paused).next?.date).toBe(WEEKS[0])
    expect(splitNextDates([], undefined)).toEqual({ next: undefined, others: [] })
  })
})
