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
import re
import sys
from pathlib import Path

import pytest

from conftest import ROOT

sys.path.insert(0, str(ROOT / "tools" / "elements"))
import names  # noqa: E402
import renamed  # noqa: E402

pytestmark = pytest.mark.static   # a quick file check: the gate runs it

COMMENT = re.compile(r"/\*.*?\*/|(?<![:\\'\"])//[^\n]*|\{#.*?#\}|<!--.*?-->", re.S)


# ---- the generic libraries know no domain  ----------------------------------------------------------
# Domain logic stays in its domain's pack, backend module and JS library (a host's own library). drishti-core,
# drishti-grid, drishti-chart, drishti-inputs and drishti-data carry generic hooks only (a tone, a threshold line, a server-computed
# figure, a kind a domain library registers), never a domain's words in their code: a risk measure's name, a risk kind, a regulatory
# rule. Comments and JSDoc are documentation and may use a domain's examples; so are the harness pages (the gallery's sample data). A
# threshold (`limit`, a row cap or a line a caller draws) is a generic hook and is not listed.
GENERIC = ("drishti-kernel", "drishti-values", "drishti-visual", "drishti-keys", "drishti-resize", "drishti-app", "drishti-tables", "drishti-grid-model", "drishti-grid-view", "drishti-grid-live", "drishti-chart-core", "drishti-chart-kinds", "drishti-chart-panels", "drishti-chart-vega", "drishti-chart-report", "drishti-inputs-core", "drishti-inputs-dates", "drishti-inputs-code", "drishti-inputs-more", "drishti-inputs-forms", "drishti-inputs-filters", "drishti-inputs-approval", "drishti-data-core", "drishti-data-rdp",
           "drishti-graph-core", "drishti-graph-table", "drishti-tree-core", "drishti-tree-grid", "drishti-tree-spans", "drishti-tree-decomposition", "drishti-events-core",
           "drishti-events-link", "drishti-views-spec", "drishti-views-core", "drishti-views-kinds")
DOMAIN_WORDS = re.compile(r"\b(?:VaR|VAR|var\d\d|ES|EEPE|EPE|PFE|MTM|DV01|FRTB|SIMM|P&L|[Ee]xposures?|[Bb]acktest\w*|Basel|[Tt]raffic light"
                          r"|[Nn]etting|[Cc]ounterpart(?:y|ies)|risk\.[a-z-]+)\b")
# Documentation only: the generated manifest names every library with its title; the generated icon data holds Rachana's closed set of icon names
# (counterparty, exposure among them: names as data, the one table of drishti-rachana's spec/1/icons.yaml, no logic).
DOMAIN_DOCS = {"drishti-kernel/src/drishti_manifest.js", "drishti-icons/src/drishti_icons-data.js"}


def _domain_words(text):
    code = COMMENT.sub(lambda m: "\n" * m.group(0).count("\n"), text)
    return [f"{n}: {line.strip()[:120]}" for n, line in enumerate(code.splitlines(), 1) if DOMAIN_WORDS.search(line)]


def test_the_generic_libraries_hold_no_domain_vocabulary():
    elements = ROOT / "elements"
    bad = []
    for lib in GENERIC:
        for p in sorted((elements / lib / "src").glob("*.js")) + sorted((elements / lib).glob("drishti_*.css")):
            rel = str(p.relative_to(elements))
            if rel in DOMAIN_DOCS or "harness" in p.name:
                continue
            bad += [f"{rel}:{hit}" for hit in _domain_words(p.read_text(encoding="utf-8"))]
    assert not bad, "domain words in a generic library: move the logic to the domain's library behind a generic hook\n" + "\n".join(bad)


def test_the_domain_words_check_finds_them_and_leaves_documentation_alone():
    assert _domain_words("if (k === 'risk.backtest') { zoom(); }")
    assert _domain_words("label: 'VaR 99%'")
    assert _domain_words("const exposure = rows.map(peak);")
    assert not _domain_words("/** The sum of VaR is not a VaR: a non-additive total is the server's. */\nconst total = server(cell);")
    assert not _domain_words("const limit = o.limit || 2000; const Source = o.EventSource;")
    assert all((ROOT / "elements" / d).is_file() for d in DOMAIN_DOCS)


# ---- nothing is loaded from a CDN ---------------------------------------------------------------------------------------------------
CDN = re.compile(r"cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com|code\.jquery\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.tailwindcss\.com")


