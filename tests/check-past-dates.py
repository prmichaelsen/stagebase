"""
Playwright regression tests for past-date selection.

Verifies:
1. Past days in the month picker are selectable (not disabled)
2. The month picker allows navigating to past months via the prev button
3. /?date=YYYY-MM-DD with a past date loads without error and
   shows the date-appropriate empty message (no "yet" suffix)
"""

import sys
from datetime import date, timedelta
from playwright.sync_api import sync_playwright

BASE = "https://stagebase.app"
W, H = 390, 844


def run():
    errors = []

    with sync_playwright() as p:
        browser = p.chromium.launch()

        # ── Test 1 & 2: past days selectable in picker ───────────────────────
        page = browser.new_page(viewport={"width": W, "height": H})
        page.goto(BASE, wait_until="networkidle", timeout=30000)
        page.wait_for_selector(".strip", timeout=10000)

        # Open month picker
        page.click(".month-btn")
        page.wait_for_selector(".pick-sheet.open", timeout=5000)

        # We start on the month grid. Click the first month (current month).
        page.click(".mgrid button:first-child")
        page.wait_for_selector(".pick-cal", timeout=5000)

        # Navigate back to the previous month
        page.click("button[aria-label='Previous month']")

        # Find cells for the previous month and check none are disabled
        disabled_btns = page.query_selector_all(".cells button[disabled]")
        if disabled_btns:
            errors.append(
                f"Test 1 FAIL: {len(disabled_btns)} past day buttons are "
                "still disabled in the month picker"
            )

        # Find the first day button in the prev-month calendar
        first_day_btn = page.query_selector(".cells button:first-child")
        if not first_day_btn:
            errors.append("Test 1 FAIL: could not find any day button in prev month calendar")
        else:
            # Click it — should not throw
            try:
                first_day_btn.click()
                # Picker should close
                page.wait_for_selector(".pick-sheet.open", state="detached", timeout=3000)
            except Exception as e:
                errors.append(f"Test 1 FAIL: clicking past day raised error: {e}")

        page.close()

        # ── Test 3: /?date= past date URL ───────────────────────────────────
        page2 = browser.new_page(viewport={"width": W, "height": H})

        # Pick the 1st of the previous month as a known past date
        today = date.today()
        first_of_prev = (today.replace(day=1) - timedelta(days=1)).replace(day=1)
        past_date_str = first_of_prev.strftime("%Y-%m-%d")
        url = f"{BASE}/?date={past_date_str}"

        page2.goto(url, wait_until="networkidle", timeout=30000)
        page2.wait_for_selector(".strip, .empty-day", timeout=10000)

        # If the day has no events, the empty message should NOT contain "yet"
        empty_el = page2.query_selector(".empty-day")
        if empty_el:
            msg = empty_el.inner_text()
            if "yet" in msg:
                errors.append(
                    f"Test 3 FAIL: empty-day message for past date contains 'yet': {msg!r}"
                )
            # Also verify that "Missing a mic" and "Next:" prompts are absent
            if "Missing a mic" in msg:
                errors.append(
                    "Test 3 FAIL: past-date empty page shows 'Missing a mic' suggest link"
                )
            if "Next:" in msg:
                errors.append(
                    "Test 3 FAIL: past-date empty page shows 'Next:' forward link"
                )

        page2.close()
        browser.close()

    if errors:
        for e in errors:
            print(e, file=sys.stderr)
        sys.exit(1)

    print("All past-date tests passed.")


if __name__ == "__main__":
    run()
