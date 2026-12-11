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


"""The one list of themes: elements/drishti-kernel/src/drishti_themes.json, generated from the @theme lines of css/drishti_tokens.css.
Everything in this repository that names the themes (the swatches, the captured shell model, the gallery's copy and the chrome fixture) must
equal it, and a theme needs its swatch colours."""
import json
import re
from pathlib import Path

import pytest

pytestmark = pytest.mark.static

ROOT = Path(__file__).resolve().parents[1]
LIST = json.loads((ROOT / "elements" / "drishti-kernel" / "src" / "drishti_themes.json").read_text(encoding="utf-8"))
IDS = [t["id"] for t in LIST["themes"]]
SHEET = (ROOT / "css" / "drishti_tokens.css").read_text(encoding="utf-8")


def test_the_list_names_every_theme_block_of_the_sheet_once_and_the_default_stays_terminal():
    blocks = re.findall(r':root\[data-theme="([\w-]+)"\]\s*\{', SHEET)
    assert sorted(set(IDS)) == sorted(set(blocks)) and len(IDS) == len(set(IDS))
    assert LIST["default"] == "terminal"
    assert {t["scheme"] for t in LIST["themes"]} == {"light", "dark"}
    assert all(t["label"] for t in LIST["themes"])
    assert {"simple", "simple-dark"} <= set(IDS)


def test_every_theme_has_swatch_colours_and_a_swatch_class():
    sheet = (ROOT / "elements" / "drishti-views-shell" / "drishti_views-shell.css").read_text(encoding="utf-8")
    for t in IDS:
        assert f"--d-swatch-{t}-ground:" in SHEET and f"--d-swatch-{t}-mark:" in SHEET, t
        assert f".dsh-sw-{t} " in sheet, t


def test_the_captured_shell_model_the_gallery_and_the_chrome_fixture_carry_the_list():
    want = [{"id": t["id"], "label": t["label"]} for t in LIST["themes"]]
    model = json.loads((ROOT / "tests" / "support" / "drishti_shell-model.json").read_text(encoding="utf-8"))["model"]
    assert model["themes"] == want
    gallery = (ROOT / "gallery" / "drishti_gallery-demos-shell.js").read_text(encoding="utf-8")
    assert json.loads(re.search(r"GAL\.shellModel = (\{.*?\});\n", gallery, re.S).group(1))["themes"] == want
    html = (ROOT / "tests" / "support" / "drishti_shell-chrome.html").read_text(encoding="utf-8")
    assert re.findall(r'data-theme-choice="([\w-]+)"', html) == IDS * 2
