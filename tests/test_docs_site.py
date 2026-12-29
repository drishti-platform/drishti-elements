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

"""The docs site (tools/docs/render_site.py), with no release build: every document of the repository becomes a page, every link resolves, the
pages load nothing from another address and carry a strict Content-Security-Policy, the search index lists every page, the drafts for counsel
are not published, and the product domain goes to CNAME only when it is set. The site over a real release tree is built by the pages workflow."""
import json
import re
import sys
from pathlib import Path

import pytest

pytestmark = pytest.mark.static   # a quick file check: the gate runs it

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools" / "docs"))
import render_site as site  # noqa: E402

VERSION = "0.0.0-test"


@pytest.fixture(scope="module")
def made(tmp_path_factory):
    out = tmp_path_factory.mktemp("site")
    return out, site.render_docs(out, VERSION)


def test_every_document_has_a_page_and_the_drafts_are_not_published(made):
    out, result = made
    docs = [d for _, ds in site.documents() for d in ds]
    assert {"README.md", "CHANGELOG.md", "SECURITY.md", "docs/POLICY.md", "docs/TASKS.md", "docs/USING.md", "docs/guides/grid.md", "docs/api/drishti-grid-model.md"} <= set(docs)
    assert len(docs) == len(set(docs))
    assert not [d for d in docs if d.startswith("legal/")]
    for d in docs:
        assert (out / site.page_of(d)).is_file(), d
    assert (out / "index.html").is_file() and (out / "docs" / "index.html").is_file() and (out / "docs" / "search.html").is_file()
    assert json.loads((out / "versions.json").read_text(encoding="utf-8"))["current"] == VERSION


def test_every_link_of_every_document_resolves(made):
    _, result = made
    assert not result["broken"], result["broken"]


def test_no_page_loads_anything_from_another_address_and_each_has_a_strict_policy(made):
    out, _ = made
    assert site.foreign_assets(out) == []
    for f in (out / "docs").rglob("*.html"):
        text = f.read_text(encoding="utf-8")
        assert f'content="{site.CSP}"' in text, f
        assert not re.search(r"<script(?![^>]*\bsrc=)[^>]*>", text), f"{f}: an inline script"
        assert not re.search(r"<style\b|\sstyle=", text), f"{f}: an inline style"


def test_the_search_index_lists_every_page_with_its_words(made):
    out, result = made
    raw = (out / "docs" / site.INDEX_JS).read_text(encoding="utf-8")
    data = json.loads(raw.split("window.DRISHTI_SITE_INDEX = ", 1)[1].rstrip().rstrip(";"))
    assert data["version"] == VERSION
    assert {p["u"] for p in data["pages"]} == {v[len("docs/"):] for v in result["pages"].values()}
    tasks = next(p for p in data["pages"] if p["u"] == "TASKS.html")
    assert "group" in tasks["x"].lower() and tasks["h"]
    search = (out / "docs" / "search.html").read_text(encoding="utf-8")
    assert search.index(site.INDEX_JS) < search.index(site.SEARCH_JS)


def test_links_resolve_to_pages_the_tree_and_the_repository_at_the_tag():
    pages = {d: site.page_of(d) for d in ("docs/USING.md", "docs/guides/grid.md", "docs/API.md", "docs/LIBRARIES.md")}
    r = site.Renderer("docs/guides/grid.md", pages["docs/guides/grid.md"], pages, lambda p: p.startswith("gallery/"), "5.4.0")
    assert r.link("../USING.md#install-the-release-tree") == "../USING.html#install-the-release-tree"
    assert r.link("../../gallery/drishti_gallery.html#mode=docs") == "../../gallery/drishti_gallery.html#mode=docs"
    assert r.link("../../tools/elements/dist.py") == f"{site.REPO_URL}/blob/v5.4.0/tools/elements/dist.py"
    assert r.link("https://example.org/") == "https://example.org/" and r.link("#here") == "#here"
    assert r.link("../no-such-file.md") == "../no-such-file.md" and r.broken == ["../no-such-file.md"]
    lib = site.Renderer("docs/LIBRARIES.md", pages["docs/LIBRARIES.md"], pages, lambda p: False, "5.4.0")
    assert lib.link("api/") == "API.html"                                  # a folder: its README, else the page of the same name in capitals


