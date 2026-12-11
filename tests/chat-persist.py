"""
Playwright tests for Stagebase chat localStorage persistence.

Verifies that the Ask Stagebase overlay restores conversation history
after close and reopen, via localStorage keys sb_messages_v1 /
sb_session_v1.

Tests:
  1. Pre-seeded messages in localStorage appear on overlay open.
  2. Sending a user message persists it to localStorage before the AI
     response arrives.
  3. After close then reopen, the conversation is fully restored.
  4. "New chat" clears localStorage and shows the empty-state prompt.

Does NOT require a real AI response — tests target localStorage
round-trips only, keeping the suite fast and cost-free.

Run:
    /mnt/ext/reflection/.venv/bin/python -I tests/chat-persist.py
"""

import sys
import json
import time
from playwright.sync_api import sync_playwright

BASE = "https://stagebase.app"

STORAGE_MESSAGES = "sb_messages_v1"
STORAGE_SESSION  = "sb_session_v1"

SEED_MESSAGES = [
    {"role": "user",      "text": "Any comedy mics this week?"},
    {"role": "assistant", "text": "Here are a few comedy open mics coming up in the Valley."},
]


def open_chat(page):
    """Click the Ask button to open the chat overlay."""
    page.locator('button.ask').click()
    page.locator('[role="dialog"][aria-label="Ask Stagebase"]').wait_for(state="visible", timeout=5000)


def close_chat_escape(page):
    """Close the chat overlay with Escape."""
    page.keyboard.press("Escape")
    page.locator('[role="dialog"][aria-label="Ask Stagebase"]').wait_for(state="hidden", timeout=5000)


def close_chat_x(page):
    """Close the chat overlay via the X button."""
    page.locator('button[aria-label="Close chat"]').click()
    page.locator('[role="dialog"][aria-label="Ask Stagebase"]').wait_for(state="hidden", timeout=5000)


def set_local_storage(page, key, value):
    page.evaluate(f"() => localStorage.setItem({json.dumps(key)}, {json.dumps(json.dumps(value))})")


def get_local_storage(page, key):
    raw = page.evaluate(f"() => localStorage.getItem({json.dumps(key)})")
    if raw is None:
        return None
    try:
        return json.loads(raw)
    except Exception:
        return raw


def clear_local_storage(page):
    page.evaluate("() => { localStorage.removeItem('sb_messages_v1'); localStorage.removeItem('sb_session_v1'); }")


