-- Fix: correct addresses, source URLs, and Dubliner frequency.
--
-- Evidence: badslava.com detail pages fetched 2026-12-11.
-- HTTP 200 from WebFetch. Listings appear in the current weekly view.
-- Source URLs updated from index page to per-venue detail pages.
-- Status stays unverified: badslava is an aggregator, not a primary
-- source. last_confirmed_at stays NULL until a venue primary source
-- (venue website, Eventbrite, host page) confirms the listing.
--
-- Address corrections: seed data had hallucinated addresses for
-- 14 venues. Correct addresses from badslava detail pages below.

-- ── Venue address corrections ────────────────────────────────────────

UPDATE venues SET address = '2547 E Indian School Rd', website = NULL,
  updated_at = unixepoch()
  WHERE id = 'v_chopperjohns';

UPDATE venues SET address = '3841 E Thunderbird Rd', website = 'https://www.dublineririshpubaz.com',
  updated_at = unixepoch()
  WHERE id = 'v_dubliner';

UPDATE venues SET address = '1320 E Broadway Rd Ste 108', website = 'https://thechillroomtempe.com',
  updated_at = unixepoch()
  WHERE id = 'v_chillroom';

UPDATE venues SET address = '24 W Camelback Rd Ste D', website = NULL,
  updated_at = unixepoch()
  WHERE id = 'v_joylush';

UPDATE venues SET address = '715 S McClintock Dr', website = 'https://azsocialhall.com',
  updated_at = unixepoch()
  WHERE id = 'v_socialhall';

UPDATE venues SET address = '17222 N Cave Creek Rd', website = 'https://brigetts.com',
  updated_at = unixepoch()
  WHERE id = 'v_brigettslastlaugh';

UPDATE venues SET address = '1601 E Bell Rd Ste A3', website = 'https://houseofmkaz.com',
  updated_at = unixepoch()
  WHERE id = 'v_merakikava';

UPDATE venues SET address = '6045 W Chandler Blvd #7', website = 'https://goodtimecharlis.com',
  updated_at = unixepoch()
  WHERE id = 'v_goodtimecharlis';

UPDATE venues SET address = '1810 E Apache Blvd', website = 'https://tempetavern.com',
  updated_at = unixepoch()
  WHERE id = 'v_tempetavern';

UPDATE venues SET address = '3337 W Peoria Ave', website = 'https://bullshooters-az.com',
  updated_at = unixepoch()
  WHERE id = 'v_bullshooters';

UPDATE venues SET address = '6751 N Sunset Blvd Ste E-206', website = 'https://www.stircrazycomedyclub.com',
  updated_at = unixepoch()
  WHERE id = 'v_stircrazy';

UPDATE venues SET address = '19 W Baseline Rd', website = NULL,
  updated_at = unixepoch()
  WHERE id = 'v_woodshed';

UPDATE venues SET address = '51 E Boston St', website = 'https://micdropcomedychandler.com',
  updated_at = unixepoch()
  WHERE id = 'v_micdropcomedy';

