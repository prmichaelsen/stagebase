-- Migration 0011: retroactive event-status cascade
--
-- listings.mjs record-check now cascades series validation_status to future
-- events when recording a verdict. This migration applies that cascade to all
-- series that were validated before the fix.
--
-- Rules:
--   confirmed/likely → upgrade unverified future events to match (never downgrade)
--   cancelled        → mark all future non-cancelled events as cancelled

-- Confirmed series: upgrade unverified future events
UPDATE events
SET status = 'confirmed', updated_at = unixepoch()
WHERE series_id IN ('s_6889f2c7','s_6f25c5f1','s_kimmyz_tu','s_stircrazy_we','s_yuccataprm_mo')
  AND status = 'unverified'
  AND date >= date('now');

-- Likely series: upgrade unverified future events
UPDATE events
SET status = 'likely', updated_at = unixepoch()
WHERE series_id IN ('s_micdropcomedy_th')
  AND status = 'unverified'
  AND date >= date('now');

-- Cancelled series: mark future events cancelled
UPDATE events
SET status = 'cancelled', updated_at = unixepoch()
WHERE series_id IN ('s_joylush_mo','s_nutowne_mo','s_theduce_mo')
  AND status != 'cancelled'
  AND date >= date('now');
