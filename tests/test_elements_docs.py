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

"""The README and the docs (a quick file check): the README says no licence is granted and holds no e-mail address and no release label of any other
project; every relative link of every document names a file that exists; the libraries' table is current (tools/docs/elements_api.py --check)."""
import re
from pathlib import Path

import pytest

pytestmark = pytest.mark.static   # a quick file check: the gate runs it

ROOT = Path(__file__).resolve().parents[1]
DOCS = [ROOT / "README.md", ROOT / "CHANGELOG.md", *sorted((ROOT / "docs").glob("*.md")), *sorted((ROOT / "docs").glob("guides/*.md")), *sorted((ROOT / "docs").glob("tutorials/*.md")),
        *sorted((ROOT / "docs").glob("components/*.md")), *sorted((ROOT / "docs").glob("features/*.md"))]
EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[a-z]{2,}")
LINK = re.compile(r"\]\(([^)#\s]+)(?:#[^)]*)?\)")


def body(path: Path) -> str:
    """A document without its header comment (the one place the copyright holder's address is written)."""
    return re.sub(r"\A<!--.*?-->\n", "", path.read_text(encoding="utf-8"), count=1, flags=re.S)


def test_the_readme_says_no_licence_is_granted_and_names_no_address():
    text = body(ROOT / "README.md")
    assert "no licence is granted" in text and "Proprietary. Copyright (c) 2026 Ashutosh Sinha. All rights reserved." in text
    for d in (ROOT / "README.md", ROOT / "CHANGELOG.md"):
        assert not EMAIL.findall(body(d)), d.name


@pytest.mark.parametrize("doc", DOCS, ids=lambda p: p.name)
def test_every_relative_link_names_a_file_that_exists(doc):
    bad = []
    for target in LINK.findall(body(doc)):
        if target.startswith(("http://", "https://", "mailto:")):
            continue
        if not (doc.parent / target).resolve().exists():
            bad.append(target)
    assert not bad, f"{doc.name}: {bad}"


def test_the_libraries_page_and_the_reference_name_every_library_and_run_no_script():
    """3.7.0 (M15, M16): docs/LIBRARIES.md, the gallery's static Libraries page and a reference page per library are generated from the manifests
    (tools/docs/elements_api.py --check holds their text); here they each name every library, and the gallery page has no script and no inline style."""
    import json
    libs = list(json.loads((ROOT / "elements" / "drishti_elements.json").read_text(encoding="utf-8"))["libraries"])
    page = (ROOT / "gallery" / "drishti_libraries.html").read_text(encoding="utf-8")
    md = (ROOT / "docs" / "LIBRARIES.md").read_text(encoding="utf-8")
    for lib in libs:
        assert f"<code>{lib}</code>" in page and f"](api/{lib}.md)" in md and (ROOT / "docs" / "api" / f"{lib}.md").is_file(), lib
    assert "<script" not in page and " style=" not in page and "<style" not in page and "drishti_libraries.css" in page
    assert "What a page pays" in page and "What a page pays" in md


def test_every_family_has_a_guide_and_a_tutorial_made_from_the_gallery_and_the_reference_page_is_static():
    """4.0 docs wave: docs/guides/<family>.md and docs/tutorials/<family>.md are generated (tools/docs/elements_guides.py; elements_api.py --check holds their
    text); here every family has both, every example of the gallery is a step of exactly one tutorial, and the searchable reference page is static and offline."""
    import json
    import subprocess
    fams = [p.stem for p in (ROOT / "docs" / "guides").glob("*.md") if p.stem != "README"]
    assert len(fams) >= 10
    for f in fams:
        assert (ROOT / "docs" / "tutorials" / f"{f}.md").is_file(), f
    demos = json.loads(subprocess.run(["node", str(ROOT / "tools" / "docs" / "gallery_demos.mjs"), str(ROOT)], check=True, capture_output=True, text=True).stdout)
    steps = "\n".join((ROOT / "docs" / "tutorials" / f"{f}.md").read_text(encoding="utf-8") for f in fams)
    for d in demos:
        assert steps.count(f"c={d['id']}&tab=examples)") == 1, d["id"]
    page = (ROOT / "gallery" / "drishti_reference.html").read_text(encoding="utf-8")
    assert "http://" not in page.replace("http://www.w3.org", "") and "https://" not in page and "<style" not in page and " style=" not in page
    assert re.findall(r'<script src="([^"]+)"', page) == ["../elements/drishti-kernel/drishti_kernel.js", "drishti_catalogue.js", "drishti_reference.js"]
    assert (ROOT / "docs" / "RECIPES.md").is_file()


def test_every_custom_element_has_its_page_and_every_library_without_one_a_feature_page():
    """S14: docs/components/<tag>.md for each custom element and docs/features/<library>.md for each library with no element of its own
    (tools/docs/elements_pages.py; elements_api.py --check holds their text). Each component page has the template's sections in order."""
    import json
    libs = json.loads((ROOT / "elements" / "drishti_elements.json").read_text(encoding="utf-8"))["libraries"]
    contract = (ROOT / "docs" / "WEB_COMPONENTS.md").read_text(encoding="utf-8")
    tags = re.findall(r"^#### `<([a-z0-9-]+)>`", contract, re.M)
    assert len(tags) >= 39
    order = ["## When to use", "## API", "### Attributes", "### Properties", "### Events", "### Methods", "### Slots and parts", "### Tokens it reads",
             "## Accessibility", "## In a framework", "## Related"]
    for t in tags:
        text = (ROOT / "docs" / "components" / f"{t}.md").read_text(encoding="utf-8")
        at = [text.find(h + "\n") for h in order]
        assert -1 not in at and at == sorted(at), (t, dict(zip(order, at)))
        assert text.count(f"# `<{t}>`") == 1
    with_elements = set(re.findall(r"^### (drishti-[a-z0-9-]+)$", contract, re.M))
    for name, spec in libs.items():
        if name not in with_elements and not spec.get("legacy"):
            assert (ROOT / "docs" / "features" / f"{name}.md").is_file(), name
    tokens = (ROOT / "docs" / "TOKENS.md").read_text(encoding="utf-8")
    assert "| `--d-bg` |" in tokens and "### light" in tokens
