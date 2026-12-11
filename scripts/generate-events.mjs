/**
 * One-shot event generation script.
 * Generates INSERT OR IGNORE SQL for events from all active series,
 * covering the next 60 days from today (Phoenix local time, UTC-7).
 *
 * Usage: node scripts/generate-events.mjs > /tmp/seed-events.sql
 * Then:  wrangler d1 execute stagebase-db --remote --file /tmp/seed-events.sql
 */

const DAY_MAP = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 }

function parseByDay(rrule) {
  const m = rrule.match(/BYDAY=([A-Z,]+)/)
  if (!m) return []
  return m[1].split(',').map(d => DAY_MAP[d]).filter(n => n !== undefined)
}

// Phoenix = UTC-7, no DST
function todayPhoenix() {
  const local = new Date(Date.now() - 7 * 60 * 60 * 1000)
  return local.toISOString().slice(0, 10)
}

function addDays(dateStr, n) {
  const [y, mo, d] = dateStr.split('-').map(Number)
  const dt = new Date(Date.UTC(y, mo - 1, d + n))
  return dt.toISOString().slice(0, 10)
}

function dowOfDate(dateStr) {
  const [y, mo, d] = dateStr.split('-').map(Number)
  return new Date(Date.UTC(y, mo - 1, d)).getUTCDay()
}

function eventId(seriesId, date) {
  return `evt_${seriesId}_${date}`
}

function calcEndTime(startTime, durationMin) {
  if (!startTime || !durationMin) return null
  const [hh, mm] = startTime.split(':').map(Number)
  const total = hh * 60 + mm + durationMin
  const endH = Math.floor(total / 60) % 24
  const endM = total % 60
  return `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`
}

function escSql(v) {
  if (v === null || v === undefined) return 'NULL'
  return `'${String(v).replace(/'/g, "''")}'`
}

