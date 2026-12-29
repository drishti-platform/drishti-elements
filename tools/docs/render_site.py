#!/usr/bin/env python3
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

"""The docs site: the release tree (the gallery with it) plus every document of the repository as HTML, with a contents bar and a search.

    python3 tools/docs/render_site.py --tree dist --out _site [--strict]

``--tree`` is the folder ``tools/elements/cli.py dist`` wrote (it holds ``drishti-elements-<version>/``); ``--out`` is the site folder. The site keeps
one folder per version, named by its major.minor (``5.0/``), and ``latest/``, a copy of the newest. The newest folder holds the release tree's files,
``docs/<path>.html`` for each document (``README.md``, ``CHANGELOG.md``, ``SECURITY.md`` and everything under ``docs/``), the search page and its index,
and an ``index.html`` (the README as the home page). Each earlier release that ``config/site.json`` lists in ``earlier_versions`` (its tag, ``v4.2.1``)
gets a folder with its own documents, read from the tag with ``git archive`` and drawn by this renderer, and a banner on every page that points to
the latest. Every page has a version picker. The site's root holds ``versions.json`` (the versions and their folders), an ``index.html`` that
sends a reader to ``latest/``, and, when ``config/site.json`` names the product domain, ``CNAME``, ``robots.txt`` and ``sitemap.xml``; every page
then names its canonical address on that domain. A domain that is not a valid host name stops the build.

Offline and Python only: a small Markdown reader (headings, paragraphs, lists, tables, fenced code, quotes, links, images, emphasis, inline code),
written here so that the build needs no package. Every asset the pages load is a file of the site (``tools/docs/site/``, the brand marks): no CDN,
no web font, no script or sheet from another address. The pages carry a strict Content-Security-Policy (no inline script or style), and the build
refuses a site in which any page, sheet or script would load something from another address (``foreign_assets``). A link to a document resolves to
its page; a link to a file the release tree holds stays a link into the tree; a link to a source file the tree does not hold goes to the file in the
public repository at the release's tag."""
from __future__ import annotations

import argparse
import html
import json
import os
import re
import io
import shutil
import subprocess
import tarfile
import tempfile
from pathlib import Path
from xml.sax.saxutils import escape as xml_escape

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / "tools" / "docs" / "site"
SITE_CONFIG = ROOT / "config" / "site.json"
REPO_URL = "https://github.com/drishti-platform/drishti-elements"
PRODUCT = "Drishti Elements"
FOOTER = "Proprietary. Copyright (c) 2026 Ashutosh Sinha. All rights reserved. No licence is granted except by a written agreement: see LICENSE."
CSS_FILE, SEARCH_JS, INDEX_JS = "drishti_site.css", "drishti_site-search.js", "drishti_site-search-index.js"
CSP = ("default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; "
       "base-uri 'none'; form-action 'self'")
SECTIONS = (                       # the contents bar, in order; a document no line names joins "More", so every document has a page
    ("Start", ("README.md", "docs/USING.md", "docs/TASKS.md", "docs/LIBRARIES.md", "docs/RECIPES.md")),
    ("Guides", ("docs/guides/README.md", "docs/guides/*.md")),
    ("Tutorials", ("docs/TUTORIALS.md", "docs/tutorials/*.md")),
    ("Reference", ("docs/API.md", "docs/WEB_COMPONENTS.md", "docs/EVENTS.md", "docs/VIEWS.md", "docs/CONTRACTS.md", "docs/api/*.md")),
    ("Product", ("docs/POLICY.md", "SECURITY.md", "docs/DESIGN.md", "docs/BENCHMARK.md", "docs/ROADMAP.md", "CHANGELOG.md")),
)
FOLDED = ("Reference",)            # long sections drawn closed unless the page is in them
SEARCH_TEXT = 40000                # characters of a page's text in the search index

HTML_ASSET = re.compile(r"<(?:script|link|img|iframe|source|video|audio|embed|object|track|image|use|input)\b[^>]*?\s(?:src|href|srcset|data|poster|xlink:href)"
                        r"\s*=\s*[\"']?\s*(?:https?:)?//[^>]*>", re.I)
