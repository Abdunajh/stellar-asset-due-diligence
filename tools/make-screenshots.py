#!/usr/bin/env python3
"""Render screenshot PNGs from the live example memos in examples/.
Optional tooling (Pillow); the agent itself is zero-dependency Node.
The numbers come straight from the generated memo JSON, not mock-ups."""
import json
import textwrap
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
EX = ROOT / "examples"
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
MONO = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"


def color(score):
    return "#1a7f37" if score < 20 else "#9a6700" if score < 40 else "#bc4c00" if score < 60 else "#cf222e"


def load(name):
    return json.loads((EX / f"{name}-memo.json").read_text())


def scout_card():
    memos = [load(n) for n in ("usdc", "safe", "froz", "claw")]
    img = Image.new("RGB", (1200, 720), "#0d1117")
    d = ImageDraw.Draw(img)
    d.text((48, 36), "Stellar Asset Due-Diligence Agent — scout", font=ImageFont.truetype(BOLD, 34), fill="#f0f6fc")
    d.text((48, 88), "Before you trust an asset, check what its issuer can still do to you.",
           font=ImageFont.truetype(FONT, 21), fill="#8b949e")
    y = 150
    for m in memos:
        c = color(m["score"])
        d.rounded_rectangle([48, y, 1152, y + 118], radius=14, fill="#161b22", outline="#30363d")
        d.text((76, y + 18), f"{m['code']}  ({m['network']})", font=ImageFont.truetype(BOLD, 30), fill="#f0f6fc")
        d.text((76, y + 66), "\n".join(textwrap.wrap(m["summary"], 72)), font=ImageFont.truetype(FONT, 20), fill="#c9d1d9")
        label = f"{m['score']}/100  {m['verdict']}"
        f = ImageFont.truetype(BOLD, 34)
        d.text((1124 - d.textlength(label, font=f), y + 18), label, font=f, fill=c)
        y += 136
    d.text((48, y + 6), "Live Horizon data · zero dependencies · no API key",
           font=ImageFont.truetype(FONT, 19), fill="#8b949e")
    img.save(EX / "scout-screenshot.png")


def memo_card(name):
    m = load(name)
    img = Image.new("RGB", (1200, 860), "#ffffff")
    d = ImageDraw.Draw(img)
    c = color(m["score"])
    d.text((48, 36), f"{m['code']} ({m['network']}) — due-diligence memo",
           font=ImageFont.truetype(BOLD, 32), fill="#1f2328")
    d.text((48, 86), f"{m['score']}/100 · {m['verdict']} risk", font=ImageFont.truetype(BOLD, 44), fill=c)
    y = 152
    for line in textwrap.wrap(m["summary"], 92):
        d.text((48, y), line, font=ImageFont.truetype(FONT, 21), fill="#1f2328")
        y += 30
    y += 14
    for f in m["factors"]:
        d.text((48, y), f"{f['points']:>2}/{f['max']}", font=ImageFont.truetype(MONO, 20),
               fill=color(f["points"] / f["max"] * 100))
        d.text((140, y), f["label"], font=ImageFont.truetype(BOLD, 20), fill="#1f2328")
        y += 28
        for line in textwrap.wrap(f["evidence"], 104):
            d.text((140, y), line, font=ImageFont.truetype(FONT, 18), fill="#57606a")
            y += 24
        y += 8
    img.save(EX / f"{name}-screenshot.png")


if __name__ == "__main__":
    scout_card()
    memo_card("claw")
    memo_card("usdc")
    print("Wrote examples/scout-screenshot.png, claw-screenshot.png, usdc-screenshot.png")