def test_no_source_loads_anything_from_a_cdn():
    bad = []
    for folder in ("elements", "gallery", "css", "tools"):
        for p in sorted((ROOT / folder).rglob("*")):
            if p.is_file() and p.suffix in (".js", ".css", ".html", ".py") and p.name != "drishti_catalogue.js":
                bad += [f"{p.relative_to(ROOT)}: {m.group()}" for m in CDN.finditer(p.read_text(encoding="utf-8", errors="replace"))]
    assert not bad, "\n".join(bad)


# ---- one implementation of each thing, in the libraries --------------------------------------------------------------------------------
ONE = {
    "echarts": (re.compile(r"\becharts\s*\.\s*(?:init|getInstanceByDom|registerMap|connect|dispose|use)\b"), ("drishti-chart-core", "drishti-chart-kinds", "drishti-chart-panels", "drishti-chart-vega", "drishti-chart-report")),
    "live": (re.compile(r"\bnew\s+(?:[\w$.]*\.)?(?:EventSource|WebSocket|BroadcastChannel|SharedWorker)\b"), ("drishti-events-core", "drishti-events-link", "drishti-events-mock", "drishti-events-inspector")),
}


@pytest.mark.parametrize("rule", sorted(ONE))
def test_only_the_owning_library_keeps_the_implementation(rule):
    pattern, owners = ONE[rule]
    bad = []
    for p in sorted((ROOT / "elements").glob("*/src/*.js")):
        if p.parent.parent.name in owners:
            continue
        code = COMMENT.sub(lambda m: "\n" * m.group(0).count("\n"), p.read_text(encoding="utf-8"))
        bad += [f"{p.relative_to(ROOT)}: {line.strip()[:120]}" for line in code.splitlines() if pattern.search(line)]
    assert not bad, "\n".join(bad)


# ---- every library's look is in its style sheet ------------------------------------------------------------------------------
# A library draws its parts with class names of its own prefix; nearly all of them are styled by the shipped sheets (css/ and the
# library's own). A sheet cut short or overwritten (the grid's once lost all but its last block) leaves the component drawn bare: the
# share of its class names with no rule falls far below this floor. Class names that only mark a part for code are allowed under it.
PREFIXES = {"grid": "dg", "chart": "dc", "tree": "dt", "graph": "dn", "inputs": "di", "designer": "dd"}     # the family of libraries (drishti-<family>*) and its class prefix


@pytest.mark.parametrize("library", sorted(PREFIXES))
def test_a_library_styles_the_class_names_it_draws_with(library):
    sheets = list((ROOT / "css").glob("*.css")) + [p for p in (ROOT / "elements").glob("*/drishti_*.css") if "harness" not in p.name]
    defined = set(re.findall(r"\.([a-z][a-z0-9_-]*)", "".join(p.read_text(encoding="utf-8") for p in sheets)))
    src = "".join(p.read_text(encoding="utf-8") for p in (ROOT / "elements").glob("drishti-" + library + "*/src/*.js"))     # a family: the grid is five libraries
    used = set(re.findall(r"cls: '(%s(?:-[a-z0-9-]+)?)['\s]" % PREFIXES[library], src))
    missing = sorted(used - defined)
    assert used and len(missing) <= 0.2 * len(used), f"{library}: {len(missing)} of {len(used)} class names have no rule: {missing[:20]}"


# ---- drishti-events: one home per capability, and no host's words -------------------------------------------------------------------
# The names drishti-events replaced are gone everywhere, with no alias left behind (DESIGN.md, drishti-events); the reconnect timing and
# the stream parser are defined in drishti-events alone. The constructors of a live connection are the "live" rule above.
GONE = re.compile(r"\b(?:LiveClient|TransactionSink|pipeToGrid|FeedMonitor|feedBadge|SELECTION_EVENT)\b")
EVENTS_ONLY = re.compile(r"\b(?:class|function)\s+(?:Backoff|Heartbeat|parseSse|readSse)\b")


def test_what_drishti_events_replaced_is_gone_and_its_parts_have_one_home():
    bad = []
    for p in sorted((ROOT / "elements").glob("*/src/*.js")) + sorted((ROOT / "gallery").glob("drishti_gallery*.js")) + sorted((ROOT / "tests" / "elements").glob("*.mjs")):
        text = p.read_text(encoding="utf-8")
        bad += [f"{p.relative_to(ROOT)}: {m.group()}" for m in GONE.finditer(text)]
        if not p.parent.parent.name.startswith("drishti-events-"):
            bad += [f"{p.relative_to(ROOT)}: {m.group()}" for m in EVENTS_ONLY.finditer(text)]
    assert not bad, "\n".join(bad)