CSS_ASSET = re.compile(r"url\(\s*[\"']?\s*(?:https?:)?//|@import\s+(?:url\()?\s*[\"']?\s*(?:https?:)?//", re.I)
JS_ASSET = re.compile(r"\bimport\s*(?:\(\s*|[^'\";]*?\bfrom\s*)[\"'](?:https?:)?//|importScripts\(\s*[\"'](?:https?:)?//")


# -- which documents, and where their pages go ---------------------------------------------------------------------------------------------
def documents(root: Path = ROOT) -> list[tuple[str, list[str]]]:
    """``[(section, [repository path of each document])]``: every ``.md`` of ``docs/`` (any depth) and the three at the root, each once."""
    every = sorted({p.relative_to(root).as_posix() for p in (root / "docs").rglob("*.md")} | {f for f in ("README.md", "CHANGELOG.md", "SECURITY.md") if (root / f).is_file()})
    placed: set[str] = set()
    out = []
    for title, globs in SECTIONS:
        docs = []
        for g in globs:
            for d in every if "*" in g else [g]:
                if d in every and d not in placed and (d == g or ("*" in g and Path(d).parent.as_posix() == Path(g).parent.as_posix() and Path(d).match(g))):
                    docs.append(d)
                    placed.add(d)
        out.append((title, docs))
    rest = [d for d in every if d not in placed]
    if rest:
        out.append(("More", rest))
    return out


def page_of(doc: str) -> str:
    """A document's page in the site: ``docs/guides/grid.md`` -> ``docs/guides/grid.html``, ``README.md`` -> ``docs/README.html``."""
    rel_ = doc[len("docs/"):] if doc.startswith("docs/") else doc
    return "docs/" + rel_[:-3] + ".html"


def title_of(text: str, doc: str) -> str:
    m = re.search(r"^# (.+)$", re.sub(r"<!--.*?-->", "", text, flags=re.S), re.M)
    return re.sub(r"[`*]", "", m.group(1)).strip() if m else Path(doc).stem


def rel(target: str, page: str) -> str:
    """The address of a site path from a page (both relative to the site's root)."""
    return os.path.relpath(target, os.path.dirname(page) or ".").replace(os.sep, "/")


def slugify(title: str) -> str:
    return re.sub(r"[^a-z0-9 _-]", "", re.sub(r"[`*]", "", title.lower())).strip().replace(" ", "-")


