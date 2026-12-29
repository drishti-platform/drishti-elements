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
pages load nothing from another address and carry a strict Content-Security-Policy, the search index lists every page, and
 the canonical addresses and the sitemap are under the site's one address (an https address the build checks), and the site keeps
earlier versions (read from their tags) beside the latest with a picker and a banner. The site over a real release tree is built by the pages workflow."""
import json
import re
import subprocess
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
    import time
    out = tmp_path_factory.mktemp("site")
    t = time.monotonic()
    result = site.render_docs(out, VERSION)
    result["seconds"] = time.monotonic() - t
    return out, result


def index_of(out):
    raw = (out / "docs" / site.INDEX_JS).read_text(encoding="utf-8")
    return json.loads(raw.split("window.DRISHTI_SITE_INDEX = ", 1)[1].rstrip().rstrip(";"))


def test_every_document_has_a_page(made):
    out, result = made
    docs = [d for _, ds in site.documents() for d in ds]
    assert {"README.md", "CHANGELOG.md", "SECURITY.md", "docs/POLICY.md", "docs/guides/grid.md", "docs/api/drishti-grid-model.md",
            "docs/components/drishti-select.md", "docs/components/drishti-grid.md", "docs/TOKENS.md"} <= set(docs)
    for old, new in site.MOVED.items():                                    # a moved document: its page, or a stub at its old address
        assert old in docs or (new in docs and (out / site.page_of(old)).is_file()), old
    assert len(docs) == len(set(docs))
    for d in docs:
        assert (out / site.page_of(d)).is_file(), d
    assert (out / "index.html").is_file() and (out / "docs" / "index.html").is_file() and (out / "docs" / "search.html").is_file()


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
        assert not re.search(r"<style\b|<[a-z][^>]*\sstyle=", text), f"{f}: an inline style"


def test_the_search_index_lists_every_page_with_its_words(made):
    out, result = made
    raw = (out / "docs" / site.INDEX_JS).read_text(encoding="utf-8")
    data = json.loads(raw.split("window.DRISHTI_SITE_INDEX = ", 1)[1].rstrip().rstrip(";"))
    assert data["version"] == VERSION
    assert {p["u"] for p in data["pages"]} == {v[len("docs/"):] for v in result["pages"].values()}
    grid = next(p for p in data["pages"] if p["u"] == "components/drishti-grid.html")
    assert "grid" in grid["x"].lower() and grid["h"]
    search = (out / "docs" / "search.html").read_text(encoding="utf-8")
    assert search.index(site.INDEX_JS) < search.index(site.SEARCH_JS)


def test_links_resolve_to_pages_the_tree_and_the_repository_at_the_tag():
    pages = {d: site.page_of(d) for d in ("docs/topics/installing.md", "docs/guides/grid.md", "docs/API.md", "docs/LIBRARIES.md")}
    r = site.Renderer("docs/guides/grid.md", pages["docs/guides/grid.md"], pages, lambda p: p.startswith("gallery/"), "5.4.0")
    assert r.link("../topics/installing.md#install-the-release-tree") == "../topics/installing.html#install-the-release-tree"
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


def small_repo(tmp_path):
    root = tmp_path / "repo"
    (root / "docs").mkdir(parents=True)
    (root / "README.md").write_text("# Drishti Elements\n\nSee [the policy](docs/POLICY.md).\n", encoding="utf-8")
    (root / "docs" / "POLICY.md").write_text("# Policy\n\nWords.\n", encoding="utf-8")
    return root


def test_canonical_addresses_and_the_sitemap_are_under_the_sites_address(tmp_path):
    root = small_repo(tmp_path)
    plain = site.render_site(tmp_path / "a", "5.0.0", root=root)
    assert not plain["broken"] and not (tmp_path / "a" / "sitemap.xml").exists()
    assert 'rel="canonical"' not in (tmp_path / "a" / "5.0" / "docs" / "POLICY.html").read_text(encoding="utf-8")
    url = "https://owner.example.test/drishti-elements/"
    site.render_site(tmp_path / "b", "5.0.0", root=root, site_url=url)
    b = tmp_path / "b"
    assert f'<link rel="canonical" href="{url}latest/docs/POLICY.html">' in (b / "5.0" / "docs" / "POLICY.html").read_text(encoding="utf-8")
    assert 'href="docs/POLICY.html"' in (b / "latest" / "index.html").read_text(encoding="utf-8")
    sitemap = (b / "sitemap.xml").read_text(encoding="utf-8")
    assert f"<loc>{url}latest/docs/POLICY.html</loc>" in sitemap and "/5.0/" not in sitemap
    assert not any((b / f).exists() for f in ("CNAME", "robots.txt"))           # served at the repository's own pages address
    assert 'url=latest/' in (b / "index.html").read_text(encoding="utf-8") and site.foreign_assets(b) == []


def test_the_sites_address_must_be_an_https_address_ending_in_a_slash(tmp_path):
    for good in ("https://owner.github.io/drishti-elements/", "https://docs.example.com/", "https://a-b.example.io/x/y/"):
        assert site.valid_site_url(good), good
    for bad in ("http://owner.github.io/drishti-elements/", "https://owner.github.io/drishti-elements", "https://owner.github.io:443/x/",
                "https://owner.github.io/x/?q=1", "owner.github.io/x/", "https://localhost/", "https://Owner.github.io/x/", "https://10.0.0.1/",
                "https://owner.github.io//x/", "https://-a.example.com/", ""):
        assert not site.valid_site_url(bad), bad
    cfg = tmp_path / "site.json"
    cfg.write_text(json.dumps({"url": "owner.github.io/drishti-elements"}), encoding="utf-8")
    with pytest.raises(SystemExit, match="not the site's address"):
        site.site_config(cfg)
    cfg.write_text(json.dumps({"url": "https://owner.github.io/drishti-elements/", "earlier_versions": ["4.2.1"]}), encoding="utf-8")
    with pytest.raises(SystemExit, match="release tags"):
        site.site_config(cfg)
    real = site.site_config()
    assert real["url"] == "https://drishti-platform.github.io/drishti-elements/" and real["earlier_versions"] == ["v4.2.1"]


def test_the_picker_and_the_banner_link_inside_the_site():
    versions = [{"version": "5.0", "path": "5.0/"}, {"version": "4.2", "path": "4.2/"}]
    p = site.picker_html(versions, "4.2", "docs/guides/grid.html")
    assert 'href="../../../5.0/docs/index.html"' in p and 'href="../../../4.2/docs/index.html" aria-current="page"' in p and "5.0 (latest)" in p
    assert 'href="../latest/docs/index.html"' in site.banner_html("4.2", "5.0", "index.html")


def tag_here(tag):
    return subprocess.run(["git", "-C", str(ROOT), "rev-parse", "-q", "--verify", f"refs/tags/{tag}"], capture_output=True).returncode == 0


@pytest.mark.skipif(not tag_here("v4.2.1"), reason="the clone holds no tag v4.2.1 (a shallow checkout)")
def test_the_site_keeps_an_earlier_version_from_its_tag_with_a_banner(tmp_path):
    out = tmp_path / "site"
    made = site.render_site(out, "5.0.0", earlier=["v4.2.1"], site_url="https://owner.example.test/drishti-elements/")
    assert [v["version"] for v in made["versions"]] == ["5.0", "4.2"]
    data = json.loads((out / "versions.json").read_text(encoding="utf-8"))
    assert data["latest"] == "5.0" and [(v["path"], v["release"]) for v in data["versions"]] == [("5.0/", "5.0.0"), ("4.2/", "4.2.1")]
    for folder in ("5.0", "latest", "4.2"):
        assert (out / folder / "docs" / "index.html").is_file() and (out / folder / "docs" / "search.html").is_file(), folder
    old = (out / "4.2" / "docs" / "USING.html").read_text(encoding="utf-8")
    assert 'class="old-version"' in old and 'href="../../latest/docs/index.html"' in old
    assert '<link rel="canonical" href="https://owner.example.test/drishti-elements/4.2/docs/USING.html">' in old
    new = (out / "latest" / "docs" / "USING.html").read_text(encoding="utf-8")
    assert 'class="old-version"' not in new and 'aria-current="page">5.0 (latest)' in new
    assert (out / "5.0" / "docs" / "KITS.html").is_file() and not (out / "4.2" / "docs" / "KITS.html").exists()   # each version its own documents
    assert site.foreign_assets(out) == []


def test_the_site_assets_are_its_own_files():
    for name in (site.CSS_FILE, site.SEARCH_JS, site.TABS_JS):
        f = site.ASSETS / name
        assert name.startswith("drishti_") and f.read_text(encoding="utf-8").startswith("/*\n * Drishti Elements"), name
    for name in (site.SEARCH_JS, site.TABS_JS):
        js = (site.ASSETS / name).read_text(encoding="utf-8")
        assert "innerHTML" not in js and "eval(" not in js and "fetch(" not in js and "localStorage" not in js and "new Function" not in js, name


# -- S14: live examples, symbol search, moved documents, build time ----------------------------------------------------------------------
EXAMPLE = {"id": "select-currencies", "title": "Currencies", "height": 320, "sutra": "",
           "code": {"plain": "plain <code>", "react": "react", "vue": "vue", "angular": "angular", "svelte": "svelte"},
           "frame": "gallery/drishti_example-frame.html#select-currencies", "playground": "gallery/drishti_gallery.html#mode=docs&c=select&tab=page&ex=0",
           "gallery": "gallery/drishti_gallery.html#mode=docs&c=select&tab=examples&ex=0"}


def test_an_example_block_is_the_live_example_with_five_code_tabs_and_no_inline_script():
    r = site.Renderer("docs/components/x.md", "docs/components/x.html", {}, lambda p: True, "5.4.0", examples={EXAMPLE["id"]: EXAMPLE})
    body = r.markdown("# X\n\n```example select-currencies\nplain code\n```\n\n[Open in the gallery](../../gallery/a.html) · [b](c)\n\nAfter.\n")
    assert body.count('role="tab"') == 5 and body.count('role="tabpanel"') == 5 and body.count(" hidden>") == 4
    assert '<iframe class="example-frame" src="../../gallery/drishti_example-frame.html#select-currencies"' in body and 'loading="lazy" height="320"' in body
    assert "plain &lt;code&gt;" in body and "Open in the gallery</a></div>" in body and "../../gallery/a.html" not in body   # the repository's link line is dropped
    assert "<p>After.</p>" in body and "<script" not in body and "style=" not in body
    assert ("Currencies", "example", "example-select-currencies") in r.symbols and not r.missing
    r2 = site.Renderer("docs/x.md", "docs/x.html", {}, lambda p: True, "5.4.0", examples={})
    body2 = r2.markdown("````example nobody\nconst a = '```';\n````\n")
    assert r2.missing == ["nobody"] and "<pre id=\"example-nobody\"><code>const a = '```';</code></pre>" in body2


def test_symbol_rows_get_anchors_and_search_entries():
    r = site.Renderer("docs/components/x.md", "docs/components/x.html", {}, lambda p: True, "5.4.0", examples={})
    body = r.markdown("### Events\n\n| Event | `detail` | When |\n|---|---|---|\n| `drishti:change` | `X` | w |\n\n| Name | Meaning |\n|---|---|\n| `a` | b |\n")
    assert '<tr id="event-drishtichange">' in body and r.symbols == [("drishti:change", "event", "event-drishtichange")]


def test_the_index_has_symbols_within_its_budget_and_every_page_has_the_search_box(made):
    out, result = made
    data = index_of(out)
    assert result["index_bytes"] <= site.INDEX_BUDGET, result["index_bytes"]
    kinds = {}
    for name, kind, anchor, page in data["symbols"]:
        kinds.setdefault(kind, set()).add(name)
        assert anchor and 0 <= page < len(data["pages"])
    assert "density" in kinds["attribute"] and "options" in kinds["property"] and "drishti:change" in kinds["event"] and "--d-bg" in kinds["token"]
    assert kinds.get("example") or not site.site_examples(), "the examples are in the index"
    for f in (out / "docs" / "components").glob("*.html"):
        text = f.read_text(encoding="utf-8")
        assert 'id="find-results"' in text and site.SEARCH_JS in text and 'data-index="../' + site.INDEX_JS + '"' in text, f
        assert (site.TABS_JS in text) == ('class="example"' in text), f


def test_the_site_builds_well_within_a_minute(made):
    _, result = made
    assert len(result["pages"]) >= 200 and result["seconds"] < 60, result["seconds"]


def test_a_moved_document_keeps_its_old_address_as_a_stub(tmp_path):
    root = small_repo(tmp_path)
    (root / "docs" / "topics").mkdir()
    (root / "docs" / "topics" / "installing.md").write_text("# Installing\n\nWords.\n", encoding="utf-8")
    (root / "docs" / "POLICY.md").write_text("# Policy\n\nRead [using](USING.md#install).\n", encoding="utf-8")
    out = tmp_path / "out"
    made = site.render_docs(out, "5.0.0", root=root, examples={})
    assert not made["broken"]
    assert 'href="topics/installing.html#install"' in (out / "docs" / "POLICY.html").read_text(encoding="utf-8")
    stub = (out / "docs" / "USING.html").read_text(encoding="utf-8")
    assert "This page moved" in stub and 'href="topics/installing.html"' in stub
    assert not (out / "docs" / "TASKS.html").exists()                       # its new home does not exist in this tree
