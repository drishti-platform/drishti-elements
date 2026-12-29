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
"""The upgrade promise is in the tree (5.0.0): every library says its stability tier, and the policy and security pages say what they must."""
import sys
from pathlib import Path

import pytest

pytestmark = pytest.mark.static

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools" / "elements"))
import manifest as manifest_reader  # noqa: E402

LIBRARIES = manifest_reader.raw_libraries(ROOT / "elements")


@pytest.mark.parametrize("library", sorted(LIBRARIES))
def test_a_library_says_its_stability_tier(library):
    assert LIBRARIES[library].get("stability") in manifest_reader.STABILITY


def test_the_policy_says_the_tiers_the_promise_and_the_browsers():
    text = " ".join((ROOT / "docs" / "POLICY.md").read_text(encoding="utf-8").split())
    for words in [*(f"`{t}`" for t in manifest_reader.STABILITY), "At most one major release a year", "two minor releases",
                  "gets fixes for 12 months", "The browser tests run on Chromium (Chrome and Edge) and on Firefox", "Safari (WebKit) is not tested"]:
        assert words in text, words


def test_the_browsers_are_stated_once_without_a_version_promise():
    """One statement (POLICY.md, Browsers); the README, the design and the accessibility page link to it and promise no release."""
    policy = (ROOT / "docs" / "POLICY.md").read_text(encoding="utf-8")
    browsers = policy.split("## Browsers")[1].split("\n## ")[0]
    assert "tested from" not in browsers and "ACCESSIBILITY.md#results" in browsers
    for rel, link in (("README.md", "docs/POLICY.md#browsers"), ("docs/DESIGN.md", "POLICY.md#browsers"), ("docs/ACCESSIBILITY.md", "POLICY.md#browsers")):
        text = (ROOT / rel).read_text(encoding="utf-8")
        assert link in text, rel
        assert "tested from 5." not in text and "not yet all green" not in text and "As last run" not in text, rel


def test_the_security_page_reports_privately_to_a_role_and_says_how_engines_are_updated():
    text = (ROOT / "SECURITY.md").read_text(encoding="utf-8")
    assert "[SECURITY CONTACT]" in text or "security@" in text
    reporting = text.split("## Reporting a problem")[1]
    assert "gmail" not in reporting and "## Vendored engines" in text