# drishti-events is for anyone's page and anyone's server: its files, the gallery's Eventing pages and the conformance vectors name no host's
# routes, settings keys, header names, error codes or vocabulary. Allowed: the library's own names (Drishti.elements, drishti_, drishti-events)
# and the copyright header.
HOST_WORDS = re.compile(r"/api/|/v\d+/|\bdrishti\.[a-z][a-z-]*\.[a-z]|X-Drishti-|\bDRS-\d|\b(?:Sutras?|mnemonics?|lakes?|packs?|blotters?|VaR|trades?|trading)\b")


def _events_files():
    libs = sorted((ROOT / "elements").glob("drishti-events*"))                  # the old name (a pack) and the libraries it was cut into
    return ([p for lib in libs for p in sorted(lib.rglob("*")) if p.is_file() and p.suffix in (".js", ".css", ".html")
             and "GENERATED by tools/elements/build.py" not in p.read_text(encoding="utf-8")[:900]]
            + [ROOT / "gallery" / "drishti_gallery-demos-events.js", ROOT / "tests" / "events" / "protocol-v1.json"])


def test_drishti_events_names_no_host():
    bad = []
    for p in _events_files():
        for n, line in enumerate(p.read_text(encoding="utf-8").splitlines(), 1):
            bad += [f"{p.relative_to(ROOT)}:{n}: {m.group()}" for m in HOST_WORDS.finditer(line)]
    assert not bad, "a host's word in drishti-events: make it an option or move it to the host's own code\n" + "\n".join(bad)


def test_the_host_words_check_finds_them():
    for s in ("fetch('/api/live')", "headers['X-Drishti-As-Of']", "'drishti.events.url'", "code: 'DRS-6011'", "the trade blotter", "a Sutra"):
        assert HOST_WORDS.search(s), s
    for s in ("Drishti.elements.events_core", "drishti_events-core.js", "drishti-events-core", "prices.fx.USDCAD", "wss://example.org/events"):
        assert not HOST_WORDS.search(s), s
    assert all(p.is_file() for p in _events_files())


# ---- one HTML escape, in drishti-core ------------------------------------------------------------------------------------------------
# escapeHtml (drishti-core, & < > " ') is the only way to escape markup: a second helper is how one of them once left out the double quote
# (an attribute-context hole). A hand-written escape is a chain of replaces to an entity, or a table of entities.
ENTITY = re.compile(r"&(?:amp|lt|gt|quot|apos|#39|#x27);")


def test_no_hand_written_html_escape_outside_drishti_core():
    bad = []
    files = [p for p in (ROOT / "elements").glob("*/src/*.js") if p.parent.parent.name not in ("drishti-kernel",)] + list((ROOT / "gallery").glob("*.js"))
    for p in sorted(files):
        code = COMMENT.sub(lambda m: "\n" * m.group(0).count("\n"), p.read_text(encoding="utf-8"))
        bad += [f"{p.relative_to(ROOT)}: {line.strip()[:120]}" for line in code.splitlines() if ENTITY.search(line)]
    assert not bad, "write no escape of your own, use escapeHtml of drishti-core:\n" + "\n".join(bad)


# ---- buttons: one widget (no-bespoke-UI rule) ----------------------------------------------------------------------------------------
# A screen draws a button with drishti-inputs' Button (`button(doc, {...})`, `<drishti-button>`) or ButtonGroup, never by hand. The gallery and
# the chart studio hold none. A library's own internals (a grid's toolbar, a picker's day cell) are built part by part: they are counted,
# the count only falls (lower HAND_MADE_IN_LIBRARIES when one moves onto Button) and a new one fails.
HAND_BUTTON = re.compile(r"\bh\(\s*[\w.]+,\s*'button'|\bel\(\s*'button'|createElement\(\s*'button'\s*\)|\bmake\(\s*\w+,\s*'button'|<button\b")
SCREENS = ["gallery/*.js", "elements/drishti-chart-core/src/drishti_chart-studio.js"]
HAND_MADE_IN_LIBRARIES = 164   # the count only falls: spans (drishti_spans-view.js), guarded action and form (drishti_guarded-action.js, drishti_form.js) and views forms (drishti_views-forms.js) use Button / buttonEl


