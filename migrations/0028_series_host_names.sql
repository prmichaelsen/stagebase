-- Migration 0028: public host names for a series.
-- series.host_names is free text shown on the event page ("Kris Kerb, Derek
-- McDannald"). It is separate from series.host_id / hosts, which are signed-in
-- host accounts and need an email. Set with `listings.mjs series update --hosts`.
ALTER TABLE series ADD COLUMN host_names TEXT;