// All active series (from the DB as of 2026-12-11)
const SERIES = [
  { id: 's_valleybar_su', venue_id: 'v_valleybar', name: 'Valley Bar Open Mic', category: 'music_mic', tags: '["free"]', rrule: 'FREQ=WEEKLY;BYDAY=SU', start_time: '20:00', duration_min: 120, source_url: 'https://www.badslava.com/open-mics.php?state=AZ' },
  { id: 's_rebelLounge_su', venue_id: 'v_rebelLounge', name: 'The Rebel Lounge Open Mic', category: 'music_mic', tags: '["free"]', rrule: 'FREQ=WEEKLY;BYDAY=SU', start_time: '20:00', duration_min: 120, source_url: 'https://www.badslava.com/open-mics.php?state=AZ' },
  { id: 's_seamusmccaf_su', venue_id: 'v_seamusmccaf', name: "Seamus McCaffrey's Open Mic", category: 'music_mic', tags: '["free"]', rrule: 'FREQ=WEEKLY;BYDAY=SU', start_time: '19:00', duration_min: 120, source_url: 'https://www.badslava.com/open-mics.php?state=AZ' },
  { id: 's_dubliner_su', venue_id: 'v_dubliner', name: 'Dubliner Open Mic', category: 'music_mic', tags: '["free"]', rrule: 'FREQ=WEEKLY;BYDAY=SU', start_time: '20:00', duration_min: 120, source_url: 'https://www.badslava.com/open-mics.php?state=AZ' },
  { id: 's_chopperjohns_su', venue_id: 'v_chopperjohns', name: 'Chopper Johns Open Mic', category: 'music_mic', tags: '["free"]', rrule: 'FREQ=WEEKLY;BYDAY=SU', start_time: '19:00', duration_min: 120, source_url: 'https://www.badslava.com/open-mics.php?state=AZ' },
  { id: 's_crescentballroom_mo', venue_id: 'v_crescentballroom', name: 'Crescent Ballroom Open Mic', category: 'music_mic', tags: '["free"]', rrule: 'FREQ=WEEKLY;BYDAY=MO', start_time: '19:00', duration_min: 180, source_url: 'https://www.badslava.com/open-mics.php?state=AZ' },
  { id: 's_yuccataprm_mo', venue_id: 'v_yuccataprm', name: 'Yucca Tap Room Open Mic', category: 'music_mic', tags: '["free"]', rrule: 'FREQ=WEEKLY;BYDAY=MO', start_time: '21:00', duration_min: 120, source_url: 'https://www.badslava.com/open-mics.php?state=AZ' },
  { id: 's_socialhall_mo', venue_id: 'v_socialhall', name: 'Social Hall Open Mic', category: 'music_mic', tags: '["free"]', rrule: 'FREQ=WEEKLY;BYDAY=MO', start_time: '20:30', duration_min: 120, source_url: 'https://www.badslava.com/open-mics.php?state=AZ' },
  { id: 's_theduce_mo', venue_id: 'v_theduce', name: 'The Duce Open Mic', category: 'music_mic', tags: '["free"]', rrule: 'FREQ=WEEKLY;BYDAY=MO', start_time: '20:00', duration_min: 120, source_url: 'https://www.badslava.com/open-mics.php?state=AZ' },
  { id: 's_nutowne_mo', venue_id: 'v_nutowne', name: 'Nu Towne Saloon Open Mic', category: 'music_mic', tags: '["free","21_plus"]', rrule: 'FREQ=WEEKLY;BYDAY=MO', start_time: '20:00', duration_min: 120, source_url: 'https://www.badslava.com/open-mics.php?state=AZ' },
  { id: 's_joylush_mo', venue_id: 'v_joylush', name: 'The Joy Lush Club Open Mic', category: 'music_mic', tags: '["free"]', rrule: 'FREQ=WEEKLY;BYDAY=MO', start_time: '19:30', duration_min: 120, source_url: 'https://www.badslava.com/open-mics.php?state=AZ' },
  { id: 's_rhythmroom_tu', venue_id: 'v_rhythmroom', name: 'The Rhythm Room Open Mic', category: 'music_mic', tags: '["free"]', rrule: 'FREQ=WEEKLY;BYDAY=TU', start_time: '20:00', duration_min: 120, source_url: 'https://www.badslava.com/open-mics.php?state=AZ' },
  { id: 's_brigettslastlaugh_tu', venue_id: 'v_brigettslastlaugh', name: "Brigett's Last Laugh Open Mic", category: 'comedy_mic', tags: '["free"]', rrule: 'FREQ=WEEKLY;BYDAY=TU', start_time: '19:00', duration_min: 120, source_url: 'https://www.badslava.com/open-mics.php?state=AZ' },
  { id: 's_kimmyz_tu', venue_id: 'v_kimmyz', name: 'Kimmyz Rock & Roll Open Mic', category: 'music_mic', tags: '["free"]', rrule: 'FREQ=WEEKLY;BYDAY=TU', start_time: '19:00', duration_min: 120, source_url: 'https://www.badslava.com/open-mics.php?state=AZ' },
  { id: 's_merakikava_tu', venue_id: 'v_merakikava', name: 'Meraki Kava Bar Open Mic', category: 'music_mic', tags: '["free","all_ages"]', rrule: 'FREQ=WEEKLY;BYDAY=TU', start_time: '19:00', duration_min: 120, source_url: 'https://www.badslava.com/open-mics.php?state=AZ' },
  { id: 's_tempetavern_tu', venue_id: 'v_tempetavern', name: 'Tempe Tavern Open Mic', category: 'music_mic', tags: '["free"]', rrule: 'FREQ=WEEKLY;BYDAY=TU', start_time: '20:00', duration_min: 120, source_url: 'https://www.badslava.com/open-mics.php?state=AZ' },
  { id: 's_bullshooters_tu', venue_id: 'v_bullshooters', name: 'Bull Shooters Open Mic', category: 'music_mic', tags: '["free"]', rrule: 'FREQ=WEEKLY;BYDAY=TU', start_time: '20:00', duration_min: 120, source_url: 'https://www.badslava.com/open-mics.php?state=AZ' },
  { id: 's_goodtimecharlis_tu', venue_id: 'v_goodtimecharlis', name: "Good Time Charli's Open Mic", category: 'music_mic', tags: '["free"]', rrule: 'FREQ=WEEKLY;BYDAY=TU', start_time: '19:00', duration_min: 120, source_url: 'https://www.badslava.com/open-mics.php?state=AZ' },
  { id: 's_stircrazy_we', venue_id: 'v_stircrazy', name: 'Stir Crazy Comedy Open Mic', category: 'comedy_mic', tags: '["free"]', rrule: 'FREQ=WEEKLY;BYDAY=WE', start_time: '19:00', duration_min: 120, source_url: 'https://www.badslava.com/open-mics.php?state=AZ' },
  { id: 's_woodshed_we', venue_id: 'v_woodshed', name: 'Woodshed Open Mic', category: 'music_mic', tags: '["free"]', rrule: 'FREQ=WEEKLY;BYDAY=WE', start_time: '20:00', duration_min: 120, source_url: 'https://www.badslava.com/open-mics.php?state=AZ' },
  { id: 's_micdropcomedy_th', venue_id: 'v_micdropcomedy', name: 'Mic Drop Comedy Open Mic', category: 'comedy_mic', tags: '["free"]', rrule: 'FREQ=WEEKLY;BYDAY=TH', start_time: '19:00', duration_min: 120, source_url: 'https://www.badslava.com/open-mics.php?state=AZ' },
  { id: 's_phocao_su', venue_id: 'v_phocao', name: 'Pho Cao Open Mic', category: 'music_mic', tags: '["free"]', rrule: 'FREQ=WEEKLY;BYDAY=SU', start_time: '18:30', duration_min: 120, source_url: 'https://www.badslava.com/open-mics.php?state=AZ' },
  { id: 's_chillroom_su', venue_id: 'v_chillroom', name: 'The Chill Room Open Mic', category: 'music_mic', tags: '["free"]', rrule: 'FREQ=WEEKLY;BYDAY=SU', start_time: '22:00', duration_min: 120, source_url: 'https://www.badslava.com/open-mics.php?state=AZ' },
]

const today = todayPhoenix()
const horizon = addDays(today, 60)
const nowEpoch = Math.floor(Date.now() / 1000)

const inserts = []

for (const s of SERIES) {
  const targetDays = parseByDay(s.rrule)
  if (!targetDays.length) continue

  let cursor = today
  while (cursor <= horizon) {
    const dow = dowOfDate(cursor)
    if (targetDays.includes(dow)) {
      const id = eventId(s.id, cursor)
      const endTime = calcEndTime(s.start_time, s.duration_min)
      inserts.push(
        `INSERT OR IGNORE INTO events (id, series_id, venue_id, name, category, tags, date, start_time, end_time, status, source, source_url, created_at, updated_at) VALUES (${escSql(id)}, ${escSql(s.id)}, ${escSql(s.venue_id)}, ${escSql(s.name)}, ${escSql(s.category)}, ${escSql(s.tags)}, ${escSql(cursor)}, ${escSql(s.start_time)}, ${escSql(endTime)}, 'likely', 'generator', ${escSql(s.source_url)}, ${nowEpoch}, ${nowEpoch});`
      )
    }
    cursor = addDays(cursor, 1)
  }
}

console.log(`-- StageBase event seed: ${inserts.length} events, ${today} to ${horizon}`)
console.log(inserts.join('\n'))
console.log(`-- Done`)
