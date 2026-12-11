-- Migration 0010: Host check-in email and confirmation fields.
--
-- Separates the check-in contact from the sign-in email.
-- A null checkin_email means "use the sign-in email".
-- Pending confirmation prevents Stagebase from emailing arbitrary
-- addresses on a host's say-so until the new address is confirmed.
--
-- Written: 2026-12-11

-- New column: check-in email (null = use hosts.email)
ALTER TABLE hosts ADD COLUMN checkin_email TEXT;

-- Pending-confirmation email (null when no confirmation is in flight)
ALTER TABLE hosts ADD COLUMN checkin_email_pending TEXT;

-- When the pending confirmation email was sent (unix seconds)
ALTER TABLE hosts ADD COLUMN checkin_email_pending_at INTEGER;