# -- Markdown ------------------------------------------------------------------------------------------------------------------------
class Renderer:
    """One document drawn at one page: its links resolved against the repository, the pages and the release tree (``tree_has``)."""

    def __init__(self, doc: str, page: str, pages: dict[str, str], tree_has, version: str, root: Path = ROOT):
        self.doc, self.page, self.pages, self.tree_has, self.version, self.root = doc, page, pages, tree_has, version, root
        self.broken: list[str] = []
        self.headings: list[tuple[str, str]] = []
        self._slugs: dict[str, int] = {}

    def link(self, u: str) -> str:
        if u.startswith(("http://", "https://", "mailto:", "#")):
            return u
        path, _, frag = u.partition("#")
        frag = "#" + frag if frag else ""
        target = os.path.normpath(os.path.join(os.path.dirname(self.doc), path)).replace(os.sep, "/")
        if target.startswith("..") or not path:
            self.broken.append(u)
            return u
        if target in self.pages:
            return rel(self.pages[target], self.page) + frag
        if (self.root / target).is_dir():
            parent = os.path.dirname(target)
            for cand in (f"{target}/README.md", (parent + "/" if parent else "") + Path(target).name.upper() + ".md"):
                if cand in self.pages:
                    return rel(self.pages[cand], self.page) + frag
            return f"{REPO_URL}/tree/v{self.version}/{target}"
        if self.tree_has(target):
            return rel(target, self.page) + frag
        if (self.root / target).exists():
            return f"{REPO_URL}/blob/v{self.version}/{target}{frag}"
        self.broken.append(u)
        return u

    def inline(self, t: str) -> str:
        codes: list[str] = []
        t = re.sub(r"`([^`]+)`", lambda m: codes.append(m.group(1)) or f"\0{len(codes) - 1}\0", t)
        t = html.escape(t, quote=False)
        t = re.sub(r"!\[([^\]]*)\]\(([^)\s]+)\)", lambda m: f'<img src="{html.escape(self.link(html.unescape(m.group(2))))}" alt="{html.escape(m.group(1))}">', t)
        t = re.sub(r"\[([^\]]+)\]\(([^)\s]+)\)", lambda m: f'<a href="{html.escape(self.link(html.unescape(m.group(2))))}">{m.group(1)}</a>', t)
        t = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", t)
        t = re.sub(r"(?<![\w*])\*([^*\n]+)\*(?![\w*])", r"<em>\1</em>", t)
        return re.sub(r"\0(\d+)\0", lambda m: "<code>" + html.escape(codes[int(m.group(1))], quote=False) + "</code>", t)

    def slug(self, title: str) -> str:
        s = slugify(title)
        n = self._slugs.get(s, 0)
        self._slugs[s] = n + 1
        return s if n == 0 else f"{s}-{n}"

    def markdown(self, text: str) -> str:
        text = re.sub(r"<!--.*?-->", "", text, flags=re.S)
        text = re.sub(r"<p align=.*?</p>\n?", "", text, flags=re.S)   # the README's logo line is HTML
        out, lines, i = [], text.split("\n"), 0
        item = re.compile(r"\s*([-*]|\d+\.) ")
        while i < len(lines):
            ln = lines[i]
            if ln.lstrip().startswith("```"):
                j = i + 1
                while j < len(lines) and not lines[j].lstrip().startswith("```"):
                    j += 1
                indent = len(ln) - len(ln.lstrip())
                out.append("<pre><code>" + html.escape("\n".join(x[indent:] if x[:indent].strip() == "" else x for x in lines[i + 1:j]), quote=False) + "</code></pre>")
                i = j + 1
            elif re.match(r"#{1,6} ", ln):
                n = len(ln) - len(ln.lstrip("#"))
                title = ln[n + 1:].strip()
                s = self.slug(title)
                if n > 1:
                    self.headings.append((re.sub(r"[`*]", "", title), s))
                out.append(f'<h{n} id="{s}">{self.inline(title)}</h{n}>')
                i += 1
            elif ln.startswith("|") and i + 1 < len(lines) and re.match(r"^\|[-:| ]+\|\s*$", lines[i + 1]):
                head = [c.strip() for c in re.split(r"(?<!\\)\|", ln.strip())[1:-1]]
                rows, i = [], i + 2
                while i < len(lines) and lines[i].startswith("|"):
                    rows.append([c.strip().replace("\\|", "|") for c in re.split(r"(?<!\\)\|", lines[i].strip())[1:-1]])
                    i += 1
                out.append('<div class="table"><table><thead><tr>' + "".join(f"<th>{self.inline(c)}</th>" for c in head) + "</tr></thead><tbody>"
                           + "".join("<tr>" + "".join(f"<td>{self.inline(c)}</td>" for c in r) + "</tr>" for r in rows) + "</tbody></table></div>")
            elif item.match(ln):
                ordered = bool(re.match(r"\s*\d+\.", ln))
                items: list[str] = []
                while i < len(lines) and not lines[i].lstrip().startswith("```") and (item.match(lines[i]) or (lines[i].startswith("  ") and items and lines[i].strip())):
                    if item.match(lines[i]):
                        items.append(item.sub("", lines[i], count=1))
                    else:
                        items[-1] += " " + lines[i].strip()
                    i += 1
                tag = "ol" if ordered else "ul"
                out.append(f"<{tag}>" + "".join(f"<li>{self.inline(x)}</li>" for x in items) + f"</{tag}>")
            elif ln.startswith(">"):
                block = []
                while i < len(lines) and lines[i].startswith(">"):
                    block.append(lines[i].lstrip("> "))
                    i += 1
                out.append("<blockquote><p>" + self.inline(" ".join(block)) + "</p></blockquote>")
            elif not ln.strip():
                i += 1
            else:
                para = []
                while i < len(lines) and lines[i].strip() and not re.match(r"(#{1,6} |\s*```|\||>|\s*([-*]|\d+\.) )", lines[i]):
                    para.append(lines[i].strip())
                    i += 1
                out.append("<p>" + self.inline(" ".join(para)) + "</p>")
        return "\n".join(out)


