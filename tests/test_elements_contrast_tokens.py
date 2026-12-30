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

"""Every colour pair of the high-contrast theme `contrast` over the fixed colours it inherits: text reads at 7:1 or more (WCAG AAA), lines and
marks at 3:1 or more (non-text contrast), and every colour token of the theme is in at least one pair. The theme menu's swatches (each shows
its own theme) and the scrims (nothing is read on them) have no pair. test_elements_contrast.py holds every theme's plainer bar."""
import re

import pytest
from test_elements_contrast import SHEET, over, ratio, rgba, tokens

pytestmark = pytest.mark.static

TEXT = "ink muted faint link accent accent-strong pos neg ok warn bad".split()
EXTRA_TEXT = "grad-from grad-to gold-from gold-to market-violet trading-green world-teal cap-violet cap-teal form-problem".split()
GROUNDS = "bg bg-2 surface surface-2 nav".split()
ROW_TINTS = "highlight accent-tint emph-bg".split()          # any text may sit on these
CHIPS = [("ok", "ok-tint"), ("warn", "warn-tint"), ("bad", "bad-tint")]
NO_PAIR = {"scrim", "scrim-strong", "scrim-ink"}             # dim the page behind a dialog; nothing is read on them


def pairs(tok: dict):
    """(foreground name, ground name, foreground, ground, minimum)."""
    c = lambda n: rgba(tok[f"--d-{n}"], tok)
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


def effective() -> dict[str, str]:
    """The default theme, then the gold of the scales and the fixed colours, then what `contrast` sets."""
    gold = SHEET.split("/* ---- Scales")[1].split("@media")[0]
    fixed = re.search(r":root\s*\{(.*?)\n\}", SHEET.split("/* ---- Fixed colours")[1], re.S).group(1)
    own = re.search(r':root\[data-theme="contrast"\]\s*\{(.*?)\n\}', SHEET, re.S).group(1)
    out = tokens("terminal")
    for body in ("".join(re.findall(r"--d-gold-\w+:[^;]+;", gold)), fixed, re.sub(r"/\*.*?\*/", "", own, flags=re.S)):
        out.update({k: v.strip() for k, v in re.findall(r"(--d-[\w-]+)\s*:\s*([^;]+);", re.sub(r"/\*.*?\*/", "", body, flags=re.S))})
    return out


def test_the_high_contrast_theme_reads_at_aaa_over_the_fixed_colours_it_inherits():
    tok = effective()
    used, bad = set(), []
    for fg, bg, top, ground, need in pairs(tok):
        used.add(fg)
        used.update(bg.replace(" (mark)", "").split(" over "))
        r = ratio(top, ground)
        if r < need:
            bad.append(f"{fg} on {bg}: {r:.2f}, needs {need:g}")
    for key, value in tok.items():
        name = key.removeprefix("--d-")
        if value.startswith(("#", "rgb")) and name not in used | NO_PAIR and not name.startswith("swatch-"):
            bad.append(f"no pair checks {key}")
    assert not bad, "\n".join(sorted(set(bad)))
