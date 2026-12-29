# Drishti Elements
#
# Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>.
# All rights reserved.
#
# PROPRIETARY.
#
# This file is the proprietary property of Ashutosh Sinha.
# Copying, use, modification or distribution of this file, via any medium,
# is not permitted except with the express prior written permission of the
# copyright holder.
#
# See the LICENSE file in the root of this repository.

"""WCAG contrast of the kernel's theme tokens (css/drishti_tokens.css), by arithmetic on the colours as written. Every theme: each text colour
at 4.5:1 or more on each ground of its theme, and the label on the accent and fill colours (AA). The high-contrast theme `contrast`: text at
7:1 or more on every ground and on its tints (AAA), lines and chart series at 3:1 or more (non-text contrast), and no other high-contrast
override left in the gallery (it uses the kernel's theme)."""
import re
from pathlib import Path

import pytest

pytestmark = pytest.mark.static

ROOT = Path(__file__).resolve().parents[1]
SHEET = (ROOT / "css" / "drishti_tokens.css").read_text(encoding="utf-8")
TEXT = ("--d-ink", "--d-muted", "--d-faint", "--d-link", "--d-accent", "--d-accent-strong", "--d-pos", "--d-neg", "--d-ok", "--d-warn", "--d-bad")
GROUNDS = ("--d-bg", "--d-bg-2", "--d-surface", "--d-surface-2")


def tokens(theme: str) -> dict[str, str]:
    """The colours of a theme: the base block (:root, the default theme) under the theme's own block."""
    base = re.search(r":root,\s*:root\[data-theme=\"terminal\"\]\s*\{(.*?)\n\}", SHEET, re.S).group(1)
    own = re.search(r":root\[data-theme=\"" + re.escape(theme) + r"\"\]\s*\{(.*?)\n\}", SHEET, re.S).group(1)
    out = {}
    for body in (base, own):
        out.update({k: v.strip() for k, v in re.findall(r"(--d-[\w-]+)\s*:\s*([^;]+);", body)})
    return out


def rgba(text: str, tok: dict) -> tuple[float, float, float, float]:
    text = text.strip()
    m = re.fullmatch(r"var\((--d-[\w-]+)\)", text)
    if m:
        return rgba(tok[m.group(1)], tok)
    if text.startswith("#"):
        h = text[1:]
        h = "".join(c * 2 for c in h) if len(h) == 3 else h
        return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 1.0
    m = re.fullmatch(r"rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\s*\)", text)
    assert m, f"not a colour this test reads: {text}"
    return int(m.group(1)), int(m.group(2)), int(m.group(3)), float(m.group(4) or 1)


def over(top: tuple, ground: tuple) -> tuple:
    a = top[3]
    return tuple(top[i] * a + ground[i] * (1 - a) for i in range(3)) + (1.0,)


def luminance(c: tuple) -> float:
    def lin(v):
        v /= 255
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2])


def ratio(a: tuple, b: tuple) -> float:
    la, lb = sorted((luminance(a), luminance(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


THEMES = re.findall(r":root\[data-theme=\"([\w-]+)\"\]\s*\{", SHEET)


@pytest.mark.parametrize("theme", THEMES)
def test_every_theme_reads_at_aa(theme):
    tok = tokens(theme)
    low = []
    for g in GROUNDS:
        ground = rgba(tok[g], tok)
        for t in TEXT:
            r = ratio(over(rgba(tok[t], tok), ground), ground)
            if r < 4.5:
                low.append(f"{t} on {g}: {r:.2f}")
    for fill, label in (("--d-accent", "--d-on-accent"), ("--d-fill", "--d-on-fill")):
        if fill in tok and label in tok:
            f = over(rgba(tok[fill], tok), rgba(tok["--d-surface"], tok))
            r = ratio(rgba(tok[label], tok), f)
            if r < 4.5:
                low.append(f"{label} on {fill}: {r:.2f}")
    assert not low, f"{theme}: under 4.5:1 (WCAG AA): {low}"


def test_the_high_contrast_theme_reads_at_aaa_with_strong_lines():
    tok = tokens("contrast")
    low = []
    for g in GROUNDS:
        ground = rgba(tok[g], tok)
        for t in TEXT:
            r = ratio(rgba(tok[t], tok), ground)
            if r < 7:
                low.append(f"{t} on {g}: {r:.2f}")
        for tint in ("--d-accent-tint", "--d-highlight", "--d-emph-bg", "--d-ok-tint", "--d-warn-tint", "--d-bad-tint"):
            r = ratio(rgba(tok["--d-ink"], tok), over(rgba(tok[tint], tok), ground))
            if r < 7:
                low.append(f"--d-ink on {tint} over {g}: {r:.2f}")
        for line in ["--d-border"] + [f"--d-series-{i}" for i in range(1, 9)]:
            r = ratio(rgba(tok[line], tok), ground)
            if r < 3:
                low.append(f"{line} on {g}: {r:.2f}")
    for fill, label in (("--d-accent", "--d-on-accent"), ("--d-accent-strong", "--d-on-accent"), ("--d-fill", "--d-on-fill"), ("--d-fill-strong", "--d-on-fill")):
        r = ratio(rgba(tok[label], tok), rgba(tok[fill], tok))
        if r < 7:
            low.append(f"{label} on {fill}: {r:.2f}")
    assert not low, f"high contrast under its bar (AAA text 7:1, lines 3:1): {low}"
    assert tok["--d-shadow"] == "none" and tok["--d-grad-from"] == tok["--d-grad-to"]
    assert re.search(r':root\[data-theme="contrast"\] :focus-visible \{ outline: 3px solid', SHEET), "thick focus rings in high contrast"


def test_the_gallery_uses_the_kernel_theme_not_an_override_of_its_own():
    gallery = ROOT / "gallery"
    assert not (gallery / "drishti_gallery-contrast.css").exists()
    for f in sorted(gallery.rglob("*")):
        if f.suffix in (".js", ".html", ".css"):
            assert "data-gx-contrast" not in f.read_text(encoding="utf-8"), f.relative_to(ROOT)
