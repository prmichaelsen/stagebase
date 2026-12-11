#!/usr/bin/env python3
"""
Automated test: Details chip right-alignment.

The .det-chip must sit at the right edge of the .src-line row whether or not
a .src-label (source line) is present. When there is no source (unverified
cards), the chip is the only child of .src-line and must still be flush right.

Tests:
  1. Cards with a source label — chip is right-aligned
  2. Cards without a source label (unverified) — chip is still right-aligned

Alignment means: chip.right ≈ src-line.right (within 2px tolerance).

Run via reflection venv:
  /mnt/ext/reflection/.venv/bin/python -I tests/check-det-chip-alignment.py [BASE_URL]

Default URL: https://stagebase.app
Exit code 0 = pass, 1 = failure.
"""
import sys
from playwright.sync_api import sync_playwright

BASE_URL = sys.argv[1].rstrip('/') if len(sys.argv) > 1 else "https://stagebase.app"
# Date with unverified cards (no source line)
TEST_DATE = "2026-12-13"

failures = []


def fail(msg: str) -> None:
    failures.append(msg)
    print(f"  FAIL: {msg}")


def ok(msg: str) -> None:
    print(f"  PASS: {msg}")


TOLERANCE_PX = 2  # allow up to 2px off due to rounding


def check_chip_alignment(page, label: str) -> None:
    """
    For every visible .src-line on the page, assert the .det-chip's right edge
    matches the .src-line's right edge within tolerance.
    """
    src_lines = page.query_selector_all(".src-line")
    if not src_lines:
        print(f"  SKIP: [{label}] No .src-line elements found — no events on this date")
        return

    checked = 0
    for src_line in src_lines:
        chip = src_line.query_selector(".det-chip")
        if not chip:
            # src-line exists but has no chip — not our concern, skip
            continue

        line_box = src_line.bounding_box()
        chip_box = chip.bounding_box()
        if not line_box or not chip_box:
            continue  # element not in view

        line_right = line_box["x"] + line_box["width"]
        chip_right = chip_box["x"] + chip_box["width"]
        diff = abs(chip_right - line_right)

        if diff > TOLERANCE_PX:
            has_label = src_line.query_selector(".src-label") is not None
            src_ctx = "with source label" if has_label else "WITHOUT source label"
            fail(
                f"[{label}] .det-chip not flush right ({src_ctx}): "
                f"chip.right={chip_right:.1f} src-line.right={line_right:.1f} "
                f"diff={diff:.1f}px (tolerance {TOLERANCE_PX}px)"
            )
        else:
            checked += 1

    if checked > 0:
        ok(f"[{label}] {checked} det-chip(s) flush right (within {TOLERANCE_PX}px)")
    elif not failures:
        # No chips checked and no failures — maybe no events on this date
        print(f"  SKIP: [{label}] No visible .det-chip found — no events on this date?")


with sync_playwright() as p:
    browser = p.chromium.launch()

    # ── Light theme ───────────────────────────────────────────────────────────
    print(f"\n[1] Light theme — cards with source, date={TEST_DATE}")
    page_light = browser.new_page(viewport={"width": 390, "height": 844})
    page_light.goto(
        f"{BASE_URL}/?date={TEST_DATE}",
        wait_until="networkidle",
        timeout=30_000,
    )
    check_chip_alignment(page_light, "light/with-source")

    # Navigate to default date to pick up cards with source lines too
    print(f"\n[2] Light theme — default date (mix of verified + unverified)")
    page_light.goto(BASE_URL, wait_until="networkidle", timeout=30_000)
    check_chip_alignment(page_light, "light/default-date")
    page_light.close()

    # ── Dark theme ────────────────────────────────────────────────────────────
    print(f"\n[3] Dark theme — date={TEST_DATE}")
    page_dark = browser.new_page(
        viewport={"width": 390, "height": 844},
        color_scheme="dark",
    )
    page_dark.goto(
        f"{BASE_URL}/?date={TEST_DATE}",
        wait_until="networkidle",
        timeout=30_000,
    )
    check_chip_alignment(page_dark, "dark/without-source")
    page_dark.close()

    browser.close()

print()
if failures:
    print(f"FAIL: {len(failures)} alignment check(s) failed:")
    for f in failures:
        print(f"  - {f}")
    sys.exit(1)
else:
    print("PASS: all det-chip alignment checks passed")
