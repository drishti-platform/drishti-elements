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
"""The web-component contract page (docs/WEB_COMPONENTS.md) is what the code defines (tools/elements/custom_elements.py, under Node)."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools" / "elements"))
import custom_elements  # noqa: E402


def test_the_contract_page_is_current_and_names_every_element():
    els = custom_elements.elements()
    assert len(els) >= 39 and len({e["tag"] for e in els}) == len(els)
    assert custom_elements.main(["--check"]) == 0


def test_each_element_says_what_it_watches_reads_and_sends():
    els = {e["tag"]: e for e in custom_elements.elements()}
    assert els["elements-view"]["shadow"] and "src" in els["elements-view"]["observed"]
    assert "elements-view:painted" in els["elements-view"]["events"]
    assert "native" in els["drishti-select"]["read"] and "native" not in els["drishti-button"]["read"]
    assert "drishti:change" in els["drishti-date"]["events"] and "value" in els["drishti-date"]["properties"]
    assert "make" not in els["drishti-select"]["methods"]                     # the input elements' own step is not API
    assert not any(e["formAssociated"] or e["slots"] or e["parts"] for e in els.values())   # what the page states today
