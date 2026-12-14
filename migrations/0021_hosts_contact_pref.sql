-- Migration 0021: add contact_pref to hosts table.
--
-- Background: 0008_host_b.sql created the hosts table without contact_pref.
-- 0008_host_schedule.sql redeclared it with contact_pref in CREATE TABLE IF
-- NOT EXISTS, but that is a no-op when the table already exists. This
-- migration adds the column to the live table.
--
-- The handleListMic endpoint in api-handler.ts inserts contact_pref and was
-- failing with a 500 because the column was missing.

ALTER TABLE hosts ADD COLUMN contact_pref TEXT NOT NULL DEFAULT 'email';
