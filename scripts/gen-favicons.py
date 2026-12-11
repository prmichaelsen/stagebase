#!/usr/bin/env python3
"""
Generate PNG and ICO favicon assets from public/favicon.svg using Playwright.

Outputs:
  public/favicon-32.png         (32×32)
  public/favicon-192.png        (192×192)
  public/favicon-512.png        (512×512)
  public/apple-touch-icon.png   (180×180)
  public/favicon.ico            (16+32, PNG-compressed)

Run from the stagebase project root:
  /mnt/ext/reflection/.venv/bin/python -I scripts/gen-favicons.py
"""
import struct
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).parent.parent
SVG = ROOT / "public" / "favicon.svg"
OUT = ROOT / "public"

SVG_CONTENT = SVG.read_text()

HTML_TMPL = """<!doctype html>
<html><head><style>
  * {{ margin: 0; padding: 0; }}
  body {{ width: {size}px; height: {size}px; overflow: hidden; background: transparent; }}
  svg {{ width: {size}px; height: {size}px; display: block; }}
</style></head>
<body>{svg}</body>
</html>"""

SIZES = [
    ("favicon-16.png",       16),
    ("favicon-32.png",       32),
    ("favicon-192.png",      192),
    ("favicon-512.png",      512),
    ("apple-touch-icon.png", 180),
]


def render_at(page, size: int, out_path: Path) -> None:
    html = HTML_TMPL.format(size=size, svg=SVG_CONTENT)
    page.set_content(html, wait_until="load")
    # Clip to exact pixel size
    page.screenshot(
        path=str(out_path),
        clip={"x": 0, "y": 0, "width": size, "height": size},
        omit_background=True,
    )
    print(f"  wrote {out_path.name} ({size}×{size})")


def build_ico(png16: Path, png32: Path, out_path: Path) -> None:
    """Build a modern PNG-compressed ICO with 16x16 and 32x32 entries."""
    data16 = png16.read_bytes()
    data32 = png32.read_bytes()

    # ICONDIR header: reserved=0, type=1 (icon), count=2
    header = struct.pack("<HHH", 0, 1, 2)

    # Each ICONDIRENTRY: width(1) height(1) colorCount(1) reserved(1)
    #                    planes(2) bitCount(2) size(4) offset(4)
    entry_size = 16
    header_size = 6
    entries_size = 2 * entry_size
    offset0 = header_size + entries_size
    offset1 = offset0 + len(data16)

    def entry(w, h, data_len, offset):
        return struct.pack(
            "<BBBBHHII",
            w, h,       # width, height (0 = 256)
            0,          # colorCount (0 = no palette)
            0,          # reserved
            1,          # planes
            32,         # bitCount (32-bit RGBA)
            data_len,
            offset,
        )

    ico = header + entry(16, 16, len(data16), offset0) + entry(32, 32, len(data32), offset1)
    ico += data16 + data32
    out_path.write_bytes(ico)
    print(f"  wrote {out_path.name} ({len(data16)}+{len(data32)} bytes)")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    png16 = OUT / "favicon-16.png"

    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 512, "height": 512})

        # Render all sizes
        render_at(page, 16, png16)
        for name, size in SIZES:
            render_at(page, size, OUT / name)

        browser.close()

    build_ico(png16, OUT / "favicon-32.png", OUT / "favicon.ico")
    print("Done. Generated:")
    for f in ["favicon-16.png", "favicon-32.png", "favicon-192.png",
              "favicon-512.png", "apple-touch-icon.png", "favicon.ico"]:
        p = OUT / f
        if p.exists():
            print(f"  {p.name} ({p.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
