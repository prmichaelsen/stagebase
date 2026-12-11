-- Seed: Valley open mic series (recurring weekly events)
-- Source: badslava.com/open-mics.php?state=AZ (confirmed 2026-12-11)
-- rrule: FREQ=WEEKLY;BYDAY=<day> where day = SU|MO|TU|WE|TH|FR|SA
-- category: music_mic unless specifically comedy or jam
-- All sourced from badslava.com; last_confirmed_at = seeding date

INSERT INTO series (id, venue_id, name, category, tags, description, rrule, start_time, duration_min, status, source_url, last_confirmed_at) VALUES

  -- Sunday
  ('s_valleybar_su', 'v_valleybar', 'Valley Bar Open Mic', 'music_mic',
   '["free"]', 'Weekly Sunday open mic at Valley Bar in downtown Phoenix.',
   'FREQ=WEEKLY;BYDAY=SU', '20:00', 120, 'active',
   'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),

  ('s_rebelLounge_su', 'v_rebelLounge', 'The Rebel Lounge Open Mic', 'music_mic',
   '["free"]', 'Sunday open mic at The Rebel Lounge.',
   'FREQ=WEEKLY;BYDAY=SU', '20:00', 120, 'active',
   'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),

  ('s_seamusmccaf_su', 'v_seamusmccaf', 'Seamus McCaffrey''s Open Mic', 'music_mic',
   '["free"]', 'Sunday night open mic at Seamus McCaffrey''s Irish Pub.',
   'FREQ=WEEKLY;BYDAY=SU', '19:00', 120, 'active',
   'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),

  ('s_dubliner_su', 'v_dubliner', 'Dubliner Open Mic', 'music_mic',
   '["free"]', 'Sunday open mic at Dubliner Irish Pub.',
   'FREQ=WEEKLY;BYDAY=SU', '20:00', 120, 'active',
   'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),

  ('s_chopperjohns_su', 'v_chopperjohns', 'Chopper Johns Open Mic', 'music_mic',
   '["free"]', 'Sunday afternoon open mic at Chopper Johns.',
   'FREQ=WEEKLY;BYDAY=SU', '16:00', 120, 'active',
   'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),

  ('s_phocao_su', 'v_phocao', 'Pho Cao Open Mic', 'music_mic',
   '["free"]', 'Sunday open mic at Pho Cao Restaurant and Bar in Scottsdale.',
   'FREQ=WEEKLY;BYDAY=SU', '18:30', 120, 'active',
   'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),

  ('s_chillroom_su', 'v_chillroom', 'The Chill Room Open Mic', 'music_mic',
   '["free"]', 'Late night Sunday open mic at The Chill Room in Chandler.',
   'FREQ=WEEKLY;BYDAY=SU', '22:00', 120, 'active',
   'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),

  -- Monday
  ('s_crescentballroom_mo', 'v_crescentballroom', 'Crescent Ballroom Open Mic', 'music_mic',
   '["free"]', 'Monday night open mic at the iconic Crescent Ballroom in downtown Phoenix.',
   'FREQ=WEEKLY;BYDAY=MO', '19:00', 180, 'active',
   'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),

  ('s_yuccataprm_mo', 'v_yuccataprm', 'Yucca Tap Room Open Mic', 'music_mic',
   '["free"]', 'Late night Monday open mic at Yucca Tap Room in Tempe.',
   'FREQ=WEEKLY;BYDAY=MO', '21:00', 120, 'active',
   'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),

  ('s_socialhall_mo', 'v_socialhall', 'Social Hall Open Mic', 'music_mic',
   '["free"]', 'Monday evening open mic at Social Hall in Tempe.',
   'FREQ=WEEKLY;BYDAY=MO', '20:30', 120, 'active',
   'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),

  ('s_theduce_mo', 'v_theduce', 'The Duce Open Mic', 'music_mic',
   '["free"]', 'Monday open mic at The Duce in downtown Phoenix.',
   'FREQ=WEEKLY;BYDAY=MO', '20:00', 120, 'active',
   'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),

  ('s_nutowne_mo', 'v_nutowne', 'Nu Towne Saloon Open Mic', 'music_mic',
   '["free", "21_plus"]', 'Monday open mic at Nu Towne Saloon.',
   'FREQ=WEEKLY;BYDAY=MO', '20:00', 120, 'active',
   'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),

  ('s_joylush_mo', 'v_joylush', 'The Joy Lush Club Open Mic', 'music_mic',
   '["free"]', 'Monday open mic at The Joy Lush Club in Phoenix.',
   'FREQ=WEEKLY;BYDAY=MO', '19:30', 120, 'active',
   'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),

  -- Tuesday
  ('s_rhythmroom_tu', 'v_rhythmroom', 'The Rhythm Room Open Mic', 'music_mic',
   '["free"]', 'Tuesday night open mic at The Rhythm Room, one of Phoenix''s premier music venues.',
   'FREQ=WEEKLY;BYDAY=TU', '20:00', 120, 'active',
   'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),

  ('s_brigettslastlaugh_tu', 'v_brigettslastlaugh', 'Brigett''s Last Laugh Open Mic', 'comedy_mic',
   '["free"]', 'Comedy open mic at Brigett''s Last Laugh in Phoenix.',
   'FREQ=WEEKLY;BYDAY=TU', '19:00', 120, 'active',
   'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),

  ('s_kimmyz_tu', 'v_kimmyz', 'Kimmyz Rock & Roll Open Mic', 'music_mic',
   '["free"]', 'Rock and roll flavored Tuesday open mic at Kimmyz On Greenway in Glendale.',
   'FREQ=WEEKLY;BYDAY=TU', '19:00', 120, 'active',
   'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),

  ('s_merakikava_tu', 'v_merakikava', 'Meraki Kava Bar Open Mic', 'music_mic',
   '["free", "all_ages"]', 'All-ages Tuesday open mic at Meraki Kava Bar in Phoenix.',
   'FREQ=WEEKLY;BYDAY=TU', '19:00', 120, 'active',
   'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),

  ('s_tempetavern_tu', 'v_tempetavern', 'Tempe Tavern Open Mic', 'music_mic',
   '["free"]', 'Tuesday open mic at Tempe Tavern.',
   'FREQ=WEEKLY;BYDAY=TU', '20:00', 120, 'active',
   'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),

  ('s_bullshooters_tu', 'v_bullshooters', 'Bull Shooters Open Mic', 'music_mic',
   '["free"]', 'Tuesday open mic at Bull Shooters in Phoenix.',
   'FREQ=WEEKLY;BYDAY=TU', '20:00', 120, 'active',
   'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),

  -- Wednesday
  ('s_stircrazy_we', 'v_stircrazy', 'Stir Crazy Comedy Open Mic', 'comedy_mic',
   '["free"]', 'Wednesday comedy open mic at Stir Crazy Comedy Club in Glendale.',
   'FREQ=WEEKLY;BYDAY=WE', '19:00', 120, 'active',
   'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),

  ('s_woodshed_we', 'v_woodshed', 'Woodshed Open Mic', 'music_mic',
   '["free"]', 'Wednesday open mic at Woodshed in Tempe.',
   'FREQ=WEEKLY;BYDAY=WE', '20:00', 120, 'active',
   'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),

  ('s_goodtimecharlis_tu', 'v_goodtimecharlis', 'Good Time Charli''s Open Mic', 'music_mic',
   '["free"]', 'Tuesday open mic at Good Time Charli''s in Chandler.',
   'FREQ=WEEKLY;BYDAY=TU', '19:00', 120, 'active',
   'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),

  -- Thursday
  ('s_micdropcomedy_th', 'v_micdropcomedy', 'Mic Drop Comedy Open Mic', 'comedy_mic',
   '["free"]', 'Thursday comedy open mic at Mic Drop Comedy in Chandler.',
   'FREQ=WEEKLY;BYDAY=TH', '19:00', 120, 'active',
   'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now'));
