-- Migration 0009: Scrub aggregator (Badslava) as source; add lead_url columns;
-- mark fake evidence invalid.
--
-- Context: 55 of 57 series had badslava.com source_url. Badslava is an
-- aggregator index — it is a lead, not primary evidence. Source URLs must be
-- a venue's own site, Eventbrite page, or equivalent primary source.
--
-- After this migration:
--  · series with aggregator source_url have source_url = '' and lead_url = old value
--  · their upcoming non-cancelled events are set to unverified
--  · listing_checks rows whose evidence URL did not resolve are marked invalid
-- Written: 2026-12-11

-- ── New columns ───────────────────────────────────────────────────────────

ALTER TABLE series        ADD COLUMN lead_url TEXT;
ALTER TABLE venues        ADD COLUMN lead_url TEXT;
ALTER TABLE listing_checks ADD COLUMN invalid_reason TEXT;

-- ── Move aggregator source_url → lead_url on series ──────────────────────

UPDATE series SET
  lead_url = source_url,
  source_url = '',
  last_confirmed_at = NULL,
  updated_at = unixepoch()
WHERE source_url LIKE '%badslava.com%';

-- ── Same for venues (source_url is nullable there) ───────────────────────

UPDATE venues SET
  lead_url = source_url,
  source_url = NULL,
  updated_at = unixepoch()
WHERE source_url LIKE '%badslava.com%';

-- ── Set all non-cancelled events of affected series to unverified ─────────
-- Also clear their source_url (was copied from series in migration 0005)

UPDATE events SET
  status = 'unverified',
  source_url = '',
  updated_at = unixepoch()
WHERE series_id IN (
  SELECT id FROM series WHERE lead_url LIKE '%badslava.com%'
)
AND status != 'cancelled';

-- ── Mark fake-evidence listing_checks as invalid ──────────────────────────
-- These URLs were guessed from venue names, never actually resolved (DNS
-- failure). Marked invalid rather than deleted to preserve audit history.

UPDATE listing_checks SET
  invalid_reason = 'url did not resolve 2026-12-11'
WHERE source_url IN (
  'https://brigettslastlaugh.com',
  'https://bullshootersphx.com',
  'https://chopperjohns.com',
  'https://dublinerphoenix.com',
  'https://merakikavabar.com',
  'https://oconnorspubphx.com',
  'https://phocao.com',
  'https://socialhalltempe.com',
  'https://stircrazy.com',
  'https://tempetavern.com',
  'https://woodshedtempe.com',
  'https://www.rustyspur.com',
  'https://yellowspruceaz.com',
  'https://yuccataproom.com'
);
