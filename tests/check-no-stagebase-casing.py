#!/usr/bin/env python3
"""
Automated test: "StageBase" (capital B) must not appear in src/, scripts/,
README.md, CONTRIBUTING.md, or in the rendered home page HTML.
The product is spelled "Stagebase" (capital S, lowercase b) everywhere
users or contributors see it.

Run via reflection venv:
  /mnt/ext/reflection/.venv/bin/python -I tests/check-no-stagebase-casing.py [URL]

Default URL: https://stagebase.app
Exit code 0 = pass, 1 = failure.
"""
import subprocess
import sys

from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "https://stagebase.app"
WRONG = "StageBase"

failures = []

# Check source files (exit code 0 = grep found matches = FAIL)
result = subprocess.run(
    ["grep", "-rn", WRONG, "src/", "scripts/", "README.md", "CONTRIBUTING.md"],
    capture_output=True,
    text=True,
)
if result.returncode == 0:
    for line in result.stdout.strip().split("\n"):
        if line:
            failures.append(f"  Source: {line}")

# Check rendered HTML
with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.goto(URL, wait_until="networkidle", timeout=30_000)
    html = page.content()
    browser.close()

if WRONG in html:
    idx = html.find(WRONG)
    snippet = html[max(0, idx - 30) : idx + 50].replace("\n", " ")
    failures.append(f"  Rendered HTML contains '{WRONG}': ...{snippet}...")

if failures:
    print(f"FAIL: '{WRONG}' found in {len(failures)} place(s):")
    for f in failures:
        print(f)
    sys.exit(1)
else:
    print(f"PASS: no '{WRONG}' found in source files or rendered HTML ({URL})")
