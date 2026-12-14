#!/usr/bin/env python3
"""
E2E test: full "List your mic" submission flow (Steps 1 → 2 → 3 → Done).

Walks the complete 3-step host submission form at /-/list:
  Step 1: Basics — name, venue, category, schedule
  Step 2: Details — form mode (no required fields; click Next)
  Step 3: Contact — name and email required; click "Finish sign-up"
  Done: "Listing submitted" state shown

NOTE: This test submits a real pending record to the live DB
(status='pending', never shows publicly). The test email
e2e-test@stagebase-test.invalid is used each run so the host row
upserts rather than accumulates.

Run via reflection venv:
  /mnt/ext/reflection/.venv/bin/python -I tests/e2e-list-mic-full.py [URL]

Default URL: https://stagebase.app
Exit 0 = pass, 1 = failure.
"""
import sys
import time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1].rstrip('/') if len(sys.argv) > 1 else "https://stagebase.app"

PASS = []
FAIL = []


def ok(msg: str) -> None:
    print(f"  PASS  {msg}")
    PASS.append(msg)


def fail(msg: str) -> None:
    print(f"  FAIL  {msg}")
    FAIL.append(msg)


def run_viewport(pw, width: int, height: int, label: str) -> None:
    browser = pw.chromium.launch(headless=True)
    ctx = browser.new_context(
        viewport={"width": width, "height": height},
        color_scheme="light",
    )
    page = ctx.new_page()
    print(f"\n--- {label} ({width}x{height}) ---")

    # ── Load /-/list ──────────────────────────────────────────────────────────
    print("[Step 0] Loading /-/list ...")
    page.goto(f"{BASE}/-/list", timeout=20_000)
    page.wait_for_selector(".lmf", timeout=10_000)

    # .lmf container was already verified by wait_for_selector above
    lmf_count = page.locator(".lmf").count()
    if lmf_count > 0:
        ok(f"[{label}] /list loaded with .lmf container")
    else:
        fail(f"[{label}] .lmf container missing")

    breadcrumb = page.locator(".lmf-breadcrumb")
    if breadcrumb.count() > 0 and "step 1" in breadcrumb.inner_text().lower():
        ok(f"[{label}] Step 1 breadcrumb present")
    else:
        fail(f"[{label}] Step 1 breadcrumb missing (got: {breadcrumb.inner_text() if breadcrumb.count() > 0 else 'none'})")

    # ── Font size checks on Step 1 ───────────────────────────────────────────
    for inp in page.query_selector_all("input:visible, textarea:visible, select:visible"):
        fs = page.evaluate("el => parseFloat(getComputedStyle(el).fontSize)", inp)
        name = inp.get_attribute("id") or inp.get_attribute("name") or "(anon)"
        if fs < 16:
            fail(f"[{label}] Step 1 input {name}: {fs}px < 16px")

    # ── Step 1: Fill basics ───────────────────────────────────────────────────
    print("[Step 1] Filling basics ...")
    page.locator("#lmf-name").fill("E2E Test Mic (automated)")
    page.locator("#lmf-venue").fill("Test Venue, Phoenix")

    # Category: Comedy is the default — no click needed.
    # Verify at least one chip is marked 'on'
    on_chips = page.locator(".fb-chip.on")
    if on_chips.count() > 0:
        ok(f"[{label}] Category chip pre-selected")
    else:
        # Click Comedy explicitly
        page.locator(".fb-chip", has_text="Comedy").first.click()
        ok(f"[{label}] Category chip clicked")

    # ── Open schedule editor ─────────────────────────────────────────────────
    print("[Step 1] Opening schedule editor ...")
    page.locator(".lmf-way").first.click()
    page.wait_for_selector(".fb-sheet", timeout=10_000)
    page.wait_for_selector(".fb-sheet .hc-lab", timeout=8_000)
    editor_text = page.inner_text(".fb-sheet").upper()
    if "REPEATS" in editor_text:
        ok(f"[{label}] Schedule editor opened")
    else:
        fail(f"[{label}] Schedule editor did not open (no REPEATS label)")

    # Save the default weekly rule
    page.locator(".fb-sheet .pri-btn", has_text="Save schedule").click()
    page.wait_for_timeout(600)

    # Sheet must be gone
    if page.locator(".fb-sheet").count() == 0:
        ok(f"[{label}] Schedule sheet closed after save")
    else:
        fail(f"[{label}] Schedule sheet still open after save")

    # Schedule summary should appear
    step1_text = page.inner_text(".lmf").upper()
    if "EVERY" in step1_text:
        ok(f"[{label}] Schedule summary visible in Step 1")
    else:
        fail(f"[{label}] Schedule summary not visible after save")

    # ── Click Next → Step 2 ──────────────────────────────────────────────────
    print("[Step 1] Clicking Next ...")
    # The Next button is .pri-btn in the .lmf context (not inside the closed sheet)
    next_btn = page.locator(".lmf .pri-btn").last
    next_btn.wait_for(state="visible", timeout=5_000)
    if next_btn.is_disabled():
        fail(f"[{label}] Next button disabled — name/venue/schedule may not be set")
    else:
        next_btn.click()
        ok(f"[{label}] Clicked Next on Step 1")

    # Wait for Step 2
    page.wait_for_timeout(500)
    breadcrumb2 = page.locator(".lmf-breadcrumb")
    if breadcrumb2.count() > 0 and "step 2" in breadcrumb2.inner_text().lower():
        ok(f"[{label}] Arrived at Step 2")
    else:
        got = breadcrumb2.inner_text() if breadcrumb2.count() > 0 else "none"
        fail(f"[{label}] Did not reach Step 2 (got breadcrumb: {got!r})")

    # ── Step 2: Details — click Next immediately (no required fields) ─────────
    print("[Step 2] Clicking Next on Details ...")
    page.wait_for_selector(".lmf .pri-btn", timeout=5_000)
    step2_next = page.locator(".lmf .pri-btn").last
    step2_next.wait_for(state="visible", timeout=5_000)
    step2_next.click()
    page.wait_for_timeout(500)

    breadcrumb3 = page.locator(".lmf-breadcrumb")
    if breadcrumb3.count() > 0 and "step 3" in breadcrumb3.inner_text().lower():
        ok(f"[{label}] Arrived at Step 3")
    else:
        got = breadcrumb3.inner_text() if breadcrumb3.count() > 0 else "none"
        fail(f"[{label}] Did not reach Step 3 (got breadcrumb: {got!r})")

    # ── Step 3: Contact info ─────────────────────────────────────────────────
    print("[Step 3] Filling contact info ...")
    page.wait_for_selector("#lmf-hname", timeout=5_000)
    page.locator("#lmf-hname").fill("Test Host E2E")
    page.locator("#lmf-hemail").fill("e2e-test@stagebase-test.invalid")

    # Font size checks on visible form controls
    for inp in page.query_selector_all("input:visible, textarea:visible, select:visible"):
        fs = page.evaluate("el => parseFloat(getComputedStyle(el).fontSize)", inp)
        name = inp.get_attribute("id") or inp.get_attribute("name") or "(anon)"
        if fs < 16:
            fail(f"[{label}] Step 3 input {name}: {fs}px < 16px")

    # Click "Finish sign-up"
    finish_btn = page.locator(".lmf .pri-btn", has_text="Finish sign-up")
    if finish_btn.count() == 0:
        fail(f"[{label}] 'Finish sign-up' button not found")
    else:
        if finish_btn.is_disabled():
            fail(f"[{label}] 'Finish sign-up' disabled — name/email may not be filled")
        else:
            finish_btn.click()
            ok(f"[{label}] Clicked 'Finish sign-up'")

    # ── Done state ───────────────────────────────────────────────────────────
    print("[Done] Waiting for done state ...")
    try:
        page.wait_for_selector(".done-state", timeout=12_000)
        done_text = page.inner_text(".done-state").lower()
        if "listing submitted" in done_text:
            ok(f"[{label}] Done state shown: 'Listing submitted'")
        else:
            fail(f"[{label}] Done state shown but unexpected text: {done_text[:80]!r}")
    except Exception:
        # Check for inline error
        err_el = page.query_selector(".lmf-error")
        err_txt = err_el.inner_text() if err_el else "(no .lmf-error element)"
        fail(f"[{label}] Done state not shown within 12s; error: {err_txt!r}")

    # ── No horizontal overflow ───────────────────────────────────────────────
    overflow = page.evaluate("""() => {
        const docW = document.documentElement.scrollWidth;
        const vpW = window.innerWidth;
        return { docW, vpW, overflows: docW > vpW };
    }""")
    if overflow["overflows"]:
        fail(f"[{label}] Horizontal overflow on done page: doc={overflow['docW']}px, vp={overflow['vpW']}px")
    else:
        ok(f"[{label}] No horizontal overflow on done page")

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
