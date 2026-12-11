#!/usr/bin/env python3
"""
Automated test: event detail page contract checks.

Tests:
  1. Detail route renders (loads a valid series from DB via /api/series or by
     scraping the home page for a card with a Details link)
  2. Source link is present and opens in new tab (target="_blank") with rel=noopener
  3. No quote characters ( " or ' ) are added around the blockquote text
  4. OG image endpoint returns image/png with status 200 (or falls back gracefully)
  5. Form controls >= 16px on detail page
  6. No horizontal overflow at 390px

Run via reflection venv:
  /mnt/ext/reflection/.venv/bin/python -I tests/check-detail-page.py [BASE_URL]

Default URL: https://stagebase.app
Exit code 0 = pass, 1 = failure.
"""
import sys
import re
import subprocess
from playwright.sync_api import sync_playwright

BASE_URL = sys.argv[1].rstrip('/') if len(sys.argv) > 1 else "https://stagebase.app"

failures = []

def fail(msg: str) -> None:
    failures.append(msg)
    print(f"  FAIL: {msg}")

def ok(msg: str) -> None:
    print(f"  PASS: {msg}")

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 390, "height": 844})

    # 1. Find a detail page link on the home page
    print(f"\n[1] Discovering detail page link from {BASE_URL} ...")
    page.goto(BASE_URL, wait_until="networkidle", timeout=30_000)
    detail_link = page.query_selector("a.det-chip")
    if not detail_link:
        fail("No 'Details >' chip found on home page — detail route may not be rendering")
        browser.close()
    else:
        href = detail_link.get_attribute("href") or ""
        if not href.startswith("/e/"):
            fail(f"Details link href doesn't start with /e/: {href!r}")
        else:
            ok(f"Found detail link: {href}")
            detail_url = BASE_URL + href
            series_id = href.split("/e/")[-1].split("?")[0]

            # Navigate to detail page
            print(f"\n[2] Loading detail page: {detail_url} ...")
            page.goto(detail_url, wait_until="networkidle", timeout=30_000)

            # 2. Source link is present and external (target=_blank, rel=noopener)
            src_link = page.query_selector("a.src-lk")
            if not src_link:
                fail("No .src-lk link found on detail page")
            else:
                ok("Found source link")
                target = src_link.get_attribute("target") or ""
                rel = src_link.get_attribute("rel") or ""
                if "_blank" not in target:
                    fail(f"Source link does not have target='_blank' (got: {target!r})")
                else:
                    ok("Source link has target='_blank'")
                if "noopener" not in rel:
                    fail(f"Source link does not have rel='noopener' (got: {rel!r})")
                else:
                    ok("Source link has rel='noopener'")

            # 3. No quote characters added around blockquote text
            quote_el = page.query_selector(".src-quote")
            if quote_el:
                text = (quote_el.text_content() or "").strip()
                if text.startswith('"') or text.startswith('“'):
                    fail(f"Blockquote starts with a quote character: {text[:40]!r}")
                elif text.endswith('"') or text.endswith('”'):
                    fail(f"Blockquote ends with a quote character: {text[-40:]!r}")
                else:
                    ok("No added quote characters in blockquote")

            # 4. OG image endpoint — check response headers
            print(f"\n[3] Checking OG image endpoint ...")
            try:
                # Fetch the og:image meta tag
                og_meta = page.query_selector('meta[property="og:image"]')
                if not og_meta:
                    fail("No og:image meta tag on detail page")
                else:
                    og_url = og_meta.get_attribute("content") or ""
                    ok(f"og:image URL: {og_url}")
                    # Try fetching it via curl (urllib blocked by CF bot filter)
                    try:
                        result = subprocess.run(
                            ["curl", "-s", "-I", "--max-time", "25", og_url],
                            capture_output=True, text=True, timeout=30,
                        )
                        headers = result.stdout.lower()
                        if "200" in headers and "image/png" in headers:
                            ok(f"OG image returns image/png (HTTP 200)")
                        else:
                            fail(f"OG image unexpected response:\n{result.stdout[:400]}")
                    except Exception as e:
                        fail(f"OG image fetch failed: {e}")
            except Exception as e:
                fail(f"OG image check error: {e}")

            # 4b. Category badge on detail page matches card badge shape/type/size
            print(f"\n[4b] Checking category badge parity (detail vs card) ...")
            # Open chat to load the badge (badge is in det-hero, always visible)
            det_badge = page.query_selector(".det-hero .cat")
            if not det_badge:
                fail("No .cat badge found on detail page hero")
            else:
                badge_styles = page.evaluate("""(el) => {
                    const cs = getComputedStyle(el);
                    return {
                        textTransform: cs.textTransform,
                        fontSize: cs.fontSize,
                        letterSpacing: cs.letterSpacing,
                        fontWeight: cs.fontWeight,
                    }
                }""", det_badge)
                # Navigate home to check card badge
                page.goto(BASE_URL, wait_until="networkidle", timeout=15_000)
                card_badge = page.query_selector(".card .cat")
                if not card_badge:
                    fail("No .cat badge on home page card")
                else:
                    card_styles = page.evaluate("""(el) => {
                        const cs = getComputedStyle(el);
                        return {
                            textTransform: cs.textTransform,
                            fontSize: cs.fontSize,
                            letterSpacing: cs.letterSpacing,
                            fontWeight: cs.fontWeight,
                        }
                    }""", card_badge)
                    for prop in ["textTransform", "fontSize", "letterSpacing", "fontWeight"]:
                        if badge_styles[prop] != card_styles[prop]:
                            fail(f"Badge {prop} differs: detail={badge_styles[prop]!r} card={card_styles[prop]!r}")
                        else:
                            ok(f"Badge {prop} matches: {badge_styles[prop]!r}")

            # 5. Form controls >= 16px
            print(f"\n[4] Checking form control font sizes ...")
            page.goto(detail_url, wait_until="networkidle", timeout=15_000)
            for sel in ["input", "textarea", "select"]:
                for el in page.query_selector_all(sel):
                    if not el.is_visible():
                        continue
                    fs = page.evaluate("(el) => parseFloat(getComputedStyle(el).fontSize)", el)
                    name = el.get_attribute("name") or el.get_attribute("aria-label") or "(unnamed)"
                    if fs < 16:
                        fail(f"{sel}[{name}]: {fs}px < 16px")
                    else:
                        ok(f"{sel}[{name}]: {fs}px >= 16px")

            # 6. No horizontal overflow at 390px
            print(f"\n[5] Checking horizontal overflow at 390px ...")
            overflow = page.evaluate("""() => {
                const docW = document.documentElement.scrollWidth;
                const vpW = window.innerWidth;
                return { docW, vpW, overflows: docW > vpW };
            }""")
            if overflow["overflows"]:
                fail(f"Horizontal overflow at 390px: document={overflow['docW']}px, viewport={overflow['vpW']}px")
            else:
                ok(f"No horizontal overflow (document={overflow['docW']}px, viewport={overflow['vpW']}px)")

    browser.close()

print()
if failures:
    print(f"FAIL: {len(failures)} check(s) failed:")
    for f in failures:
        print(f"  - {f}")
    sys.exit(1)
else:
    print("PASS: all detail page checks passed")
