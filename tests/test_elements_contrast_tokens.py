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

"""Every colour pair of the high-contrast theme as completed by css/drishti_tokens-contrast.css: the kernel sheet's `contrast` theme over its
fixed colours, then that sheet. Text reads at 7:1 or more (WCAG AAA), lines and marks at 3:1 or more (non-text contrast), and every colour
token of the theme is in at least one pair. The theme's swatches (each menu entry shows its own theme) and the scrims (nothing is read on
them) have no pair.

    python3 tests/test_elements_contrast_tokens.py [path/to/drishti_tokens.css]

Skipped while the kernel sheet has no `contrast` theme (it arrives with 5.1); DRISHTI_KERNEL_SHEET names another kernel sheet."""
import os
import re
import sys
from pathlib import Path

import pytest

pytestmark = pytest.mark.static

ROOT = Path(__file__).resolve().parents[1]
KERNEL = Path(os.environ.get("DRISHTI_KERNEL_SHEET") or ROOT / "css" / "drishti_tokens.css")
EXTRA = ROOT / "css" / "drishti_tokens-contrast.css"
THEME = r':root\[data-theme="contrast"\]\s*\{(.*?)\}'

TEXT = "ink muted faint link accent accent-strong pos neg ok warn bad".split()
EXTRA_TEXT = "grad-from grad-to gold-from gold-to market-violet trading-green world-teal cap-violet cap-teal form-problem".split()
GROUNDS = "bg bg-2 surface surface-2 nav".split()
ROW_TINTS = "highlight accent-tint emph-bg".split()          # any text may sit on these
CHIPS = [("ok", "ok-tint"), ("warn", "warn-tint"), ("bad", "bad-tint")]
NO_PAIR = {"scrim", "scrim-strong", "scrim-ink"}             # dim the page behind a dialog; nothing is read on them


def declarations(css: str) -> dict[str, str]:
    css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    return {k: v.strip() for k, v in re.findall(r"--d-([\w-]+)\s*:\s*([^;}]+)", css)}


def is_colour(v: str) -> bool:
    return v.startswith(("#", "rgb", "color-mix"))


def rgba(v: str) -> tuple[float, float, float, float]:
    if re.fullmatch(r"#[0-9a-fA-F]{6}", v):
        return (*(int(v[i:i + 2], 16) for i in (1, 3, 5)), 1.0)
    m = re.fullmatch(r"rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\s*\)", v)
    if not m:
        raise SystemExit(f"not a colour this script reads: {v}")
    return (int(m[1]), int(m[2]), int(m[3]), float(m[4]))


def over(top, ground):
    a = top[3]
    return (*(top[i] * a + ground[i] * (1 - a) for i in range(3)), 1.0)


def luminance(c) -> float:
    lin = [x / 255 / 12.92 if x / 255 <= 0.04045 else ((x / 255 + 0.055) / 1.055) ** 2.4 for x in c[:3]]
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]


def ratio(a, b) -> float:
    hi, lo = sorted((luminance(a), luminance(b)), reverse=True)
    return (hi + 0.05) / (lo + 0.05)