def _hand_buttons(path):
    code = COMMENT.sub(lambda m: "\n" * m.group(0).count("\n"), path.read_text(encoding="utf-8"))
    return [f"{path.relative_to(ROOT)}: {line.strip()[:110]}" for line in code.splitlines() if HAND_BUTTON.search(line)]


def test_the_gallery_and_the_chart_studio_make_no_button_by_hand():
    bad = []
    for pattern in SCREENS:
        for p in sorted(ROOT.glob(pattern)):
            if p.name != "drishti_catalogue.js":
                bad += _hand_buttons(p)
    assert not bad, "draw it with drishti-inputs' button(doc, {...}) or ButtonGroup:\n" + "\n".join(bad)


def test_the_libraries_hand_made_buttons_only_fall():
    per = {p: _hand_buttons(p) for p in sorted((ROOT / "elements").glob("*/src/*.js")) if p.name != "drishti_button.js"}
    n = sum(len(v) for v in per.values())
    files = ", ".join(f"{p.relative_to(ROOT)} ({len(v)})" for p, v in per.items() if v)
    assert n <= HAND_MADE_IN_LIBRARIES, f"{n} hand-made buttons in the libraries, at most {HAND_MADE_IN_LIBRARIES}: use Button (drishti-inputs) or buttonEl (drishti-core) for the new one. Files holding them: {files}"


def test_the_hand_made_button_check_sees_each_form():
    for s in ["h(doc, 'button', { cls: 'x' })", "this.el('button', { cls: 'x' })", "doc.createElement('button')", "make(doc, 'button', 'x')", "'<button class=a>'"]:
        assert HAND_BUTTON.search(s), s
    assert not HAND_BUTTON.search("button(doc, { label: 'Go' })")


# ---- no entity address is written in a library ------------------------------------------------------------------------------------
# An entity's address (a trade, a position, a counterparty: "/v/<kind>/<id>") is the host's: the painter and the widgets ask the host's
# link hook (links.href, the live set's hrefOf) and draw what it answers; a library holds no address pattern, so moving a host changes
# one setting of the host.
ENTITY_ADDRESS = re.compile(r"""['"`]/v/|/v/['"`$]|/entity/|\{kind\}/\{id\}""")


def _entity_addresses(text):
    code = COMMENT.sub(lambda m: "\n" * m.group(0).count("\n"), text)
    return [f"{n}: {line.strip()[:120]}" for n, line in enumerate(code.splitlines(), 1) if ENTITY_ADDRESS.search(line)]


def test_no_library_source_holds_an_entity_address():
    elements, bad = ROOT / "elements", []
    for p in sorted(elements.glob("*/src/*.js")):
        if p.name != "drishti_manifest.js":
            bad += [f"{p.relative_to(elements)}:{hit}" for hit in _entity_addresses(p.read_text(encoding="utf-8"))]
    assert not bad, "an entity address in a library: ask the host's link hook (links.href / hrefOf)\n" + "\n".join(bad)


def test_the_entity_address_check_finds_a_pattern_and_leaves_documentation_alone():
    assert _entity_addresses("const a = drishtiUrl('/v/' + kind + '/' + id);")
    assert _entity_addresses("const a = `/v/${kind}/${id}`;")
    assert not _entity_addresses("/** the host's address, e.g. /v/trade/T1 */\nconst a = o.hrefOf(link);")


# ---- no silent catch -------------------------------------------------------------------------------------
# A promise whose failure is swallowed (`.catch(() => undefined)`, `.catch(() => {})`, `.catch(() => null)`) hid the 3D surface that never drew. Each one
# says its reason on the same line, as `silent: <why nothing needs to be shown>`; any other failure is shown in words on the panel.
SILENT_CATCH = re.compile(r"\.catch\(\s*\(\s*\w*\s*\)\s*=>\s*(?:undefined|null|\{\s*\})\s*\)")


def test_no_catch_swallows_a_failure_without_saying_why():
    bad = []
    for folder in ("elements", "gallery"):
        for f in sorted((ROOT / folder).rglob("*.js")):
            rel = f.relative_to(ROOT).as_posix()
            if "/src/" not in rel and folder == "elements" or "/vendor/" in rel or rel.endswith(".min.js"):
                continue
            for n, line in enumerate(f.read_text(encoding="utf-8").splitlines(), 1):
                if SILENT_CATCH.search(line) and "silent:" not in line:
                    bad.append(f"{rel}:{n}: {line.strip()[:110]}")
    assert not bad, "a catch that shows and says nothing needs `silent: <reason>` on its line, or a message on the panel:\n" + "\n".join(bad)


