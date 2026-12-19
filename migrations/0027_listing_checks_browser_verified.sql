-- Migration 0027: listing_checks.browser_verified
-- Written by stagebase-worker 2026-12-19 for stagebase-validator.
-- 1 = the checker loaded source_url in a headless browser and
-- record-check skipped the curl 2xx guard (--browser-verified).
-- Cloudflare-protected venue sites return 403 to curl but load in a browser.
ALTER TABLE listing_checks ADD COLUMN browser_verified INTEGER NOT NULL DEFAULT 0;
