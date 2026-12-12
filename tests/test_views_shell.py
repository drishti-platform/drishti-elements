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
"""The Shell's data files (a quick file check): the gallery shows the same captured shell model the browser tests draw, the model holds nothing of the person
it was captured for, and the host's chrome it is compared with is the one captured with it."""
import json
import re

import pytest

from conftest import ROOT

pytestmark = pytest.mark.static

SUPPORT = ROOT / "tests" / "support"


def _model():
    return json.loads((SUPPORT / "drishti_shell-model.json").read_text(encoding="utf-8"))["model"]


def test_the_gallery_shows_the_tests_shell_model():
    text = (ROOT / "gallery" / "drishti_gallery-demos-shell.js").read_text(encoding="utf-8")
    m = re.search(r"GAL\.shellModel = (\{.*?\});\n", text, re.S)
    model = _model()
    model["footer"]["version"] = ""          # the gallery stamps its own host's version (Elements' one version) when it loads
    assert m and json.loads(m.group(1)) == model
    assert "m.footer.version = String((NS.elements && NS.elements.kernel && NS.elements.kernel.ELEMENTS_VERSION)" in text
    assert '<script src="drishti_gallery-demos-shell.js"></script>' in (ROOT / "gallery" / "drishti_gallery.html").read_text(encoding="utf-8")


def test_the_captured_model_has_every_region_and_nothing_of_the_person():
    m = _model()
    assert set(m) >= {"mode", "path", "brand", "user", "menus", "section_tabs", "rail", "footer", "public_nav", "lens_links", "servers", "packs", "business_date",
                      "notices", "themes", "phone"}
    assert "inputs" not in m and m["user"]["user"] == "reader" and m["user"]["display"] == "Alex"
    text = json.dumps(m)
    assert not re.search(r"token_secret|eyJ[A-Za-z0-9_-]{10,}|t-browser|127\.0\.0\.1|\"session\"", text)


def test_the_host_chrome_is_the_one_captured_with_the_model():
    html = (SUPPORT / "drishti_shell-chrome.html").read_text(encoding="utf-8")
    assert html.split("-->", 1)[1].count("<template id=") == 2 and "t-browser" not in html and not re.search(r"\bAsh\b", html)
    assert all(t["href"] in html for t in _model()["section_tabs"])
