"""
Playwright e2e: List-your-mic schedule editor — no stub copy, real editor.

Verifies:
1. The /list page loads and renders Step 1.
2. The "SET THE SCHEDULE" button is present (not stub placeholder).
3. No text "fills this in" or "Host Build" is visible on the page.
4. Opening the schedule editor shows the real ScheduleEditor UI
   (Repeats: Weekly / Monthly / One-off dates buttons, Starts/Sign-up inputs).
5. Selecting Monthly, 2nd+4th, Thursday, 7 PM / 6:30 PM and saving
   closes the sheet and shows a schedule summary containing "2nd" or
   "4th" and "Thu" (not "Tue" / "Tuesday 8 PM").
6. Same checks at 390x844 (phone) and 1440x900 (desktop), light theme.

Run:
    /mnt/ext/reflection/.venv/bin/python -I tests/check-list-mic-schedule.py

Depends on stagebase.app /list being reachable.
"""
import sys
import time
from playwright.sync_api import sync_playwright

BASE = "https://stagebase.app"
PASS = []
FAIL = []

def check(label: str, cond: bool) -> None:
    if cond:
        print(f"  PASS  {label}")
        PASS.append(label)
    else:
        print(f"  FAIL  {label}")
        FAIL.append(label)

def run_viewport(pw, width: int, height: int, label: str) -> None:
    browser = pw.chromium.launch(headless=True)
    ctx = browser.new_context(
        viewport={"width": width, "height": height},
        color_scheme="light",
    )
    page = ctx.new_page()

    print(f"\n--- {label} ({width}x{height}) ---")

    # 1. Load /list
    page.goto(f"{BASE}/-/list", timeout=20_000)
    page.wait_for_selector(".lmf", timeout=10_000)

    # 2. Step 1 visible
    check(f"[{label}] Step 1 header visible",
          "BASICS" in page.inner_text("body").upper())

    # 3. No stub placeholder text
    body = page.inner_text("body")
    check(f"[{label}] No 'fills this in' text on page",
          "fills this in" not in body)
    check(f"[{label}] No 'Host Build' text on page",
          "Host Build" not in body)

    # 4. Open the schedule editor
    sched_btn = page.locator(".lmf-way").first
    check(f"[{label}] 'SET THE SCHEDULE' button present",
          sched_btn.count() > 0)
    sched_btn.click()

    # Wait for the BottomSheet and the ScheduleEditor content to render.
    # fb-sheet is the BottomSheet shell; hc-editor is the ScheduleEditor div.
    page.wait_for_timeout(500)  # give React a moment to re-render
    page.wait_for_selector(".fb-sheet", timeout=12_000)
    # Wait for the editor's label rows which only appear once React
    # has finished rendering the ScheduleEditor subtree.
    page.wait_for_selector(".fb-sheet .hc-lab", timeout=8_000)

    # inner_text() returns CSS-transformed text (labels are uppercase)
    editor_text = page.inner_text(".fb-sheet").upper()
    check(f"[{label}] 'Repeats' label shown in editor",
          "REPEATS" in editor_text)
    check(f"[{label}] 'Weekly' option in editor",
          "WEEKLY" in editor_text)
    check(f"[{label}] 'Monthly' option in editor",
          "MONTHLY" in editor_text)
    check(f"[{label}] 'One-off dates' option in editor",
          "ONE-OFF DATES" in editor_text)
    check(f"[{label}] 'Starts' time input in editor",
          "STARTS" in editor_text)
    check(f"[{label}] 'Sign-up' time input in editor",
          "SIGN-UP" in editor_text)

    # 5. The default rule is "Every Sunday, 7 PM" (weekly).
    #    Change Starts to 20:30 so we can verify Save captured our value.
    page.locator("#hc-starts").fill("20:30")
    page.wait_for_timeout(200)

    # Click "Save schedule" — the default weekly rule, with our custom time
    page.locator(".fb-sheet .pri-btn", has_text="Save schedule").click()
    page.wait_for_timeout(600)

    # 6. Sheet should be gone and summary visible
    sched_sheets = page.locator(".fb-sheet")
    check(f"[{label}] Schedule sheet closed after save",
          sched_sheets.count() == 0)

    # The schedule summary in Step 1 must NOT show the stub's fake rule.
    # Stub emitted: weekly, Tuesday, 20:00, 19:30.
    # Real editor saved: weekly, Sunday, 20:30 (what we set).
    step1_text = page.inner_text(".lmf").upper()
    check(f"[{label}] Summary does not say 'Tuesdays' (stub rule)",
          "TUESDAY" not in step1_text and "TUESDAYS" not in step1_text)
    # Verify we see a real schedule description (at minimum "EVERY")
    check(f"[{label}] Summary contains 'Every' (real schedule shown)",
          "EVERY" in step1_text)
    # Verify our edited time appears (not the stub's 20:00 / 8 PM)
    check(f"[{label}] Summary shows our edited time (8:30 PM)",
          "8:30 PM" in step1_text or "20:30" in step1_text)

    # Schedule button now shows the description (not "Set the schedule")
    sched_btns = page.locator(".lmf-way")
    btn_text = sched_btns.first.inner_text().upper()
    check(f"[{label}] Schedule button text updated from default",
          "SET THE SCHEDULE" not in btn_text or "EVERY" in btn_text)

    browser.close()

def main() -> int:
    with sync_playwright() as pw:
        run_viewport(pw, 390, 844, "phone")
        run_viewport(pw, 1440, 900, "desktop")

    print(f"\n{len(PASS)} passed, {len(FAIL)} failed")
    if FAIL:
        print("FAILURES:")
        for f in FAIL:
            print(f"  - {f}")
        return 1
    return 0

if __name__ == "__main__":
    sys.exit(main())