# ---- the radius tokens (Simple theme, phase B) --------------------------------------------------------
# One token, --d-radius-control, shapes buttons and text inputs (a pill in the ten older themes, 6px in Simple and Simple dark). A
# pill drawn on purpose (chip, count, switch, gauge) uses --d-radius-pill; the number 999px lives in the token sheet only.
SHEETS = lambda: [p for p in sorted(ROOT.rglob("*.css")) if ".git" not in p.parts and "node_modules" not in p.parts and "vendor" not in p.parts and "target" not in p.parts]  # noqa: E731
PX_RADIUS = re.compile(r"border-radius:\s*\d[\d.]*px")
# 4.0.0: every px radius is a --d-radius-<n> token (the same pixels in every theme); the ratchet is at zero and stays there.
PX_RADIUS_CEILING = 0


def test_the_control_radius_is_defined_only_in_the_token_sheet():
    tokens = ROOT / "css" / "drishti_tokens.css"
    for p in SHEETS():
        if p != tokens:
            assert "--d-radius-control:" not in p.read_text(encoding="utf-8"), p.name
    text = tokens.read_text(encoding="utf-8")
    first = text[:text.index(':root[data-theme="light"]')]
    assert "--d-radius-control: 999px;" in first
    for theme in ("simple", "simple-dark"):
        block = text[text.index(f':root[data-theme="{theme}"]'):]
        assert "--d-radius-control: 6px;" in block[:block.index("\n}")], theme


def test_no_999px_outside_the_token_sheet():
    bad = [f"{p.relative_to(ROOT)}:{n}" for p in SHEETS() if p.name != "drishti_tokens.css"
           for n, line in enumerate(p.read_text(encoding="utf-8").splitlines(), 1) if re.search(r"(?<![\d-])999px", line)]
    assert not bad, bad[:10]


def test_no_px_radius_literal_outside_the_token_sheet():
    n = sum(len(PX_RADIUS.findall(p.read_text(encoding="utf-8"))) for p in SHEETS() if p.name != "drishti_tokens.css")
    assert n <= PX_RADIUS_CEILING, f"{n} px radius literals: a radius is var(--d-radius-<n>) (or --d-radius-control / --d-radius-pill), never a number"
    longhand = re.compile(r"border-(?:top|bottom)-(?:left|right)-radius:\s*\d[\d.]*px")
    assert not [p.name for p in SHEETS() if p.name != "drishti_tokens.css" and longhand.search(p.read_text(encoding="utf-8"))]


# ---- 4.0.0: the nine old library names are gone, everywhere ---------------------------------------------------------------------------
#: The files that name the old libraries on purpose: the words of their removal (the changelog, the name table of the guide, the design and the README), the
#: migration kit and its tests (which plant old names to find them), the 3.6.0 baseline (recorded under the names of 3.6.0), the planted trees of the
#: module guard's tests, what is generated from the changelogs (the catalogue and the API reference), and the generated Angular kit, whose
#: selectors and contract keys are the custom elements' tags (<drishti-chart> is a tag, not the library of that name removed in 4.0.0).
OLD_NAMES_ALLOWED = ("CHANGELOG.md", "elements/drishti-kits/src/drishti_kits-angular.", "README.md", "docs/topics/installing.md", "docs/DESIGN.md", "docs/api/", "gallery/drishti_catalogue.js", "tests/baseline_v3_6_0/",
                     "tools/elements/migrate.py", "tools/docs/elements_catalogue.py", "tests/test_elements_migrate.py", "tests/test_elements_modules.py", "tests/test_elements_identity.py")