def plain_text(text: str) -> str:
    """A document's words for the search index: no comments, no Markdown marks, links as their text."""
    text = re.sub(r"<!--.*?-->", "", text, flags=re.S)
    text = re.sub(r"!?\[([^\]]*)\]\([^)]*\)", r"\1", text)
    text = re.sub(r"^\s*\|?[-:| ]{3,}\|?\s*$", " ", text, flags=re.M)
    text = re.sub(r"[#*`|>]+", " ", text)
    return re.sub(r"\s+", " ", text).strip()[:SEARCH_TEXT]


# -- the pages -----------------------------------------------------------------------------------------------------------------------
def nav_html(sections, titles: dict[str, str], pages: dict[str, str], here: str) -> str:
    out = ['<nav class="contents" aria-label="Contents">']
    for title, docs in sections:
        if not docs:
            continue
        items = "".join(f'<li><a href="{rel(pages[d], here)}"' + (' aria-current="page"' if pages[d] == here else "") + f">{html.escape(titles[d])}</a></li>"
                        for d in docs)
        inside = any(pages[d] == here for d in docs)
        if title in FOLDED:
            out.append(f'<details{" open" if inside else ""}><summary>{html.escape(title)}</summary><ul>{items}</ul></details>')
        else:
            out.append(f"<h2>{html.escape(title)}</h2><ul>{items}</ul>")
    out.append("</nav>")
    return "".join(out)


def picker_html(versions: list[dict], label: str, here: str) -> str:
    """The version picker of a page at ``here`` in the folder of version ``label``: a disclosure with a link to each version's home page (no script)."""
    if not versions:
        return ""
    latest = versions[0]["version"]
    items = []
    for v in versions:
        name = v["version"] + (" (latest)" if v["version"] == latest else "")
        cur = ' aria-current="page"' if v["version"] == label else ""
        items.append(f'<li><a href="{rel("../" + v["path"] + "docs/index.html", here)}"{cur}>{html.escape(name)}</a></li>')
    return (f'<details class="versions"><summary>Version {html.escape(label)}</summary>'
            f'<ul aria-label="Versions of the documentation">{"".join(items)}</ul></details>')


def banner_html(label: str, latest: str, here: str) -> str:
    """The note on every page of an earlier version: which version this is, and a link to the latest."""
    return (f'<p class="old-version" role="note">This is the documentation of {PRODUCT} {html.escape(label)}. '
            f'<a href="{rel("../latest/docs/index.html", here)}">Read the latest ({html.escape(latest)})</a>.</p>')


def page_html(title: str, body: str, here: str, version: str, nav: str, logo: str | None, domain: str, scripts: tuple[str, ...] = (),
              prefix: str = "", picker: str = "", banner: str = "") -> str:
    """One page of the site at ``here`` (a path from its version folder's root; ``prefix``: that folder in the site, ``latest/``, for the canonical
    address). ``picker`` and ``banner``: the version picker and the earlier-version note, drawn by ``picker_html`` and ``banner_html``."""
    to = lambda p: rel(p, here)                                                                    # noqa: E731
    img = f'<img src="{to(logo)}" alt="" width="32" height="32">' if logo else ""
    canonical = f'<link rel="canonical" href="https://{domain}/{prefix}{here}">' if domain else ""
    ver = picker or f'<span class="version">{html.escape(version)}</span>'
    js = "".join(f'<script src="{to("docs/" + s)}" defer></script>' for s in scripts)
    return ("<!doctype html>\n"
            f'<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
            f'<meta http-equiv="Content-Security-Policy" content="{CSP}">'
            f"<title>{html.escape(title)} · {PRODUCT}</title>{canonical}"
            f'<link rel="stylesheet" href="{to("docs/" + CSS_FILE)}">{js}</head><body>'
            f'<a class="skip" href="#main">Skip to the text</a>'
            f'<header class="top"><a class="brand" href="{to("index.html")}">{img}<strong>{PRODUCT}</strong></a>'
            f'{ver}'
            f'<nav class="links" aria-label="Site"><a href="{to("docs/index.html")}">Docs</a><a href="{to("gallery/drishti_gallery.html")}">Gallery</a>'
            f'<a href="{to("docs/TASKS.html")}">Tasks</a><a href="{to("docs/POLICY.html")}">Policy</a></nav>'
            f'<form class="find" role="search" action="{to("docs/search.html")}" method="get"><label for="q">Search the docs</label>'
            f'<input id="q" name="q" type="search" autocomplete="off"></form></header>'
            f'<div class="frame">{nav}<main id="main" tabindex="-1">{banner}{body}</main></div>'
            f'<footer class="foot">{html.escape(FOOTER)} <a href="{to("LICENSE")}">LICENSE</a> · '
            f'<a href="{to("THIRD-PARTY-NOTICES.txt")}">Third-party notices</a> · <a href="{to("drishti-elements.cdx.json")}">Bill of materials</a></footer>'
            "</body></html>\n")


