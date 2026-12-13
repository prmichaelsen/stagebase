-- Migration 0020: add forwarded_at to series for listing-submission forwarding.
-- forwarded_at is set when the row was successfully forwarded to reflect (HTTP 200).
-- NULL = not yet forwarded (cron sweep will retry).
-- Only host-submitted series (with a host_claims row, host_id IS NOT NULL) are
-- forwarded; scout-proposed series are excluded from the sweep.

ALTER TABLE series ADD COLUMN forwarded_at INTEGER;