def test_no_old_library_name_is_left_anywhere():
    import subprocess
    sys.path.insert(0, str(ROOT / "tools" / "elements"))
    import migrate
    tree = migrate.Tree(ROOT / "elements")
    files = subprocess.run(["git", "-C", str(ROOT), "ls-files"], capture_output=True, text=True, check=True).stdout.split("\n")
    bad = []
    for rel in sorted(f for f in files if f and not f.startswith(OLD_NAMES_ALLOWED) and Path(f).suffix in migrate.TEXT and Path(f).suffix != ".json" and not re.fullmatch(r"elements/[^/]+/drishti_[a-z_]+\.js", f)):
        path = ROOT / rel
        if not path.is_file() or path.stat().st_size > migrate.MAX_BYTES:
            continue
        for f in migrate.scan_file(tree, path, rel, path.read_text(encoding="utf-8", errors="replace")):
            if f["kind"] in ("old-name", "part-entry") or (f["kind"] == "reach-in" and f["found"].split("/")[0] in migrate.OLD_MEMBERS):
                bad.append(f"{rel}:{f['line']}: {f['found']}")
    assert not bad, "an old library name (removed in 4.0.0; python3 tools/elements/migrate.py --scan . says what to name instead):\n" + "\n".join(bad[:40])


# ---- names not used: other companies' product names ---------------------------------------------------------------------------
# config/names-not-used.txt lists them (the only place they appear). Every tracked text file, file name and folder name is read, except
# vendor/, the released sections of a CHANGELOG (from the first section heading that carries a date) and the list's allow: and allow-line:
# entries. A name matches case-insensitively, with or without a space, hyphen or underscore between its words, as a whole word.
NAMES_FILE = names.NAMES_FILE
names_found = names.found


def tracked_files() -> dict[str, bytes]:
    import subprocess
    names = subprocess.run(["git", "-C", str(ROOT), "ls-files", "-z"], capture_output=True, check=True).stdout.decode("utf-8").split("\0")
    return {p: (ROOT / p).read_bytes() for p in names if p and (ROOT / p).is_file()}


def test_no_other_company_product_name_is_used():
    found = names_found(tracked_files(), names.rules_text(ROOT))
    assert not found, f"names listed in {NAMES_FILE} are used (describe the thing, not the product):\n  " + "\n  ".join(found[:40])


def test_the_names_check_finds_a_planted_name_and_spares_vendor_released_history_and_lookalikes():
    rules = "Ab Cd\nZq\nallow: old/\nallow-line: frozen copy"
    files = {"a.md": b"uses the ab-cd grid", "b.js": b"const x = window.abCd;", "c.js": b"class MakeAbCdApi {}", "d.txt": b"ZQ",
             "vendor/e.js": b"Ab Cd", "f/vendor/g.js": b"Ab Cd", "old/h.md": b"Ab Cd", "i.md": b"see the frozen copy of Ab Cd",
             "abcd-folder/j.txt": b"", "k.md": b"grab cdrom zqx abcde", "CHANGELOG.md": b"## 2.0.0 (unreleased)\n\n- fine\n\n## 1.0.0 (2026-01-01)\n\n- Ab Cd\n",
             "CHANGELOG2.md": b"## Unreleased\n\n- Ab Cd\n", "l.bin": b"\0Ab Cd"}
    found = names_found(files, rules)
    assert {f.split(":")[0] for f in found} == {"a.md", "b.js", "c.js", "d.txt", "abcd-folder/j.txt", "CHANGELOG2.md"}, found


def test_an_earlier_spelling_stands_only_in_the_table_the_alias_code_and_its_tests():
    found = renamed.old_spellings_found(tracked_files())
    assert not found, ("an earlier spelling of a grid option, method or event (RENAMED in drishti-grid-model; write the new name):\n  "
                       + "\n  ".join(found[:40]))


def test_the_earlier_spellings_check_finds_a_planted_one_and_spares_the_allowed_places():
    rs = [{"old": "oldName", "new": "newName", "kind": "column", "removed": "6.0.0"}, {"old": "applyTransaction", "new": "applyChanges", "kind": "method", "removed": "6.0.0"}]
    files = {"a.js": b"const c = { oldName: 1 };", "b.md": b"use `oldName`", "c.js": b"m.oldNameX(); x.applyTransaction(t);",
             "vendor/d.js": b"oldName", "tests/elements/renamed.test.mjs": b"oldName", "e.js": b"oldName(tx) { deprecated('oldName', 'newName', '6.0.0'); }",
             "CHANGELOG.md": b"## 5.0.0 (unreleased)\n\n- fine\n\n## 4.0.0 (2026-01-01)\n\n- oldName\n",
             "f.md": b"x\n" + renamed.BEGIN.encode() + b"\n| `oldName` | `newName` |\n" + renamed.END.encode() + b"\n"}
    assert {f.split(":")[0] for f in renamed.old_spellings_found(files, rs)} == {"a.js", "b.md"}
