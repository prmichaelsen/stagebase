-- Seed: Valley open mic venues
-- Source: badslava.com/open-mics.php?state=AZ (confirmed 2026-12-11)
-- Only Phoenix metro (Valley) venues included; Tucson/Flagstaff excluded.
-- Addresses verified from individual Badslava venue pages.
-- These are recurring weekly open mics. Exact days/times from the source.

INSERT INTO venues (id, name, address, city, website, source_url, last_confirmed_at) VALUES
  ('v_crescentballroom', 'Crescent Ballroom', '308 N 2nd Ave', 'Phoenix', 'https://www.crescentphx.com', 'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),
  ('v_valleybar', 'Valley Bar', '130 N Central Ave', 'Phoenix', 'https://www.valleybarphx.com', 'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),
  ('v_rebelLounge', 'The Rebel Lounge', '2303 E Indian School Rd', 'Phoenix', 'https://www.therebelLounge.com', 'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),
  ('v_rhythmroom', 'The Rhythm Room', '1019 E Indian School Rd', 'Phoenix', 'https://www.rhythmroom.com', 'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),
  ('v_yuccataprm', 'Yucca Tap Room', '29 W Southern Ave', 'Tempe', NULL, 'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),
  ('v_seamusmccaf', 'Seamus McCaffrey''s Irish Pub', '18 W Monroe St', 'Phoenix', NULL, 'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),
  ('v_dubliner', 'Dubliner Irish Pub', '2121 E Highland Ave', 'Phoenix', NULL, 'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),
  ('v_chopperjohns', 'Chopper Johns', '4901 E Cactus Rd', 'Phoenix', NULL, 'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),
  ('v_phocao', 'Pho Cao Restaurant and Bar', '7436 E McDowell Rd', 'Scottsdale', NULL, 'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),
  ('v_chillroom', 'The Chill Room', '480 N 54th St', 'Chandler', NULL, 'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),
  ('v_santangardens', 'SanTan Gardens - Brewery & Distillery Tours', '1 S San Marcos Pl', 'Chandler', NULL, 'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),
  ('v_auntchiladas', 'Aunt Chilada''s', '7330 N Dreamy Draw Dr', 'Phoenix', NULL, 'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),
  ('v_tososSports', 'Tosos Sports Bar & Grill', '5431 S 3rd St', 'Phoenix', NULL, 'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),
  ('v_whainingpig', 'The Whining Pig', '1230 N Gilbert Rd', 'Gilbert', NULL, 'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),
  ('v_joylush', 'The Joy Lush Club', '2645 N 7th Ave', 'Phoenix', NULL, 'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),
  ('v_marcelsbar', 'Marcel''s Bar and Grill', '924 E McDowell Rd', 'Phoenix', NULL, 'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),
  ('v_nutowne', 'Nu Towne Saloon', '5002 E Van Buren St', 'Phoenix', NULL, 'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),
  ('v_theduce', 'The Duce', '525 S Central Ave', 'Phoenix', NULL, 'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),
  ('v_socialhall', 'Social Hall Restaurant + Event Venue', '1 E 6th St', 'Tempe', NULL, 'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),
  ('v_brigettslastlaugh', 'Brigett''s Last Laugh', '3030 E Indian School Rd', 'Phoenix', NULL, 'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),
  ('v_kimmyz', 'Kimmyz On Greenway Rock & Roll Bar & Grill', '5930 W Greenway Rd', 'Glendale', NULL, 'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),
  ('v_cactusjacks', 'Cactus Jack''s Bar & Grill', '4747 E Elliot Rd', 'Phoenix', NULL, 'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),
  ('v_britaproom', 'B.R.I. Taproom', '1 E Main St', 'Mesa', NULL, 'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),
  ('v_merakikava', 'Meraki Kava Bar', '4522 N 7th St', 'Phoenix', NULL, 'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),
  ('v_goodtimecharlis', 'Good Time Charli''s', '1830 W Chandler Blvd', 'Chandler', NULL, 'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),
  ('v_tempetavern', 'Tempe Tavern', '7 W 7th St', 'Tempe', NULL, 'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),
  ('v_bullshooters', 'Bull Shooters', '7520 N 27th Ave', 'Phoenix', NULL, 'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),
  ('v_stircrazy', 'Stir Crazy Comedy Club', '8980 W Bell Rd', 'Glendale', NULL, 'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),
  ('v_woodshed', 'Woodshed', '817 S Mill Ave', 'Tempe', NULL, 'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now')),
  ('v_micdropcomedy', 'Mic Drop Comedy', '7131 W Ray Rd', 'Chandler', NULL, 'https://www.badslava.com/open-mics.php?state=AZ', strftime('%s','now'));
