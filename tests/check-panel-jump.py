#!/usr/bin/env python3
"""
Regression test: desktop page column must not jump when navigating with
the chat panel docked.

The panel pre-paint script (NO_FLASH_SCRIPT in __root.tsx) sets --sb-panel-w
on <html> before CSS first paints, so #page-root already has the correct
padding-right at DOMContentLoaded. After React hydrates and ChatPanel's
useEffect runs, the value must stay the same (no shift of the page column).

What is tested:
  1. At DOMContentLoaded the column's left edge is recorded.
  2. After React fully hydrates (500ms post-load) the left edge is recorded
     again.
  3. They must agree within 1px.

Navigations tested (all plain <a href>, causing full page loads):
  - Direct load of event detail page
  - Browser Back (history.back()) to home
  - Direct load of home

Run via reflection venv:
  /mnt/ext/reflection/.venv/bin/python -I tests/check-panel-jump.py [BASE_URL]

Default: https://stagebase.app
Exit code 0 = pass, 1 = failure.
"""
import sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1].rstrip("/") if len(sys.argv) > 1 else "https://stagebase.app"
DESKTOP_W = 1440
DESKTOP_H = 900
TOLERANCE = 1  # px — anything >= 1px is a visible jump

failures: list[str] = []

# A known live event series used to get a stable detail URL for testing.
# This is the "Ugly Sweater Open Mic" series added 2026-12-11 and confirmed LIKELY.
KNOWN_SERIES_ID = "s_b9890061"

# Injected once per page at creation; runs on EVERY document load for this page.
# Resets the recorder and registers a DOMContentLoaded listener so we can read
# the column position at DCL time even after page.goto() has returned.
#
# Measures the .wrap element's left edge — this is what visually jumps when
# the panel pads out #page-root. At 1440px with the panel docked:
#   no panel yet  → .wrap max-width 1180px, centered → left ≈ 130px
#   panel at 380px → .wrap fills 1060px (< max-width), left ≈ 0px
# Those differ by ~130px. With the pre-paint fix both should be 0px.
MEASURE_SCRIPT = """
  window.__panelJumpRecorder = [];
  document.addEventListener('DOMContentLoaded', function() {
    var el = document.querySelector('.wrap');
    var left = el ? el.getBoundingClientRect().left : null;
    window.__panelJumpRecorder.push({label: 'dcl', left: left, missing: !el});
  });
"""


def assert_no_jump(page, label: str) -> None:
    """
    Reads the DOMContentLoaded measurement already recorded by the init
    script, waits 500ms for React to hydrate, then compares.
    Must be called immediately after page.goto(wait_until='domcontentloaded').
    """
    recorder = page.evaluate("() => window.__panelJumpRecorder || []")
    dcl_entry = next((r for r in recorder if r.get("label") == "dcl"), None)

    if dcl_entry is None:
        failures.append(f"  MISSING dcl record at {label}")
        return
    if dcl_entry.get("missing"):
        failures.append(f"  MISSING .wrap at dcl in {label}")
        return

    dcl_left: float = dcl_entry["left"]

    # Wait for React hydration + ChatPanel useEffect to settle
    page.wait_for_timeout(500)

    after_left = page.evaluate(
        "() => { var el = document.querySelector('.wrap'); "
        "return el ? el.getBoundingClientRect().left : null; }"
    )
    if after_left is None:
        failures.append(f"  MISSING .wrap after hydration in {label}")
        return

    diff = abs(dcl_left - after_left)
    if diff >= TOLERANCE:
        failures.append(
            f"  JUMP at {label}: "
            f"dcl={dcl_left:.1f}px → after-hydration={after_left:.1f}px "
            f"(diff={diff:.1f}px ≥ {TOLERANCE}px)"
        )
    else:
        print(
            f"  OK {label}: dcl={dcl_left:.1f}px  after={after_left:.1f}px  "
            f"diff={diff:.1f}px"
        )


def run_checks(base_url: str) -> None:
    detail_url = f"{base_url}/-/e/{KNOWN_SERIES_ID}"

    with sync_playwright() as p:
        browser = p.chromium.launch()

        # ── Test 1: direct load of event detail page ─────────────────────────
        print("=== Test 1: direct load of event detail page ===")
        page = browser.new_page(viewport={"width": DESKTOP_W, "height": DESKTOP_H})
        # add_init_script runs on every subsequent document load for this page.
        page.add_init_script(MEASURE_SCRIPT)
        # First, set localStorage (must be on the domain first).
        page.goto(base_url + "/", wait_until="domcontentloaded", timeout=30_000)
        page.evaluate(
            "() => { "
            "  localStorage.setItem('stagebase:panel-docked', 'true'); "
            "  localStorage.setItem('stagebase:panel-w', '380'); "
            "}"
        )
        # Navigate to detail — the init script fires fresh on the new document.
        page.goto(detail_url, wait_until="domcontentloaded", timeout=30_000)
        assert_no_jump(page, "detail-page-load")

        # ── Test 2: Back (detail → home) ────────────────────────────────────
        print("\n=== Test 2: Back (detail → home) ===")
        with page.expect_navigation(wait_until="domcontentloaded"):
            page.go_back()
        assert_no_jump(page, "back-to-home")
        page.close()

        # ── Test 3: direct load of home ──────────────────────────────────────
        print("\n=== Test 3: direct load of home ===")
        page3 = browser.new_page(viewport={"width": DESKTOP_W, "height": DESKTOP_H})
        page3.add_init_script(MEASURE_SCRIPT)
        page3.goto(base_url + "/", wait_until="domcontentloaded", timeout=30_000)
        page3.evaluate(
            "() => { "
            "  localStorage.setItem('stagebase:panel-docked', 'true'); "
            "  localStorage.setItem('stagebase:panel-w', '380'); "
            "}"
        )
        # Navigate again so the localStorage values are picked up by the pre-paint script
        page3.goto(base_url + "/", wait_until="domcontentloaded", timeout=30_000)
        assert_no_jump(page3, "home-load")
        page3.close()

        browser.close()


run_checks(BASE)

print()
if failures:
    print(f"FAIL: {len(failures)} panel-jump violation(s):")
    for f in failures:
        print(f)
    sys.exit(1)
else:
    print("PASS: page column stable across route changes with chat docked")
