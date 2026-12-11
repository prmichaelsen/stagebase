#!/usr/bin/env python3
"""
Regression test: feedback form inputs >= 16px.
Opens the "Something wrong?" and "Know one?" sheets on stagebase.app
and checks that every visible form control is >= 16px.

Run via reflection venv:
  /mnt/ext/reflection/.venv/bin/python -I tests/check-feedback-inputs.py [URL]

Default URL: https://stagebase.app
Exit code 0 = pass, 1 = failure.
"""
import sys
from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "https://stagebase.app"
SELECTORS = ["input", "textarea", "select"]

failures = []

def check_inputs(page, label: str) -> None:
    for sel in SELECTORS:
        for el in page.query_selector_all(sel):
            if not el.is_visible():
                continue
            font_size = page.evaluate(
                "(el) => parseFloat(getComputedStyle(el).fontSize)", el
            )
            name = (
                el.get_attribute("name")
                or el.get_attribute("aria-label")
                or el.get_attribute("placeholder")
                or "(unnamed)"
            )
            if font_size < 16:
                failures.append(f"  [{label}] {sel}[{name}]: {font_size}px < 16px")

with sync_playwright() as p:
    browser = p.chromium.launch()

    # ── Correction sheet on event detail ────────────────────────────────
    # Navigate to any detail page (first series in the listing)
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.goto(URL, wait_until="networkidle", timeout=30_000)

    # Click first event card to get to a detail page
    first_link = page.query_selector(".card")
    if first_link:
        first_link.click()
        page.wait_for_load_state("networkidle", timeout=10_000)

        # Click "Something wrong? Tell us" button to open sheet
        btn = page.query_selector(".det-report")
        if btn:
            btn.click()
            page.wait_for_selector(".fb-sheet", timeout=5_000)
            check_inputs(page, "correction-sheet")
        else:
            failures.append("  [correction-sheet] .det-report button not found on detail page")
    else:
        failures.append("  [correction-sheet] no .card found on home page")

    page.close()

    # ── Suggestion sheet on home (need a day with no events) ────────────
    # Navigate to a date far in the future (likely no events)
    page2 = browser.new_page(viewport={"width": 390, "height": 844})
    page2.goto(f"{URL}/?date=2030-01-01", wait_until="networkidle", timeout=30_000)

    suggest_btn = page2.query_selector(".empty-day-suggest")
    if suggest_btn:
        suggest_btn.click()
        page2.wait_for_selector(".fb-sheet", timeout=5_000)
        check_inputs(page2, "suggestion-sheet")
    else:
        failures.append("  [suggestion-sheet] .empty-day-suggest button not found")

    page2.close()
    browser.close()

if failures:
    print(f"FAIL: {len(failures)} input(s) under 16px in feedback forms on {URL}:")
    for f in failures:
        print(f)
    sys.exit(1)
else:
    print(f"PASS: all feedback form inputs >= 16px on {URL}")
