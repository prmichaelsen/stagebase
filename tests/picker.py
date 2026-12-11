"""
Playwright tests for stagebase.app infinite day strip + month picker.
Runs at 390px × 844px (iPhone 14 viewport).

Tests:
 1. Arrow tap moves 3 days
 2. Left arrow hidden at start, visible after scrolling right
 3. Month grid opens; picking a month shows the calendar
 4. Picking a day from the calendar selects it and lands in slot 2
 5. Back to today button works
 6. Escape closes the sheet
 7. No horizontal overflow at 390px
 8. 16px input rule (strip, search)
"""

import sys
from playwright.sync_api import sync_playwright

BASE = "https://stagebase.app"
W, H  = 390, 844


def run():
    errors = []

    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": W, "height": H})
        page.goto(BASE, wait_until="networkidle", timeout=30000)
        page.wait_for_selector(".strip", timeout=10000)

        # ── Helper: leftmost strip tile date ────────────────────────────────
        def leftmost_date():
            return page.evaluate("""() => {
                const strip = document.querySelector('.strip');
                const tileW = strip.firstElementChild?.offsetWidth ?? 0;
                if (!tileW) return null;
                const idx = Math.round(strip.scrollLeft / tileW);
                return strip.children[idx]?.getAttribute('aria-label') ?? null;
            }""")

        def strip_scroll_left():
            return page.evaluate("() => document.querySelector('.strip')?.scrollLeft ?? 0")

        def selected_date_idx():
            """Index of the [aria-pressed=true] tile in the strip."""
            return page.evaluate("""() => {
                const tiles = [...document.querySelectorAll('.strip .day')];
                return tiles.findIndex(t => t.getAttribute('aria-pressed') === 'true');
            }""")

        # ── Test 1: Arrow tap moves 3 days ──────────────────────────────────
        name = "Arrow tap moves 3 days"
        try:
            page.wait_for_selector(".arr-r", timeout=5000)
            tileW = page.evaluate("() => document.querySelector('.strip .day')?.offsetWidth ?? 0")
            before = strip_scroll_left()
            page.click(".arr-r")
            page.wait_for_timeout(600)  # wait for smooth scroll
            after = strip_scroll_left()
            delta = abs(after - before)
            expected = tileW * 3
            assert delta > 0 and abs(delta - expected) < tileW, \
                f"Expected ~{expected}px scroll, got {delta}px"
            print(f"Test 1: {name}\n  PASS: scrolled {delta:.0f}px (tile={tileW}px)")
        except Exception as e:
            errors.append(f"FAIL {name}: {e}")
            print(f"Test 1: {name}\n  FAIL: {e}")

        # ── Test 2: Left arrow hidden at start, visible after scrolling ──────
        name = "Left arrow hidden at start"
        try:
            page.reload(wait_until="networkidle")
            page.wait_for_selector(".strip", timeout=10000)
            has_arr_l_start = page.query_selector(".arr-l") is not None
            assert not has_arr_l_start, "Left arrow should not be visible at start"
            page.click(".arr-r")
            page.wait_for_timeout(600)
            page.click(".arr-r")
            page.wait_for_timeout(600)
            has_arr_l_now = page.query_selector(".arr-l") is not None
            assert has_arr_l_now, "Left arrow should appear after scrolling right"
            print(f"Test 2: {name}\n  PASS: hidden at start, visible after scroll")
        except Exception as e:
            errors.append(f"FAIL {name}: {e}")
            print(f"Test 2: {name}\n  FAIL: {e}")

        # ── Test 3: Month grid opens; picking a month shows calendar ─────────
        name = "Month grid opens and transitions to calendar"
        try:
            page.click(".month-btn")
            page.wait_for_selector(".pick-sheet.open", timeout=5000)
            # Should show the month grid
            assert page.query_selector(".mgrid") is not None, "Month grid not visible"
            # Tap the first month button
            page.click(".mgrid button:first-child")
            page.wait_for_selector(".pick-cal", timeout=3000)
            assert page.query_selector(".pick-cal") is not None, "Calendar not visible after month tap"
            assert page.query_selector(".mgrid") is None, "Month grid should be gone"
            print(f"Test 3: {name}\n  PASS: grid → calendar transition works")
        except Exception as e:
            errors.append(f"FAIL {name}: {e}")
            print(f"Test 3: {name}\n  FAIL: {e}")

        # ── Test 4: Picking a day selects it and lands in slot 2 ─────────────
        name = "Picking a day selects it and lands in slot 2"
        try:
            # Find an enabled day that is NOT today (so showTodayBtn will fire)
            day_btn = page.query_selector(".pick-cal .cells button:not([disabled]):not(.past):not(.tdy)")
            if not day_btn:
                raise AssertionError("No enabled non-today day found in calendar")
            day_label = day_btn.get_attribute("aria-label") or ""
            day_btn.click()
            # Sheet unmounts on selection — wait for animation, don't wait for re-appearance
            page.wait_for_timeout(600)
            # Confirm sheet is gone
            has_open = page.query_selector(".pick-sheet") is not None
            assert not has_open, "Picker sheet should unmount after day selection"
            # Selected tile should be at slot 2 (index 1 of visible tiles)
            page.wait_for_timeout(600)  # scroll animation
            sel_idx = selected_date_idx()
            tileW = page.evaluate("() => document.querySelector('.strip .day')?.offsetWidth ?? 0")
            scroll = strip_scroll_left()
            # Tile at slot 2 means: scroll ≈ (sel_idx - 1) * tileW
            expected_scroll = max(0, (sel_idx - 1)) * tileW
            diff = abs(scroll - expected_scroll)
            assert diff < tileW, f"Day should land near slot 2: scroll={scroll:.0f} expected={expected_scroll:.0f}"
            print(f"Test 4: {name}\n  PASS: '{day_label}' selected at idx={sel_idx}, slot≈2")
        except Exception as e:
            errors.append(f"FAIL {name}: {e}")
            print(f"Test 4: {name}\n  FAIL: {e}")

        # ── Test 5: Back to today works ───────────────────────────────────────
        name = "Back to today button"
        try:
            # Back to today should be visible (we jumped to a future date)
            page.wait_for_selector(".today-btn", timeout=3000)
            page.click(".today-btn")
            page.wait_for_timeout(600)
            scroll = strip_scroll_left()
            assert scroll < 10, f"Should scroll back to start, got scroll={scroll}"
            # today-btn should disappear once at today
            has_today_btn = page.query_selector(".today-btn") is not None
            assert not has_today_btn, "Back to today button should hide when at today"
            print(f"Test 5: {name}\n  PASS: scroll={scroll:.0f}px, today-btn hidden")
        except Exception as e:
            errors.append(f"FAIL {name}: {e}")
            print(f"Test 5: {name}\n  FAIL: {e}")

        # ── Test 6: Escape closes the picker sheet ────────────────────────────
        name = "Escape closes sheet"
        try:
            page.click(".month-btn")
            page.wait_for_selector(".pick-sheet.open", timeout=5000)
            page.keyboard.press("Escape")
            page.wait_for_timeout(400)
            is_closed = page.query_selector(".pick-sheet.open") is None
            assert is_closed, "Sheet should close on Escape"
            print(f"Test 6: {name}\n  PASS")
        except Exception as e:
            errors.append(f"FAIL {name}: {e}")
            print(f"Test 6: {name}\n  FAIL: {e}")

        # ── Test 7: No horizontal overflow at 390px ────────────────────────────
        name = "No horizontal overflow at 390px"
        try:
            overflow = page.evaluate("""() => {
                return document.body.scrollWidth > document.body.clientWidth;
            }""")
            assert not overflow, f"Page has horizontal overflow (scrollWidth={page.evaluate('() => document.body.scrollWidth')}px)"
            print(f"Test 7: {name}\n  PASS")
        except Exception as e:
            errors.append(f"FAIL {name}: {e}")
            print(f"Test 7: {name}\n  FAIL: {e}")

        # ── Test 8: 16px input rule (search) ──────────────────────────────────
        name = "Search input font-size >= 16px"
        try:
            fs = page.evaluate("""() => {
                const el = document.querySelector('input[type=search]');
                return el ? parseFloat(getComputedStyle(el).fontSize) : 0;
            }""")
            assert fs >= 16, f"Search input font-size is {fs}px (needs ≥ 16px)"
            print(f"Test 8: {name}\n  PASS: {fs}px")
        except Exception as e:
            errors.append(f"FAIL {name}: {e}")
            print(f"Test 8: {name}\n  FAIL: {e}")

        browser.close()

    print()
    if errors:
        print(f"{len(errors)} test(s) FAILED:")
        for err in errors:
            print(f"  {err}")
        sys.exit(1)
    else:
        print("All picker tests passed.")


if __name__ == "__main__":
    run()
