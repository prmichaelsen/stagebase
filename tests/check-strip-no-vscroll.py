#!/usr/bin/env python3
"""
Regression test: day strip and category chip row scroll sideways only.

Checks that:
  - .strip scrollHeight == clientHeight  (no vertical overflow)
  - .cats  scrollHeight == clientHeight  (no vertical overflow)
  - setting scrollTop on either row leaves it at 0

A vertical drag on the strip or chip row must scroll the page, not the
row itself.

Run via reflection venv:
  /mnt/ext/reflection/.venv/bin/python -I tests/check-strip-no-vscroll.py [BASE_URL]

Default: https://stagebase.app
Exit code 0 = pass, 1 = failure.
"""
import sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1].rstrip("/") if len(sys.argv) > 1 else "https://stagebase.app"

failures = []


def check_no_vscroll(page, label: str) -> None:
    """
    Navigate to / and assert that .strip and .cats have no vertical
    scrollable overflow, in both light and dark themes.
    """
    page.goto(BASE + "/", wait_until="domcontentloaded", timeout=30_000)
    # Wait for the day strip to settle (renders async)
    page.wait_for_timeout(1_500)

    for sel, name in [(".strip", "day-strip"), (".cats", "chip-row")]:
        # scrollHeight vs clientHeight
        result = page.evaluate(
            f"""() => {{
              const el = document.querySelector('{sel}');
              if (!el) return {{ missing: true }};
              const sh = el.scrollHeight;
              const ch = el.clientHeight;
              // Try setting scrollTop and see if it sticks
              el.scrollTop = 50;
              const st = el.scrollTop;
              el.scrollTop = 0;
              return {{ scrollHeight: sh, clientHeight: ch, scrollTopAfterSet: st }};
            }}"""
        )
        if result.get("missing"):
            failures.append(f"  MISSING element {sel} at {label}")
            continue

        sh = result["scrollHeight"]
        ch = result["clientHeight"]
        st = result["scrollTopAfterSet"]

        if sh != ch:
            failures.append(
                f"  VSCROLL {name} at {label}: "
                f"scrollHeight={sh} != clientHeight={ch}"
            )
        else:
            print(f"  OK {name} at {label}: scrollHeight={sh} clientHeight={ch}")

        if st != 0:
            failures.append(
                f"  STICKY-SCROLLTOP {name} at {label}: "
                f"scrollTop={st} after setting to 50 (should be 0)"
            )
        else:
            print(f"  OK {name} at {label}: scrollTop stays 0")


with sync_playwright() as p:
    browser = p.chromium.launch()

    print("=== 390x844 phone (light) ===")
    page = browser.new_page(viewport={"width": 390, "height": 844})
    check_no_vscroll(page, "phone-light /")

    print("=== 390x844 phone (dark) ===")
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.emulate_media(color_scheme="dark")
    check_no_vscroll(page, "phone-dark /")

    browser.close()

print()
if failures:
    print(f"FAIL: {len(failures)} vertical-scroll violation(s):")
    for f in failures:
        print(f)
    sys.exit(1)
else:
    print("PASS: strip and chip row have no vertical scroll")
