-- Fix: seed data claimed confirmation it did not have.
--
-- All 23 series in 0003_seed_series.sql were seeded from
-- https://www.badslava.com/open-mics.php?state=AZ, which is an aggregator
-- index page and was not actually successfully fetched during seeding
-- (the URL returns HTTP 406 "Not Acceptable" to scripted requests).
-- last_confirmed_at was set to strftime('%s','now') at seed time, which
-- falsely presented every listing as confirmed today.
--
-- This migration:
--   1. Clears last_confirmed_at on all series seeded from badslava
--   2. Clears last_confirmed_at on all venues seeded from badslava
--   3. Sets all auto-generated events to status='unverified',
--      cleared confirmed_at, so the site stops presenting them as likely

UPDATE series
  SET last_confirmed_at = NULL,
      updated_at = unixepoch()
  WHERE source_url = 'https://www.badslava.com/open-mics.php?state=AZ';

UPDATE venues
  SET last_confirmed_at = NULL,
      updated_at = unixepoch()
  WHERE source_url = 'https://www.badslava.com/open-mics.php?state=AZ';

UPDATE events
  SET status = 'unverified',
      confirmed_at = NULL,
      updated_at = unixepoch()
  WHERE source IN ('generator', 'hand_seed');
