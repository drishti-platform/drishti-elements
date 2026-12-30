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
"""The guards of Drishti Elements: the generic libraries hold no domain vocabulary in their code, nothing is loaded from a CDN, and the
hand-written sources of the libraries keep one implementation of each thing (no second ECharts call, no second number formatter)."""
"""The Playground stays a documentation tool (ruling S16-8): its frame is always sandboxed, only the gallery's Playground page mounts it, and
the frame's policy a host must send is written in SECURITY.md exactly as the gallery's tests serve it."""
import re

import pytest

from conftest import ROOT

pytestmark = pytest.mark.static   # a quick file check: the gate runs it

FRAME = "drishti_playground-frame.html"
MESSAGE = "drishti-playground-page"


def test_the_frame_is_always_sandboxed():
    src = (ROOT / "gallery" / "drishti_gallery-page.js").read_text(encoding="utf-8")
    code = re.sub(r"/\*[\s\S]*?\*/|//[^\n]*", "", src)
    assert "f.setAttribute('sandbox', 'allow-scripts');" in code
    assert not re.search(r"if\s*\([^)]*file:[^)]*\)\s*\{?\s*f\.setAttribute\('sandbox'", code), "the sandbox must not depend on the protocol"
    assert "allow-same-origin" not in code


def test_no_product_page_mounts_the_playground_frame():
    allowed = {"gallery/drishti_gallery-page.js", f"gallery/{FRAME}"}
    found = []
    for folder in ("elements", "css", "gallery", "config", "data", "docs"):
        for p in (ROOT / folder).rglob("*"):
            if p.is_file() and p.suffix in (".js", ".mjs", ".html", ".json", ".css"):
                text = p.read_text(encoding="utf-8", errors="replace")
                if FRAME in text or MESSAGE in text:
                    found.append(p.relative_to(ROOT).as_posix())
    assert sorted(set(found) - allowed) == [], "only the gallery's Playground page mounts its frame"


def test_security_md_names_the_frame_policy_the_tests_serve():
    census = (ROOT / "tools" / "elements" / "census.py").read_text(encoding="utf-8")
    policy = re.search(r'FRAME_HEADERS = \{"content-security-policy": "([^"]+)"\}', census).group(1)
    sec = (ROOT / "SECURITY.md").read_text(encoding="utf-8")
    assert f"Content-Security-Policy: {policy}" in sec
    assert "documentation tool" in sec


def test_the_frame_carries_its_own_policy():
    """A host that forgets the header, or file://: the frame's own <meta> holds the served policy, all but frame-ancestors."""
    census = (ROOT / "tools" / "elements" / "census.py").read_text(encoding="utf-8")
    policy = re.search(r'FRAME_HEADERS = \{"content-security-policy": "([^"]+)"\}', census).group(1)
    want = "; ".join(d.strip() for d in policy.split(";") if not d.strip().startswith("frame-ancestors"))
    html = (ROOT / "gallery" / FRAME).read_text(encoding="utf-8")
    metas = re.findall(r'<meta http-equiv="Content-Security-Policy" content="([^"]+)">', html)
    assert metas == [want]
    assert html.index("Content-Security-Policy") < html.index("<script")