HOST_LABEL = re.compile(r"^(?!-)[a-z0-9-]{1,63}(?<!-)$")
TAG = re.compile(r"^v(\d+)\.(\d+)\.(\d+)$")


def valid_domain(domain: str) -> bool:
    """Whether ``domain`` is a host name a site can be served at: lower-case letters, digits and hyphens in dot-separated labels of 1 to 63
    characters that neither start nor end with a hyphen, at least two labels, a top-level label that is not all digits, 253 characters at most.
    No scheme, port, path or trailing dot."""
    labels = domain.split(".")
    return (0 < len(domain) <= 253 and len(labels) >= 2 and all(HOST_LABEL.match(x) for x in labels) and not labels[-1].isdigit())


def site_config(path: Path = SITE_CONFIG) -> dict:
    """``config/site.json``: ``domain`` (the product domain the site is served at; empty: the repository's own pages address, no CNAME) and
    ``earlier_versions`` (the tags of earlier releases kept on the site, ``v4.2.1``). Stops on a domain that is not a host name or a tag that is not
    ``v<major>.<minor>.<patch>``."""
    cfg = json.loads(path.read_text(encoding="utf-8")) if path.is_file() else {}
    domain = cfg.get("domain", "")
    if domain and not valid_domain(domain):
        raise SystemExit(f"render_site: {path.name}: domain {domain!r} is not a host name (write it as docs.example.com: no https://, port, path or trailing dot)")
    bad = [t for t in cfg.get("earlier_versions", []) if not TAG.match(t)]
    if bad:
        raise SystemExit(f"render_site: {path.name}: earlier_versions takes release tags (v4.2.1), not {', '.join(map(repr, bad))}")
    return cfg


def label_of(version: str) -> str:
    """A version's folder on the site: its major.minor (``5.0.3`` -> ``5.0``)."""
    return ".".join(version.split(".")[:2])


