"""
Regression test: location sheet input must have font-size >= 16px.
Prevents iOS Safari auto-zoom on tap.
"""

import subprocess
import sys

result = subprocess.run(
    ['grep', '-r', 'loc-sheet-input', 'src/styles.css'],
    capture_output=True, text=True
)

css = result.stdout
if not css:
    print("FAIL: .loc-sheet-input class not found in styles.css")
    sys.exit(1)

# Check font-size (may appear as font-size:NNpx or font: weight NNpx ...)
import re

# Read the full CSS to get the block
with open('src/styles.css') as f:
    full_css = f.read()

# Extract the .loc-sheet-input block
block_match = re.search(r'\.loc-sheet-input\s*\{([^}]+)\}', full_css, re.DOTALL)
if not block_match:
    print("FAIL: .loc-sheet-input block not found in styles.css")
    sys.exit(1)

block = block_match.group(1)
# Match font-size: NNpx or font: weight NNpx (shorthand)
size_match = re.search(r'font(?:-size)?\s*:\s*[\w\s]*?(\d+)px', block)
if not size_match:
    print("FAIL: .loc-sheet-input font-size not found in block")
    print("Block:", block)
    sys.exit(1)

size = int(size_match.group(1))
if size < 16:
    print(f"FAIL: .loc-sheet-input font-size is {size}px, must be >= 16px")
    sys.exit(1)

print(f"PASS: .loc-sheet-input font-size is {size}px (>= 16px)")
