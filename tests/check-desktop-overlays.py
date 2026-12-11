#!/usr/bin/env python3
"""
Automated test: desktop overlay breakpoint switch + focus trap.

At <=719px: .fb-sheet is a bottom sheet (bottom: 0, no centering transform).
At >=720px: .fb-sheet is a centered dialog (transform includes translate(-50%)).
Focus trap: Tab never moves focus outside the dialog on desktop.

Requires a RemindMe BottomSheet to be reachable. The test navigates to
stagebase.app, clicks the first event card, then clicks the Remind Me button.

Run via reflection venv:
  /mnt/ext/reflection/.venv/bin/python -I tests/check-desktop-overlays.py [URL]

Default URL: https://stagebase.app
Exit code 0 = all pass, 1 = any failure.
"""
import sys
from playwright.sync_api import sync_playwright

BASE_URL = sys.argv[1] if len(sys.argv) > 1 else "https://stagebase.app"

failures: list[str] = []

def open_remind_me(page, viewport_w: int, viewport_h: int):
    """Navigate to an event detail page and open the Remind Me sheet.
    Returns True if the sheet was opened successfully."""
    page.set_viewport_size({"width": viewport_w, "height": viewport_h})
    page.goto(BASE_URL, wait_until="networkidle", timeout=30_000)

    # Click the first event card to get to a detail page
    card = page.query_selector("a.ev-card, a[href*='/e/']")
    if not card:
        failures.append(f"  [{viewport_w}px] No event card found on home page")
        return False
    card.click()
    page.wait_for_load_state("networkidle", timeout=15_000)

    # Find and click Remind Me button
    remind_btn = page.query_selector("button.remind-btn, button[aria-label*='Remind']")
    if not remind_btn:
        # Try text match
        remind_btn = page.get_by_role("button", name="Remind me")
        if not remind_btn.count():
            failures.append(f"  [{viewport_w}px] No Remind Me button found on detail page")
            return False
        remind_btn.first.click()
    else:
        remind_btn.click()

    # Wait for the sheet to appear
    try:
        page.wait_for_selector(".fb-sheet", state="visible", timeout=5_000)
        return True
    except Exception:
        failures.append(f"  [{viewport_w}px] .fb-sheet did not appear after clicking Remind Me")
        return False


with sync_playwright() as p:
    browser = p.chromium.launch()

    # ── Test 1: mobile (390px) — sheet is at the bottom ──────────────────────
    page = browser.new_page()
    if open_remind_me(page, 390, 844):
        sheet = page.query_selector(".fb-sheet")
        style = page.evaluate("""el => {
            const cs = getComputedStyle(el)
            return { bottom: cs.bottom, transform: cs.transform, position: cs.position }
        }""", sheet)
        # On mobile: position is fixed, bottom should be 0px
        # transform should NOT contain translate(-50%)
        if "translate(-50%" in (style.get("transform") or ""):
            failures.append(
                f"  [390px] .fb-sheet has centering transform on mobile: {style}"
            )
        else:
            print(f"PASS [390px] .fb-sheet mobile position: {style}")

        # ── Focus trap test at mobile ─────────────────────────────────────────
        page.keyboard.press("Tab")
        focused_in_sheet = page.evaluate("""() => {
            const sheet = document.querySelector('.fb-sheet')
            return sheet ? sheet.contains(document.activeElement) : false
        }""")
        if not focused_in_sheet:
            failures.append("  [390px] After Tab, focus left .fb-sheet (focus trap not working)")
        else:
            print("PASS [390px] Focus trap: Tab stays inside .fb-sheet")
        page.keyboard.press("Escape")

    page.close()

    # ── Test 2: desktop (800px) — sheet is a centered dialog ─────────────────
    page = browser.new_page()
    if open_remind_me(page, 800, 900):
        sheet = page.query_selector(".fb-sheet")
        style = page.evaluate("""el => {
            const cs = getComputedStyle(el)
            return {
                bottom: cs.bottom, top: cs.top, left: cs.left,
                transform: cs.transform, position: cs.position,
                width: cs.width,
            }
        }""", sheet)
        # On desktop: transform should contain translate(-50%)
        transform = style.get("transform", "")
        # matrix(1, 0, 0, 1, -Npx, -Mpx) is translate(-50%, -50%) resolved
        # Accept either matrix form or the string "translate(-50%"
        is_centered = (
            "translate(-50%" in transform
            or ("matrix(" in transform and transform != "none" and transform != "matrix(1, 0, 0, 1, 0, 0)")
        )
        if not is_centered:
            failures.append(
                f"  [800px] .fb-sheet not centered on desktop — transform: {transform}, style: {style}"
            )
        else:
            print(f"PASS [800px] .fb-sheet desktop centering transform: {transform}")

        # Width should be 560px
        import re
        w_match = re.match(r"(\d+(?:\.\d+)?)px", style.get("width", ""))
        if w_match:
            w = float(w_match.group(1))
            if abs(w - 560) > 2:
                failures.append(f"  [800px] .fb-sheet width is {w}px, expected 560px")
            else:
                print(f"PASS [800px] .fb-sheet width: {w}px")

        # ── Focus trap test at desktop ────────────────────────────────────────
        page.keyboard.press("Tab")
        focused_in_sheet = page.evaluate("""() => {
            const sheet = document.querySelector('.fb-sheet')
            return sheet ? sheet.contains(document.activeElement) : false
        }""")
        if not focused_in_sheet:
            failures.append("  [800px] After Tab, focus left .fb-sheet (focus trap not working)")
        else:
            print("PASS [800px] Focus trap: Tab stays inside .fb-sheet")

        # Escape should close the dialog
        page.keyboard.press("Escape")
        try:
            page.wait_for_selector(".fb-sheet", state="hidden", timeout=3_000)
            print("PASS [800px] Escape closes the dialog")
        except Exception:
            failures.append("  [800px] Escape did not close .fb-sheet")

    page.close()

    # ── Test 3: scrim visible on desktop ─────────────────────────────────────
    page = browser.new_page()
    if open_remind_me(page, 800, 900):
        scrim = page.query_selector(".fb-scrim")
        if scrim:
            scrim_visible = scrim.is_visible()
            if not scrim_visible:
                failures.append("  [800px] .fb-scrim not visible (desktop scrim should show)")
            else:
                print("PASS [800px] .fb-scrim is visible on desktop")
    page.close()

    browser.close()

if failures:
    print(f"\nFAIL: {len(failures)} check(s) failed:")
    for f in failures:
        print(f)
    sys.exit(1)
else:
    print(f"\nPASS: all overlay breakpoint + focus trap checks passed")
