import { describe, expect, it } from 'vitest'
import { parseSeasonalStart, startTimeOn } from './seasonal.mjs'
import { expandSeries } from '../utils/event-generator'

const SUMMER = '[{"months":[6,7,8,9],"start_time":"19:00"}]'

describe('startTimeOn', () => {
  it('uses the summer time June to September and the series time otherwise', () => {
    expect(['2027-05-28', '2027-06-04', '2027-09-24', '2027-10-01']
      .map(d => startTimeOn(d, '18:00', SUMMER)))
      .toEqual(['18:00', '19:00', '19:00', '18:00'])
  })

  it('falls back to the series time for no rule or bad JSON', () => {
    expect(startTimeOn('2027-06-04', '18:00', null)).toBe('18:00')
    expect(startTimeOn('2027-06-04', '18:00', 'nope')).toBe('18:00')
    expect(startTimeOn('2027-06-04', null, null)).toBeNull()
  })

  it('moves start and end in the generator', () => {
    const specs = expandSeries({
      id: 's', venue_id: 'v', name: 'Jam', category: 'jam', tags: '[]',
      rrule: 'FREQ=WEEKLY;BYDAY=FR', start_time: '18:00', seasonal_start: SUMMER, duration_min: 180,
    }, '2027-05-28', '2027-06-04')
    expect(specs.map(s => [s.date, s.start_time, s.end_time])).toEqual([
      ['2027-05-28', '18:00', '21:00'],
      ['2027-06-04', '19:00', '22:00'],
    ])
  })
})

describe('parseSeasonalStart', () => {
  it('reads months=time, and "" clears', () => {
    expect(parseSeasonalStart('6,7,8,9=19:00').json).toBe(SUMMER)
    expect(parseSeasonalStart('').json).toBeNull()
  })

  it.each(['summer=19:00', '13=19:00', '6=7pm', '6', '6=19:00;6=20:00'])('refuses %s', spec => {
    expect(parseSeasonalStart(spec).error).toBeTruthy()
  })
})
