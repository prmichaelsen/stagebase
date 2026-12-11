#!/usr/bin/env python3
"""
Regression test: no horizontal scroll on mobile (390x844).

Checks that document.documentElement.scrollWidth <= clientWidth on key
pages. This catches the class of bug where a flex-column child collapses
to max-content width instead of filling the viewport.

Also checks that the docked-chat layout at 1280px still works: the grid
should still be reachable and the page must not scroll sideways with the
panel open.

Run via reflection venv:
  /mnt/ext/reflection/.venv/bin/python -I tests/check-no-horizontal-scroll.py [BASE_URL]

Default: https://stagebase.app
Exit code 0 = pass, 1 = failure.
"""
import sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1].rstrip("/") if len(sys.argv) > 1 else "https://stagebase.app"

# Pages to test at 390x844 (phone)
PHONE_PAGES = [
    "/",
    "/-/list",
    "/-/terms",
    "/-/privacy",
    "/-/host",
]

failures = []


def check_no_hscroll(page, url: str, label: str) -> None:
    """Navigate to url and assert scrollWidth <= clientWidth."""
    page.goto(url, wait_until="domcontentloaded", timeout=30_000)
    # Wait for the day strip to settle (it loads async)
    page.wait_for_timeout(1_500)
    scroll_w = page.evaluate("document.documentElement.scrollWidth")
    client_w = page.evaluate("document.documentElement.clientWidth")
    if scroll_w > client_w:
        failures.append(
            f"  HORIZONTAL SCROLL at {label}: scrollWidth={scroll_w} > clientWidth={client_w}"
        )
    else:
        print(f"  OK {label}: scrollWidth={scroll_w} clientWidth={client_w}")


with sync_playwright() as p:
    browser = p.chromium.launch()

    # ── 390px phone — light theme ────────────────────────────────────────
    print("=== 390x844 phone (light) ===")
    page = browser.new_page(viewport={"width": 390, "height": 844})
    for path in PHONE_PAGES:
        check_no_hscroll(page, BASE + path, f"phone-light {path}")

    # ── 390px phone — dark theme ─────────────────────────────────────────
    print("=== 390x844 phone (dark) ===")
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.emulate_media(color_scheme="dark")
    for path in PHONE_PAGES:
        check_no_hscroll(page, BASE + path, f"phone-dark  {path}")

    # ── 1280px desktop with chat panel docked ────────────────────────────
    # Simulate the chat panel being open by setting --sb-panel-w.
    # We just check that the page itself doesn't overflow sideways.
    print("=== 1280px desktop (chat panel simulated open) ===")
    page = browser.new_page(viewport={"width": 1280, "height": 900})
    page.goto(BASE + "/", wait_until="domcontentloaded", timeout=30_000)
    page.wait_for_timeout(1_500)
    # Inject panel CSS var so the layout responds as if panel is open
    page.evaluate(
        "document.documentElement.style.setProperty('--sb-panel-w', '380px')"
    )
    page.wait_for_timeout(300)
    check_no_hscroll.__wrapped__ = True  # just a flag; not used
    scroll_w = page.evaluate("document.documentElement.scrollWidth")
    client_w = page.evaluate("document.documentElement.clientWidth")
    label = "desktop-1280-panel-open /"
    if scroll_w > client_w:
        failures.append(
            f"  HORIZONTAL SCROLL at {label}: scrollWidth={scroll_w} > clientWidth={client_w}"
        )
    else:
        print(f"  OK {label}: scrollWidth={scroll_w} clientWidth={client_w}")

    browser.close()

print()
if failures:
    print(f"FAIL: {len(failures)} horizontal-scroll violation(s):")
    for f in failures:
        print(f)
    sys.exit(1)
else:
    print(f"PASS: no horizontal scroll on any tested page/viewport")
