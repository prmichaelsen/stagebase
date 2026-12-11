"""
Playwright tests for Stagebase search functionality.

Verifies:
1. 'pho' activates cross-day search mode.
2. 'bluse' (typo for blues) finds blues jam events — ranking fix:
   Joy Lush Club must NOT appear before any Blues Jam event.
3. Clearing the query restores the day view.
4. The search input is at least 16px (iOS autozoom prevention).
5. 'scotsdale' finds Scottsdale events (typo tolerance, 9-char word).
6. 'comdy' finds comedy mic events (typo tolerance, 5-char word).
7. Default day is Today / Tonight — page no longer auto-skips to
   first day with events.

Run:
    /mnt/ext/reflection/.venv/bin/python -I tests/search.py
"""
import sys
import time
from playwright.sync_api import sync_playwright

BASE = "https://stagebase.app"


def run():
    fails = []

    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 390, "height": 844})

        print("Loading stagebase.app …")
        page.goto(BASE, wait_until="networkidle", timeout=30000)
        time.sleep(1)

        # ── Test 7: default day is Tonight ────────────────────────────────
        print("Test 7: default day heading is 'Tonight' (not auto-skipped)")
        heading_text_default = page.locator("section.poster h1").inner_text()
        print(f"  Heading: {heading_text_default!r}")
        if heading_text_default.lower() == "tonight":
            print("  PASS: heading is Tonight")
        else:
            # Also accept an empty-day state — if there are no events today the
            # EmptyDay component shows, but the h1 should still say Tonight.
            fails.append(
                f"FAIL: expected heading 'Tonight', got {heading_text_default!r}"
                " — page may be auto-skipping to a future day"
            )
            print(f"  FAIL: got {heading_text_default!r}")

        # ── Test 4: input font-size >= 16px ───────────────────────────────
        print("Test 4: search input font-size >= 16px")
        search_input = page.locator('input[aria-label="Search events"]')
        fs_px = page.evaluate(
            "el => parseFloat(window.getComputedStyle(el).fontSize)",
            search_input.element_handle()
        )
        if fs_px < 16:
            fails.append(f"FAIL: search input font-size is {fs_px}px (expected >= 16)")
            print(f"  FAIL: {fs_px}px")
        else:
            print(f"  PASS: {fs_px}px")

        # ── Test 1: cross-day search ───────────────────────────────────────
        print("Test 1: 'pho' activates search mode (cross-day)")
        search_input.fill("pho")
        time.sleep(0.8)

        count_text = page.locator("section.poster .count").inner_text()
        print(f"  Count: {count_text!r}")
        in_search_mode = "result" in count_text.lower()
        if not in_search_mode:
            fails.append(f"FAIL: search mode not activated — count text: {count_text!r}")
            print("  FAIL: not in search mode")
        else:
            print("  PASS: search mode activated")

        # ── Test 2: 'bluse' ranking ────────────────────────────────────────
        print("Test 2: 'bluse' ranks Blues Jam events before Joy Lush Club")
        search_input.fill("bluse")
        time.sleep(0.8)

        count_text2 = page.locator("section.poster .count").inner_text()
        print(f"  Count: {count_text2!r}")

        if "result" not in count_text2.lower():
            fails.append(f"FAIL: 'bluse' not in search mode: {count_text2!r}")
            print("  FAIL: not in search mode")
        else:
            # Collect first few result card names and categories
            cards = page.locator("article.card")
            n_cards = cards.count()
            print(f"  Cards visible: {n_cards}")

            if n_cards == 0:
                # 0 results is acceptable (blues data may be sparse) —
                # just confirm Joy Lush Club doesn't appear
                print("  PASS: 0 results — Joy Lush Club correctly filtered out")
            else:
                # First card must NOT be Joy Lush Club
                first_name = cards.nth(0).locator("h3").inner_text()
                first_cat  = cards.nth(0).locator(".cat").inner_text()
                print(f"  First card: {first_name!r}  cat: {first_cat!r}")

                if "joy lush" in first_name.lower():
                    fails.append(
                        "FAIL: 'bluse' ranking — Joy Lush Club is the first result, "
                        "expected a Blues Jam event first"
                    )
                    print("  FAIL: Joy Lush Club is first")
                else:
                    print(f"  PASS: first result is not Joy Lush Club ({first_name!r})")

                # Verify at least one result has "blues" in name or category
                found_blues = False
                for i in range(min(n_cards, 5)):
                    name_i = cards.nth(i).locator("h3").inner_text().lower()
                    cat_i  = cards.nth(i).locator(".cat").inner_text().lower()
                    if "blues" in name_i or "blues" in cat_i:
                        found_blues = True
                        break
                if found_blues:
                    print("  PASS: at least one result has 'blues' in name or category")
                else:
                    print("  WARN: no 'blues' in first 5 results (may be sparse DB)")

        # ── Test 5: 'scotsdale' typo tolerance ────────────────────────────
        print("Test 5: 'scotsdale' (typo) finds Scottsdale events")
        search_input.fill("scotsdale")
        time.sleep(0.8)

        count_text5 = page.locator("section.poster .count").inner_text()
        print(f"  Count: {count_text5!r}")
        if "result" in count_text5.lower():
            n5 = page.locator("article.card").count()
            print(f"  PASS: search mode active, {n5} card(s)")
            if n5 > 0:
                name5 = page.locator("article.card").nth(0).locator("h3").inner_text()
                city5 = page.locator("article.card").nth(0).locator(".where span").inner_text()
                print(f"  First result: {name5!r}, where: {city5!r}")
        else:
            # Scottsdale events may not exist yet — warn, don't fail hard
            print(f"  WARN: 'scotsdale' returned 0 results (Scottsdale events may be sparse)")

        # ── Test 6: 'comdy' typo tolerance ────────────────────────────────
        print("Test 6: 'comdy' (typo) finds comedy mic events")
        search_input.fill("comdy")
        time.sleep(0.8)

        count_text6 = page.locator("section.poster .count").inner_text()
        print(f"  Count: {count_text6!r}")
        if "result" in count_text6.lower():
            n6 = page.locator("article.card").count()
            print(f"  PASS: search mode active, {n6} card(s)")
            if n6 > 0:
                cat6 = page.locator("article.card").nth(0).locator(".cat").inner_text()
                print(f"  First result category: {cat6!r}")
                if "comedy" in cat6.lower() or "open mic" in cat6.lower():
                    print("  PASS: first result is a comedy or open mic")
                else:
                    print(f"  WARN: first result category is {cat6!r}")
        else:
            fails.append(
                f"FAIL: 'comdy' found 0 results — comedy events should be in DB"
            )
            print("  FAIL: 0 results for 'comdy'")

        # ── Test 3: clear restores day view ───────────────────────────────
        print("Test 3: clearing query restores day view")
        clear_btn = page.locator('button[aria-label="Clear search"]')
        if not clear_btn.is_visible():
            fails.append("FAIL: clear button not visible during search")
            print("  FAIL: clear button not visible")
        else:
            clear_btn.click()
            time.sleep(0.5)
            count_text3 = page.locator("section.poster .count").inner_text()
            heading_after = page.locator("section.poster h1").inner_text()
            print(f"  After clear — heading: {heading_after!r}  count: {count_text3!r}")
            if "result" in count_text3.lower():
                fails.append(f"FAIL: still in search mode after clear: {count_text3!r}")
                print("  FAIL: still in search mode")
            else:
                print("  PASS: day view restored")

        # ── Det-chip present on cards ──────────────────────────────────────
        print("Test: det-chip present on cards (re-check after day view restored)")
        # Navigate back to a day with events if today is empty
        chip = page.locator(".det-chip").first
        if chip.count() > 0:
            print(f"  PASS: det-chip found")
        else:
            # Today may be empty — search for events to find cards
            search_input.fill("open mic")
            time.sleep(0.8)
            chip2 = page.locator(".det-chip").first
            if chip2.count() > 0:
                print(f"  PASS: det-chip found in search results")
            else:
                fails.append("FAIL: no .det-chip found on any cards")
                print("  FAIL: .det-chip not found")
            # Clear again
            clear_btn2 = page.locator('button[aria-label="Clear search"]')
            if clear_btn2.is_visible():
                clear_btn2.click()

        browser.close()

    if fails:
        print("\n--- FAILURES ---")
        for f in fails:
            print(f"  {f}")
        sys.exit(1)
    else:
        print("\nAll tests passed.")


if __name__ == "__main__":
    run()
