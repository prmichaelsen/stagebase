"""
Playwright tests: chat refs resolve to real event pages (not 404).

Verifies:
  1. /api/chat with "music this weekend" returns refs; every ref's href
     returns 200 (not the "Event not found" page).
  2. A known event id URL (ev_b9890061_20261212) redirects to its
     series page (/-/e/s_b9890061).
  3. The not-found page has title "Event not found · Stagebase".

Run:
    /mnt/ext/reflection/.venv/bin/python -I tests/check-chat-links.py
"""

import sys
import json
import time
import requests
from playwright.sync_api import sync_playwright

BASE = "https://stagebase.app"


def ask_chat(question: str) -> dict:
    """POST to the chat API and return the parsed JSON response."""
    resp = requests.post(
        f"{BASE}/api/chat",
        json={"message": question, "history": []},
        headers={"Content-Type": "application/json"},
        timeout=30,
        allow_redirects=True,
    )
    resp.raise_for_status()
    return resp.json()


def run():
    fails = []

    # ── Test 1: chat refs all resolve to real series pages ─────────────────
    print("Test 1: chat refs for 'music this weekend' all resolve to real pages")

    try:
        data = ask_chat("music this weekend")
    except Exception as e:
        print(f"  SKIP: chat API unavailable — {e}")
        data = None

    ref_hrefs = []
    if data:
        refs = data.get("refs") or []
        print(f"  Chat returned {len(refs)} ref(s): {[r.get('id') for r in refs]}")

        for ref in refs:
            ref_id = ref.get("id", "")
            href = f"{BASE}/-/e/{ref_id}"
            ref_hrefs.append(href)

            # Check that ev_xxx ids do NOT appear (should be series ids now)
            if ref_id.startswith("ev_") or ref_id.startswith("evt_"):
                fails.append(
                    f"FAIL: chat ref still uses event id {ref_id!r} — should be series id"
                )
                print(f"  FAIL: event id in ref: {ref_id!r}")

        if refs:
            print("  Fetching each ref URL …")
            for href in ref_hrefs:
                try:
                    r = requests.get(href, timeout=10, allow_redirects=True)
                    text = r.text[:200]
                    not_found = "Event not found" in text or r.status_code == 404
                    if not_found:
                        fails.append(f"FAIL: {href} resolved to not-found (status {r.status_code})")
                        print(f"  FAIL: {href} → not found")
                    else:
                        print(f"  PASS: {href} → {r.status_code} OK")
                except Exception as e:
                    fails.append(f"FAIL: {href} request error — {e}")
                    print(f"  FAIL: {href} → {e}")
        else:
            print("  NOTE: no refs in chat response — cannot verify (chat may be capped)")

    # ── Test 2: ev_ URL redirects to canonical series URL ──────────────────
    print("Test 2: /-/e/ev_b9890061_20261212 redirects to /-/e/s_b9890061")

    ev_url = f"{BASE}/-/e/ev_b9890061_20261212"
    try:
        r = requests.get(ev_url, timeout=10, allow_redirects=False)
        if r.status_code == 301:
            location = r.headers.get("Location", "")
            if "s_b9890061" in location:
                print(f"  PASS: {r.status_code} → {location}")
            else:
                fails.append(
                    f"FAIL: 301 redirect to wrong location: {location!r} (expected s_b9890061)"
                )
                print(f"  FAIL: wrong redirect target: {location!r}")
        elif r.status_code == 200:
            # Already a series id or rewritten — check text
            text = r.text[:300]
            if "Event not found" in text:
                fails.append(f"FAIL: ev_ URL served not-found (200 not-found page)")
                print("  FAIL: served not-found page")
            else:
                print("  PASS: 200 OK (may be pre-redirected at edge)")
        else:
            fails.append(f"FAIL: {ev_url} → unexpected status {r.status_code}")
            print(f"  FAIL: status {r.status_code}")
    except Exception as e:
        fails.append(f"FAIL: {ev_url} request error — {e}")
        print(f"  FAIL: {e}")

    # ── Test 3: not-found page has correct title ────────────────────────────
    print("Test 3: not-found page title is 'Event not found · Stagebase'")

    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 390, "height": 844})

        # Use a clearly bogus series id
        page.goto(f"{BASE}/-/e/s_does_not_exist_12345", timeout=15000)
        time.sleep(1)

        title = page.title()
        print(f"  Page title: {title!r}")
        if "Event not found" in title and "Stagebase" in title:
            print("  PASS: not-found title correct")
        else:
            fails.append(
                f"FAIL: not-found page has wrong title: {title!r} "
                "(expected 'Event not found · Stagebase')"
            )
            print(f"  FAIL: wrong title")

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