def test_the_markdown_reader_draws_tables_code_images_and_unique_anchors():
    r = site.Renderer("docs/X.md", "docs/X.html", {"docs/X.md": "docs/X.html"}, lambda p: True, "5.4.0")
    body = r.markdown("## Step\n\n| a | b |\n|---|---|\n| `x\\|y` | 2 |\n\n```js\nconst a = '<b>';\n```\n\n![logo](../brand/drishti_elements-mark.svg)\n\n## Step\n")
    assert '<h2 id="step">' in body and '<h2 id="step-1">' in body
    assert "<table>" in body and "&lt;b&gt;" in body
    assert '<img src="../brand/drishti_elements-mark.svg" alt="logo">' in body


def test_the_check_finds_loads_from_another_address_and_spares_plain_links(tmp_path):
    (tmp_path / "a.html").write_text('<a href="https://example.org/">a link</a><link rel="canonical" href="https://docs.example.test/a.html">', encoding="utf-8")
    assert site.foreign_assets(tmp_path) == []
    (tmp_path / "b.html").write_text('<script src="https://cdn.example.test/x.js"></script>', encoding="utf-8")
    (tmp_path / "c.css").write_text("body { background: url(//cdn.example.test/y.png); }", encoding="utf-8")
    (tmp_path / "d.js").write_text("import z from 'https://cdn.example.test/z.js';", encoding="utf-8")
    (tmp_path / "e.html").write_text('<style>@import url("https://fonts.example.test/f.css");</style>', encoding="utf-8")
    found = site.foreign_assets(tmp_path)
    assert [f.split(":")[0] for f in found] == ["b.html", "c.css", "d.js", "e.html"], found


def test_the_product_domain_goes_to_cname_and_the_canonical_address_only_when_set(tmp_path):
    root = tmp_path / "repo"
    (root / "docs").mkdir(parents=True)
    (root / "README.md").write_text("# Drishti Elements\n\nSee [the policy](docs/POLICY.md).\n", encoding="utf-8")
    (root / "docs" / "POLICY.md").write_text("# Policy\n\nWords.\n", encoding="utf-8")
    plain = site.render_docs(tmp_path / "a", VERSION, root=root)
    assert not plain["broken"] and not (tmp_path / "a" / "CNAME").exists()
    assert 'rel="canonical"' not in (tmp_path / "a" / "docs" / "POLICY.html").read_text(encoding="utf-8")
    site.render_docs(tmp_path / "b", VERSION, root=root, domain="docs.example.test")
    assert (tmp_path / "b" / "CNAME").read_text(encoding="utf-8").strip() == "docs.example.test"
    assert '<link rel="canonical" href="https://docs.example.test/docs/POLICY.html">' in (tmp_path / "b" / "docs" / "POLICY.html").read_text(encoding="utf-8")
    assert 'href="docs/POLICY.html"' in (tmp_path / "b" / "index.html").read_text(encoding="utf-8")
    assert json.loads((ROOT / "config" / "site.json").read_text(encoding="utf-8"))["domain"] == ""   # the domain is not chosen yet


def test_the_site_assets_are_its_own_files():
    for name in (site.CSS_FILE, site.SEARCH_JS):
        f = site.ASSETS / name
        assert name.startswith("drishti_") and f.read_text(encoding="utf-8").startswith("/*\n * Drishti Elements"), name
    js = (site.ASSETS / site.SEARCH_JS).read_text(encoding="utf-8")
    assert "innerHTML" not in js and "eval(" not in js and "fetch(" not in js