def render_docs(out: Path, version: str, tree_has=None, root: Path = ROOT, domain: str = "", prefix: str = "", versions: list[dict] | None = None) -> dict:
    """Every document's page, the home page, the search page and index and the assets into ``out`` (one version's folder of the site).
    ``tree_has(path)``: whether the release tree holds a repository path (default: every file of the repository counts). ``prefix``: the folder the
    pages are served from on the domain (their canonical address). ``versions``: the site's versions, newest first (``versions.json``), for the
    picker; a version that is not the newest gets the banner. Returns ``{pages, broken}`` (broken: document -> the links that name no file)."""
    tree_has = tree_has or (lambda p: (root / p).is_file())
    sections = documents(root)
    docs = [d for _, ds in sections for d in ds]
    pages = {d: page_of(d) for d in docs}
    texts = {d: (root / d).read_text(encoding="utf-8") for d in docs}
    titles = {d: (PRODUCT if d == "README.md" else title_of(texts[d], d)) for d in docs}
    logo = "brand/drishti_elements-mark.svg" if tree_has("brand/drishti_elements-mark.svg") else None
    (out / "docs").mkdir(parents=True, exist_ok=True)
    for a in (CSS_FILE, SEARCH_JS):
        shutil.copyfile(ASSETS / a, out / "docs" / a)
    index, broken = [], {}
    section_of = {d: s for s, ds in sections for d in ds}
    label, latest = label_of(version), (versions[0]["version"] if versions else label_of(version))
    extras = lambda here: {"prefix": prefix, "picker": picker_html(versions or [], label, here),                       # noqa: E731
                           "banner": banner_html(label, latest, here) if label != latest else ""}

    def draw(d: str, here: str) -> Renderer:
        r = Renderer(d, here, pages, tree_has, version, root)
        body = r.markdown(texts[d])
        f = out / here
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(page_html(titles[d], body, here, version, nav_html(sections, titles, pages, here), logo, domain, **extras(here)), encoding="utf-8")
        return r

    for d in docs:
        r = draw(d, pages[d])
        if r.broken:
            broken[d] = r.broken
        index.append({"t": titles[d], "u": pages[d][len("docs/"):], "s": section_of[d], "h": r.headings, "x": plain_text(texts[d])})
    if "README.md" in texts:
        draw("README.md", "docs/index.html")
        draw("README.md", "index.html")
    (out / "docs" / INDEX_JS).write_text("/* The docs site's search index, generated by tools/docs/render_site.py: do not edit. */\nwindow.DRISHTI_SITE_INDEX = "
                                         + json.dumps({"version": version, "pages": index}, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
    body = ('<h1>Search</h1><p id="search-state" role="status">Type words in the search box above.</p><ol id="search-results" class="results"></ol>'
            '<noscript><p>The search runs in the page and needs scripts; every page is also listed in the contents bar.</p></noscript>')
    (out / "docs" / "search.html").write_text(page_html("Search", body, "docs/search.html", version, nav_html(sections, titles, pages, "docs/search.html"), logo, domain,
                                                        (INDEX_JS, SEARCH_JS), **extras("docs/search.html")), encoding="utf-8")
    return {"pages": pages, "broken": broken}


# -- the versioned site -------------------------------------------------------------------------------------------------------------
def documents_at(tag: str, dest: Path, repo: Path = ROOT) -> Path:
    """The documents of release ``tag`` (README, CHANGELOG, SECURITY, ``docs/`` and ``brand/``) read with ``git archive`` into ``dest``."""
    names = subprocess.run(["git", "-C", str(repo), "ls-tree", "-r", "--name-only", tag], check=True, capture_output=True, text=True).stdout.split()
    keep = [n for n in names if n in ("README.md", "CHANGELOG.md", "SECURITY.md") or n.startswith(("docs/", "brand/"))]
    if not keep:
        raise SystemExit(f"render_site: {tag} holds no documents")
    raw = subprocess.run(["git", "-C", str(repo), "archive", "--format=tar", tag, "--", *keep], check=True, capture_output=True).stdout
    dest.mkdir(parents=True, exist_ok=True)
    with tarfile.open(fileobj=io.BytesIO(raw)) as t:
        t.extractall(dest, filter="data")
    return dest


def render_site(out: Path, version: str, tree: Path | None = None, earlier: list[str] = (), domain: str = "", root: Path = ROOT) -> dict:
    """The whole site into ``out``: the version ``version`` (the release tree ``tree`` and the documents of ``root``) in its folder and in
    ``latest/``, each earlier release tag in its own folder, and the root files (``versions.json``, ``index.html``; ``CNAME``, ``robots.txt`` and
    ``sitemap.xml`` with a domain). Returns ``{pages, broken, versions}`` (pages and broken: the newest version's)."""
    current = label_of(version)
    olders = sorted({label_of(t[1:]): t for t in earlier if label_of(t[1:]) != current}.items(), key=lambda kv: tuple(map(int, kv[0].split("."))), reverse=True)
    versions = [{"version": current, "release": version, "path": current + "/"}] + [{"version": lb, "release": t[1:], "path": lb + "/"} for lb, t in olders]
    out.mkdir(parents=True, exist_ok=True)
    folder = out / current
    if tree is not None:
        shutil.copytree(tree, folder, dirs_exist_ok=True)
    made = render_docs(folder, version, (lambda p: (tree / p).is_file()) if tree is not None else None, root, domain, "latest/", versions)
    shutil.copytree(folder, out / "latest", dirs_exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="render-site-") as tmp:
        for lb, tag in olders:
            src = documents_at(tag, Path(tmp) / lb, root)
            dest = out / lb
            for f in src.rglob("*"):                                      # the pictures and marks its documents show
                if f.is_file() and f.suffix != ".md":
                    (dest / f.relative_to(src)).parent.mkdir(parents=True, exist_ok=True)
                    shutil.copyfile(f, dest / f.relative_to(src))
            render_docs(dest, tag[1:], lambda p, d=dest: (d / p).is_file(), src, domain, lb + "/", versions)
    (out / "versions.json").write_text(json.dumps({"latest": current, "versions": versions}, indent=2) + "\n", encoding="utf-8")
    (out / "index.html").write_text("<!doctype html>\n" f'<html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="{CSP}">'
                                    '<meta http-equiv="refresh" content="0; url=latest/">'
                                    + (f'<link rel="canonical" href="https://{domain}/latest/">' if domain else "")
                                    + f'<title>{PRODUCT}</title></head><body><p><a href="latest/">{PRODUCT}: the documentation</a></p></body></html>\n', encoding="utf-8")
    if domain:
        (out / "CNAME").write_text(domain + "\n", encoding="utf-8")
        (out / "robots.txt").write_text(f"User-agent: *\nAllow: /\nSitemap: https://{domain}/sitemap.xml\n", encoding="utf-8")
        urls = ["latest/"] + ["latest/" + p for p in sorted(set(made["pages"].values()) | {"docs/index.html", "docs/search.html"})]
        (out / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                                         + "".join(f"  <url><loc>{xml_escape(f'https://{domain}/{u}')}</loc></url>\n" for u in urls) + "</urlset>\n", encoding="utf-8")
    return {**made, "versions": versions}


def foreign_assets(site: Path) -> list[str]:
    """Every place in the site where a page, sheet or script would load something from another address (``path: what``). Plain links (``<a href>``)
    and the canonical address are not loads; scripts under ``vendor/`` are third-party code checked when vendored (vendor/VENDOR.md)."""
    bad = []
    for f in sorted(site.rglob("*")):
        if not f.is_file() or f.suffix not in (".html", ".htm", ".svg", ".css", ".js", ".mjs"):
            continue
        p = f.relative_to(site).as_posix()
        text = f.read_text(encoding="utf-8", errors="replace")
        if f.suffix in (".html", ".htm", ".svg"):
            bad += [f"{p}: {m.group(0)[:120]}" for m in HTML_ASSET.finditer(text) if 'rel="canonical"' not in m.group(0)]
            bad += [f"{p}: {m.group(0)}" for m in CSS_ASSET.finditer(text)]
        elif f.suffix == ".css":
            bad += [f"{p}: {m.group(0)}" for m in CSS_ASSET.finditer(text)]
        elif not p.startswith("vendor/"):
            bad += [f"{p}: {m.group(0)}" for m in JS_ASSET.finditer(text)]
    return bad


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--tree", required=True, help="the folder tools/elements/cli.py dist wrote")
    ap.add_argument("--out", required=True)
    ap.add_argument("--strict", action="store_true", help="fail on a link to a file that does not exist")
    a = ap.parse_args(argv)
    trees = [t for t in sorted(Path(a.tree).glob("drishti-elements-*/")) if t.is_dir()]
    if not trees:
        raise SystemExit("render_site: no drishti-elements-<version> folder under " + a.tree)
    tree, out = trees[-1], Path(a.out)
    version = tree.name[len("drishti-elements-"):]
    cfg = site_config()
    shutil.rmtree(out, ignore_errors=True)
    made = render_site(out, version, tree, cfg.get("earlier_versions", []), cfg.get("domain", ""))
    for d, links in sorted(made["broken"].items()):
        print(f"render_site: {d}: no such file: {', '.join(links)}")
    bad = foreign_assets(out)
    if bad:
        raise SystemExit("render_site: the site would load from another address:\n" + "\n".join(bad))
    if a.strict and made["broken"]:
        return 1
    print(f"wrote {out} ({len(made['pages'])} documents, versions {', '.join(v['version'] for v in made['versions'])})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