def run():
    fails = []

    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 390, "height": 844})

        # ── Test 1: pre-seeded messages appear on open ─────────────────────
        print("Test 1: pre-seeded localStorage messages appear in chat")
        page.goto(BASE, wait_until="networkidle", timeout=30000)
        time.sleep(0.5)

        # Inject messages before opening the overlay.
        set_local_storage(page, STORAGE_MESSAGES, SEED_MESSAGES)

        open_chat(page)
        time.sleep(0.3)

        msgs_div = page.locator('.chat-msgs')
        # Check that the user message text is visible.
        user_text = SEED_MESSAGES[0]["text"]
        asst_text = SEED_MESSAGES[1]["text"]

        user_els = msgs_div.locator(".chat-m.user")
        asst_els = msgs_div.locator(".chat-m.asst")

        # Filter out the initial empty-state prompt (class=asst but no role=assistant in data)
        # We seed 1 user + 1 assistant, expect at least 1 user and 2 asst (empty state + reply)
        user_count = user_els.count()
        asst_count = asst_els.count()
        print(f"  user messages: {user_count}, asst messages: {asst_count}")

        if user_count < 1:
            fails.append("FAIL: no user message found after seeding localStorage")
            print("  FAIL: user message missing")
        else:
            found_user = any(user_text in user_els.nth(i).inner_text() for i in range(user_count))
            if not found_user:
                fails.append(f"FAIL: user message text not found in chat — expected: {user_text!r}")
                print(f"  FAIL: user text not found")
            else:
                print(f"  PASS: user message {user_text!r} visible")

        # asst: at least 1 message with our seeded text
        found_asst = any(asst_text in asst_els.nth(i).inner_text() for i in range(asst_count))
        if not found_asst:
            fails.append(f"FAIL: assistant message text not found — expected: {asst_text!r}")
            print(f"  FAIL: assistant text not found")
        else:
            print(f"  PASS: assistant message {asst_text!r} visible")

        # ── Test 2: sending a user message persists to localStorage ────────
        print("Test 2: sending a user message persists to localStorage immediately")

        # Clear and start fresh
        clear_local_storage(page)
        close_chat_escape(page)
        time.sleep(0.3)
        open_chat(page)
        time.sleep(0.3)

        # Type a message and hit Enter (don't wait for AI response)
        test_message = "Any blues jams on Saturday?"
        chat_input = page.locator('.chat-foot input[type="text"]')
        chat_input.fill(test_message)
        chat_input.press("Enter")
        time.sleep(0.5)  # Wait for React state + localStorage write

        stored = get_local_storage(page, STORAGE_MESSAGES)
        print(f"  localStorage after send: {json.dumps(stored, indent=None)}")

        if not stored:
            fails.append("FAIL: localStorage empty after sending user message")
            print("  FAIL: nothing in localStorage")
        elif not any(m.get("role") == "user" and test_message in m.get("text", "") for m in stored):
            fails.append(f"FAIL: sent message {test_message!r} not in localStorage")
            print(f"  FAIL: message not persisted")
        else:
            print(f"  PASS: user message persisted to localStorage")

        # ── Test 3: close then reopen restores conversation ────────────────
        print("Test 3: conversation survives close and reopen")

        # Seed a known message, open chat, verify, close, reopen, verify again.
        clear_local_storage(page)
        close_chat_escape(page)
        time.sleep(0.2)

        restore_msgs = [
            {"role": "user",      "text": "What's on tonight for singers?"},
            {"role": "assistant", "text": "Tonight there are two open mics for singers."},
        ]
        set_local_storage(page, STORAGE_MESSAGES, restore_msgs)

        # First open
        open_chat(page)
        time.sleep(0.3)
        restore_user = restore_msgs[0]["text"]
        user_first_open = page.locator('.chat-msgs .chat-m.user')
        found_first = any(restore_user in user_first_open.nth(i).inner_text()
                          for i in range(user_first_open.count()))
        if not found_first:
            fails.append("FAIL: restore message not visible on first open")
            print("  FAIL: message not visible on first open")
        else:
            print("  PASS: message visible on first open")

        # Close and reopen
        close_chat_escape(page)
        time.sleep(0.3)
        open_chat(page)
        time.sleep(0.3)
        user_second_open = page.locator('.chat-msgs .chat-m.user')
        found_second = any(restore_user in user_second_open.nth(i).inner_text()
                           for i in range(user_second_open.count()))
        if not found_second:
            fails.append("FAIL: restore message missing after close+reopen")
            print("  FAIL: message lost after close+reopen")
        else:
            print("  PASS: message still visible after close+reopen")

        # ── Test 4: "New chat" clears localStorage and shows empty state ───
        print("Test 4: 'New chat' button clears history and shows empty-state prompt")

        # Seed so the New chat button appears (requires msgs.length > 0)
        clear_local_storage(page)
        close_chat_escape(page)
        time.sleep(0.2)
        set_local_storage(page, STORAGE_MESSAGES, [{"role": "user", "text": "hi"}])
        open_chat(page)
        time.sleep(0.3)

        new_chat_btn = page.locator('button.chat-new')
        if not new_chat_btn.is_visible():
            fails.append("FAIL: 'New chat' button not visible when messages present")
            print("  FAIL: 'New chat' button not visible")
        else:
            new_chat_btn.click()
            time.sleep(0.3)

            # localStorage should now be empty
            stored_after = get_local_storage(page, STORAGE_MESSAGES)
            print(f"  localStorage after New chat: {stored_after!r}")
            if stored_after is not None and stored_after != [] and stored_after != "[]":
                fails.append(f"FAIL: localStorage not cleared after New chat — got: {stored_after!r}")
                print("  FAIL: localStorage not cleared")
            else:
                print("  PASS: localStorage cleared by New chat")

            # Empty-state prompt should be visible
            empty_prompt = page.locator('.chat-msgs .chat-m.asst')
            if empty_prompt.count() > 0:
                prompt_text = empty_prompt.first.inner_text()
                print(f"  Empty-state text: {prompt_text!r}")
                if "open mic" in prompt_text.lower() or "looking" in prompt_text.lower():
                    print("  PASS: empty-state prompt visible after New chat")
                else:
                    print(f"  NOTE: unexpected empty-state text: {prompt_text!r}")
            else:
                fails.append("FAIL: empty-state prompt not visible after New chat")
                print("  FAIL: empty-state prompt missing")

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