-- Pho Cao website update (wasn't in seed)
UPDATE venues SET website = 'https://phocaokitchen.com', updated_at = unixepoch()
  WHERE id = 'v_phocao';

-- ── Source URL updates — index page → specific detail pages ──────────

UPDATE series SET source_url = 'https://badslava.com/details.php?id=19247', updated_at = unixepoch()
  WHERE id = 's_valleybar_su';

UPDATE series SET source_url = 'https://badslava.com/details.php?id=19240', updated_at = unixepoch()
  WHERE id = 's_rebelLounge_su';

UPDATE series SET source_url = 'https://badslava.com/details.php?id=19245', updated_at = unixepoch()
  WHERE id = 's_seamusmccaf_su';

UPDATE series SET source_url = 'https://badslava.com/details.php?id=10617', updated_at = unixepoch()
  WHERE id = 's_dubliner_su';

UPDATE series SET source_url = 'https://badslava.com/details.php?id=10618', updated_at = unixepoch()
  WHERE id = 's_chopperjohns_su';

UPDATE series SET source_url = 'https://badslava.com/details.php?id=28232', updated_at = unixepoch()
  WHERE id = 's_phocao_su';

UPDATE series SET source_url = 'https://badslava.com/details.php?id=30672', updated_at = unixepoch()
  WHERE id = 's_chillroom_su';

UPDATE series SET source_url = 'https://badslava.com/details.php?id=19242', updated_at = unixepoch()
  WHERE id = 's_crescentballroom_mo';

UPDATE series SET source_url = 'https://badslava.com/details.php?id=5333', updated_at = unixepoch()
  WHERE id = 's_yuccataprm_mo';

UPDATE series SET source_url = 'https://badslava.com/details.php?id=30673', updated_at = unixepoch()
  WHERE id = 's_socialhall_mo';

UPDATE series SET source_url = 'https://badslava.com/details.php?id=19248', updated_at = unixepoch()
  WHERE id = 's_theduce_mo';

UPDATE series SET source_url = 'https://badslava.com/details.php?id=10925', updated_at = unixepoch()
  WHERE id = 's_nutowne_mo';

UPDATE series SET source_url = 'https://badslava.com/details.php?id=28061', updated_at = unixepoch()
  WHERE id = 's_joylush_mo';

UPDATE series SET source_url = 'https://badslava.com/details.php?id=19246', updated_at = unixepoch()
  WHERE id = 's_rhythmroom_tu';

UPDATE series SET source_url = 'https://badslava.com/details.php?id=678', updated_at = unixepoch()
  WHERE id = 's_brigettslastlaugh_tu';

UPDATE series SET source_url = 'https://badslava.com/details.php?id=7614', updated_at = unixepoch()
  WHERE id = 's_kimmyz_tu';

UPDATE series SET source_url = 'https://badslava.com/details.php?id=28325', updated_at = unixepoch()
  WHERE id = 's_merakikava_tu';

UPDATE series SET source_url = 'https://badslava.com/details.php?id=30668', updated_at = unixepoch()
  WHERE id = 's_goodtimecharlis_tu';

UPDATE series SET source_url = 'https://badslava.com/details.php?id=10927', updated_at = unixepoch()
  WHERE id = 's_tempetavern_tu';

UPDATE series SET source_url = 'https://badslava.com/details.php?id=10928', updated_at = unixepoch()
  WHERE id = 's_bullshooters_tu';

UPDATE series SET source_url = 'https://badslava.com/details.php?id=10931', updated_at = unixepoch()
  WHERE id = 's_stircrazy_we';

UPDATE series SET source_url = 'https://badslava.com/details.php?id=10930', updated_at = unixepoch()
  WHERE id = 's_woodshed_we';

UPDATE series SET source_url = 'https://badslava.com/details.php?id=30675', updated_at = unixepoch()
  WHERE id = 's_micdropcomedy_th';

-- ── Dubliner frequency correction ────────────────────────────────────
-- badslava says "bi-weekly" not weekly; fix the rrule.
UPDATE series SET rrule = 'FREQ=WEEKLY;INTERVAL=2;BYDAY=SU', updated_at = unixepoch()
  WHERE id = 's_dubliner_su';

-- Also update source URL on all events for these series to match
UPDATE events SET source_url = (
  SELECT source_url FROM series WHERE series.id = events.series_id
), updated_at = unixepoch()
WHERE series_id IN (
  's_valleybar_su','s_rebelLounge_su','s_seamusmccaf_su','s_dubliner_su',
  's_chopperjohns_su','s_phocao_su','s_chillroom_su','s_crescentballroom_mo',
  's_yuccataprm_mo','s_socialhall_mo','s_theduce_mo','s_nutowne_mo',
  's_joylush_mo','s_rhythmroom_tu','s_brigettslastlaugh_tu','s_kimmyz_tu',
  's_merakikava_tu','s_goodtimecharlis_tu','s_tempetavern_tu',
  's_bullshooters_tu','s_stircrazy_we','s_woodshed_we','s_micdropcomedy_th'
);
