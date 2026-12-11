#!/usr/bin/env python3
"""
Submit one test correction and one test suggestion through the live forms.
Turnstile must be in invisible mode (auto-generates token).

Run via reflection venv:
  /mnt/ext/reflection/.venv/bin/python -I tests/submit-test-feedback.py [URL]

Default URL: https://stagebase.app
Exit code 0 = both sent states shown, 1 = failure.
"""
import sys, time
from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "https://stagebase.app"

failures = []


with sync_playwright() as p:
    browser = p.chromium.launch()

    # ── Correction: "Something wrong?" on a detail page ─────────────────
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.goto(f"{URL}/e/s_valleybar_su", wait_until="networkidle", timeout=30_000)

    btn = page.query_selector(".det-report")
    if not btn:
        failures.append("[correction] .det-report button not found")
    else:
        btn.click()
        page.wait_for_selector(".fb-sheet", timeout=5_000)

        # Click the first reason chip (Day or time)
        chip = page.query_selector(".fb-chip")
        if chip:
            chip.click()

        # Wait for Turnstile invisible token (up to 8s)
        page.wait_for_timeout(8_000)

        # Click Send report
        send = page.query_selector(".fb-send")
        if send:
            send.click()
        else:
            failures.append("[correction] .fb-send button not found")

        # Wait for sent state
        try:
            page.wait_for_selector(".fb-done", timeout=10_000)
            print("PASS: correction form sent state shown")
        except Exception:
            # Check for error
            err = page.query_selector(".fb-err")
            err_txt = err.inner_text() if err else "(no error element)"
            failures.append(f"[correction] sent state not shown; err: {err_txt}")

    page.close()

    # ── Suggestion: "Know one?" on home with future date ────────────────
    page2 = browser.new_page(viewport={"width": 390, "height": 844})
    page2.goto(f"{URL}/?date=2030-01-01", wait_until="networkidle", timeout=30_000)

    suggest_btn = page2.query_selector(".empty-day-suggest")
    if not suggest_btn:
        failures.append("[suggestion] .empty-day-suggest button not found")
    else:
        suggest_btn.click()
        page2.wait_for_selector(".fb-sheet", timeout=5_000)

        # Fill name/venue
        name_input = page2.query_selector("input.fb-input")
        if name_input:
            name_input.fill("Test blues jam (automated test)")

        # Wait for Turnstile invisible token (up to 8s)
        page2.wait_for_timeout(8_000)

        # Click Send
        send2 = page2.query_selector(".fb-send")
        if send2:
            send2.click()
        else:
            failures.append("[suggestion] .fb-send button not found")

        try:
            page2.wait_for_selector(".fb-done", timeout=10_000)
            print("PASS: suggestion form sent state shown")
        except Exception:
            err2 = page2.query_selector(".fb-err")
            err_txt2 = err2.inner_text() if err2 else "(no error element)"
            failures.append(f"[suggestion] sent state not shown; err: {err_txt2}")

    page2.close()
    browser.close()

if failures:
    print(f"FAIL ({len(failures)}):")
    for f in failures:
        print(f"  {f}")
    sys.exit(1)
else:
    print("PASS: both test submissions succeeded")
