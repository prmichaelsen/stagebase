#!/usr/bin/env python3
"""
Automated test: every visible form control on the StageBase home page must
have a computed font-size >= 16px. iOS Safari auto-zooms on focus if any
control is under 16px.

Run via reflection venv:
  /mnt/ext/reflection/.venv/bin/python -I tests/check-input-font-size.py [URL]

Default URL: https://stagebase.app
Exit code 0 = pass, 1 = failure.
"""
import sys
from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "https://stagebase.app"
SELECTORS = ["input", "textarea", "select"]

failures = []

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.goto(URL, wait_until="networkidle", timeout=30_000)

    for sel in SELECTORS:
        elements = page.query_selector_all(sel)
        for el in elements:
            if not el.is_visible():
                continue
            font_size = page.evaluate(
                "(el) => parseFloat(getComputedStyle(el).fontSize)", el
            )
            tag = el.evaluate("el => el.tagName.toLowerCase()")
            name = el.get_attribute("name") or el.get_attribute("aria-label") or "(unnamed)"
            if font_size < 16:
                failures.append(f"  {tag}[{name}]: {font_size}px < 16px")

    browser.close()

if failures:
    print(f"FAIL: {len(failures)} form control(s) under 16px on {URL}:")
    for f in failures:
        print(f)
    sys.exit(1)
else:
    print(f"PASS: all form controls >= 16px on {URL}")