def pairs(tok: dict):
    """(foreground name, ground name, foreground, ground, minimum)."""
    c = lambda n: rgba(tok[n])
    solid = lambda n, under="bg": over(c(n), c(under))
    for g in GROUNDS:
        ground = c(g)
        for t in TEXT + EXTRA_TEXT:
            yield t, g, c(t), ground, 7.0
        for tint in ROW_TINTS:
            tg = over(c(tint), ground)
            for t in TEXT:
                yield t, f"{tint} over {g}", c(t), tg, 7.0
        for t, tint in CHIPS:
            tg = over(c(tint), ground)
            for fg in (t, "ink"):
                yield fg, f"{tint} over {g}", c(fg), tg, 7.0
        for n in ["border"] + [f"series-{i}" for i in range(1, 9)] + ["accent", "glow", "calc-edge"]:
            yield n, f"{g} (mark)", c(n), ground, 3.0
    # labels on fills
    for label, fill in [("on-accent", "accent"), ("on-accent", "accent-strong"), ("on-fill", "fill"), ("on-fill", "fill-strong"),
                        ("on-trading-green", "trading-green"), ("band-button-ink", "accent"), ("band-past-ink", "band-past-bg")]:
        yield label, fill, c(label), c(fill), 7.0
    for fill in ["accent", "accent-strong", "ok", "warn", "bad", "neg", "pos", "link"] + [f"series-{i}" for i in range(1, 9)]:
        yield "on-color", fill, c("on-color"), c(fill), 7.0
    # navigation band and its business-date field (the field is white paper in every theme)
    for nav in ["nav", "nav-from", "nav-via", "nav-to"]:
        yield "on-band", nav, c("on-band"), c(nav), 7.0
        for state in ["band-hover", "band-pressed"]:
            yield "on-band", f"{state} over {nav}", c("on-band"), solid(state, nav), 7.0
        for edge in ["band-edge", "band-field-edge", "band-past-edge"]:
            yield edge, f"{nav} (mark)", over(c(edge), c(nav)), c(nav), 3.0
    yield "band-field-ink", "paper", c("band-field-ink"), c("paper"), 7.0
    yield "cmd-ink", "cmd-bg", c("cmd-ink"), c("cmd-bg"), 7.0
    for heat in ["heat-ok", "heat-near", "heat-breach"]:
        yield "heat-ink", heat, c("heat-ink"), c(heat), 7.0
        yield heat, "bg (mark)", c(heat), c("bg"), 3.0
    for g in ["bg", "frtb-panel"]:
        hl = over(c("frtb-hl"), c(g))
        for t in ["frtb-link", "frtb-amber", "frtb-muted", "frtb-bad", "ink"]:
            yield t, g, c(t), c(g), 7.0
            yield t, f"frtb-hl over {g}", c(t), hl, 7.0
        yield "frtb-line", f"{g} (mark)", c("frtb-line"), c(g), 3.0
    yield "print-ink", "paper", c("print-ink"), c("paper"), 7.0
    for mark in ["print-edge", "statement-focus", "calc-edge"]:
        yield mark, "paper (mark)", c(mark), c("paper"), 3.0


def effective(kernel: str, extra: str) -> dict[str, str]:
    """The theme's tokens: the default block, the gold of the scales, the fixed colours, the kernel's theme, then the completion."""
    base = re.search(r':root,\s*:root\[data-theme="terminal"\]\s*\{(.*?)\n\}', kernel, re.S).group(1)
    scales = kernel.split("/* ---- Scales")[1].split("@media")[0]
    gold = "".join(re.findall(r"--d-gold-\w+:[^;]+;", scales))
    fixed = re.search(r":root\s*\{(.*?)\n\}", kernel.split("/* ---- Fixed colours")[1], re.S).group(1)
    theme = re.search(THEME, kernel[kernel.index("@theme contrast"):], re.S).group(1)
    return declarations(";".join((base, gold, fixed, theme, re.search(THEME, extra, re.S).group(1))))


def problems(tok: dict) -> list[str]:
    used, out = set(), []
    for fg, bg, top, ground, need in pairs(tok):
        used.add(fg)
        used.update(bg.replace(" (mark)", "").split(" over "))
        r = ratio(top, ground)
        if r < need:
            out.append(f"{fg} on {bg}: {r:.2f}, needs {need:g}")
    out += [f"no pair checks --d-{k}" for k, v in tok.items() if is_colour(v) and k not in used | NO_PAIR and not k.startswith("swatch-")]
    return sorted(set(out))


def test_the_completed_high_contrast_theme_reads_at_aaa():
    kernel = KERNEL.read_text(encoding="utf-8")
    if "@theme contrast" not in kernel:
        pytest.skip(f"{KERNEL.name} has no high-contrast theme yet (5.1)")
    bad = problems(effective(kernel, EXTRA.read_text(encoding="utf-8")))
    assert not bad, "\n".join(bad)


if __name__ == "__main__":
    tok = effective(Path(sys.argv[1] if len(sys.argv) > 1 else KERNEL).read_text(encoding="utf-8"), EXTRA.read_text(encoding="utf-8"))
    found = problems(tok)
    print("\n".join(found + [f"{sum(1 for _ in pairs(tok))} pairs checked, {len(found)} problem(s)"]))
    sys.exit(1 if found else 0)
