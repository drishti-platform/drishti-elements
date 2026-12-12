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

"""Elements is the same Elements: the baseline recorded from v3.6.0 (tools/elements/baseline.py, tests/baseline_v3_6_0/) and the move proof
(tools/elements/moved.py), asserted on the tree being tested (package M00a of the 3.7.0 modularization).

What each test shows, and what a later package may change without touching it:

* the API surface of each of the 10 bundles and 16 part files (the old names answer with the same names of the same types);
* the TypeScript declarations as the distribution writes them (names may be added, none changed or removed);
* every style sheet byte for byte (the old sheets, whether kept or generated from the fine ones);
* every bundle within 2% of its 3.6.0 size, and the eager closures (JS, sheets, engine) the same;
* every module body of 3.6.0 present, identical, in the tree (``moved.py``), except the modules the package lists in
  ``tests/baseline_v3_6_0/changes.txt`` (empty at 3.6.0; each package that changes a body adds the module there, with its package);
* the side effects of loading each bundle and part, in a browser (the custom elements it defines, the names it adds to ``window`` and
  ``Drishti``, the observers, the listeners and the timers it starts).

The move proof's own tests plant a violation and show it caught."""
import json
import shutil
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools" / "elements"))
import baseline  # noqa: E402
import moved  # noqa: E402

FIX = ROOT / "tests" / "baseline_v3_6_0"
TOL = baseline.SIZE_TOLERANCE


def fixture(name: str):
    return json.loads((FIX / name).read_text(encoding="utf-8"))


def allowed() -> set[str]:
    files = [FIX / "changes.txt"] + sorted((FIX / "changes.d").glob("*.txt"))   # changes.d: one file per package (a new package adds its own file, so none conflict)
    return {ln.split("#")[0].strip() for f in files if f.is_file() for ln in f.read_text(encoding="utf-8").splitlines() if ln.split("#")[0].strip()}


#: What an old name that is a pack of several libraries may weigh beyond the 2% (it carries one wrapper for each member, about 1.5 KB, and the lines that
#: import across libraries; for drishti-core, M04, also the bullet bar, 5.4 KB, which the chart held). Measured at M04: +24.9 KB. A page that names the old
#: name pays it once; a page that names the fine libraries pays only the wrappers of the ones it loads. Only a package that adds a member may raise it.
PACK_GROWTH = {"drishti-core": 26000, "drishti-chart": 10000}   # M06: the chart, a pack of four, measured +9.3 KB
#: A lazy part that became a library is one file of the library and the old key's stub (M06: the chart's report part, +1.5 KB; a part's wrapper reads one name more of the kernel)
PART_CSS_GROWTH = {"drishti-views:overlays": 2800}   # i10b E5-3: the sheet of the card of a mark and of the star menu (+2.7 KB)
PART_GROWTH = {"drishti-views:overlays": 11100, "drishti-views:makers": 5500, "drishti-chart:report": 11500, "drishti-chart:geo": 12500, "drishti-events:inspector": 500, "drishti-events:mock": 600, "drishti-events:worker": 450, "drishti-inputs:approval": 200, "drishti-views:pages": 250, "drishti-views:board": 100, "drishti-views:dense": 400, "drishti-views:tabletools": 500}   # i10b E5-3: the overlays part holds the card of a mark and the star menu of bookmarks (+11 KB, 3 KB of sheet; not split, they share the part's dialog, focus trap and sheet code); i10b P4: the second builder folds in (histogram, scatter, heatmap without by: +2.3 KB in the report part) and the pivot tools (+1 KB in makers); i10b chart17: the report part holds the one option builder of a chart panel (+7.4 KB: the panel adapter, the calendar, the tone colours, the mount shared by a report visual and a chart panel) and the makers part draws a chart panel through it (+4.0 KB); M12: the narrowed imports name the library each name comes from, a few bytes a line; M06: geo, +0.3 KB, takes the finite-number test from the kernel; M07: the part is the alias stub of drishti-maps, its 13 KB are the library


#: A library whose eager closure is meant to SHRINK (a requires named in fine libraries): it may weigh less than in 3.6.0, never more. M11: the designer
#: stood on the old core, inputs and tree packs (and through the tree, the grid and the chart engine); now on the seven libraries it uses.
LEANER = {"drishti-designer"}

#: Bytes a library may have grown since 3.6.0 by a CAPABILITY of the grid track (not by a move): {library: bytes}, each with its package. Only the
#: grid track adds to it; the modularization adds nothing. A name that is a pack carries the growth of its members.
GROWTH = {"drishti-grid-model": 23_500,   # i10b grid3 E38: +6,500 (the look: theme parameters, any row height, class rules as data); grid parity E02: the row-model contract and registry (+ the memory datasource's filters)
          "drishti-grid": 59_500,         # i10b grid1 E10/E22/E29/E21: +8,000 (median, percentiles, weighted average, compound filters, relative dates, parent-id trees, the pager's state); i10b grid3 E38: +6,500 (the look, in the model and the view); i10b grid3 E32: +5,000 (sparkline kinds, markers, tooltips); i10b grid2 E14: +5,000 for clipboard II (cut, repeat-paste, several ranges, processors, the part drishti-grid-clipboard in a closure that holds it); i10b grid3 E15, E16: +2,500 (the workbook, CSV and server-file methods of the model, the one CSV writer's options, zipStore's deflated entries, the menu item); i10b grid1 E21: +2,500 for state II (open groups, selection, ranges, scroll, details); i10b grid1 E09: +4,000 for the group footers, wide group rows and the grand row; i10b grid slice: +4,500 for the pinned bottom rows and the sticky rows (grid parity E03, E04, E08: the recycled body, the columnar glue the pack carries, the window row model and the pager (members of the pack): what a closure that holds the grid pack weighs beyond the 2%
          "drishti-data": 32_500}         # i10b grid1 E22: +1,000 (the compound filter and relative dates in the neutral filter and the protocol's tree); grid parity E04 to E06: the old name is a pack of drishti-data-core, which holds the columnar vectors and kernels (data-columnar folded in), the query kernels and the Arrow stream; i10b: +2,500 for the neutral filter tree in toRdpFilter (the one converter of a linked page)


#: 3.9.0: the two themes simple and simple-dark: the token sheet grew 6,108 bytes (every closure that holds drishti-core's sheet) and the generated theme table
#: (every theme repeats the whole token set) and the tints 7,032 bytes (every bundle and closure that holds the kernel).
THEMES_GROWTH = {"js": 7_700, "css": 6_200}
#: i10b Simple phase B: +600 bytes of JS in the generated theme table (--d-radius-control in 12 themes).
#: i10b: the kernel's generated manifest names each new library (drishti-linked: a line of about 200 bytes in every closure that holds the kernel; the tree closure had 99 bytes to spare)
MANIFEST_GROWTH = 2_200   # i10b linked and live S1: +1,000 for the coordinator option of linkGrid in the kernel (a closure that holds the kernel); i10b item 24: +700 for the one-line reasons on the silent catches that stay (the kernel's clipboard copy sits in the graph and tree closures)


#: i10b S3: the time strip face of the AsOf control (drishti-app's drishti_asof.js, +4.3 KB, the kernel manifest and the painter's lines, ~1 KB, and drishti_asof-strip.css, a new sheet beside drishti_asof.css, +2.6 KB; drishti-values' asOfWords, +0.4 KB):
#: in every closure that holds the app.
STRIP_GROWTH = {"js": 5_600, "css": 2_700}

#: i10b keys17 (ViewModel contract 1.7, the report words): a cell's bar, colour scale and icon, a metric's series, a gauge's min and tone (drishti-views-core and -kinds),
#: and the formats amount, share and pct with maxDecimals and scaleUpTo (drishti-values): every bundle and closure that holds the views or the values.
REPORT17_GROWTH = {"js": 3_600, "css": 400}


def near(now: int, then: int, extra: int = 0) -> bool:
    return abs(now - then) <= max(1, int(then * TOL)) + extra


@pytest.mark.static
def test_the_baseline_covers_every_library_and_part():
    recorded = fixture("api_surface.json")
    assert len(recorded) == 26, sorted(recorded)
    for key in recorded:                                       # an old name is still there, whatever else was added
        assert key in baseline.bundle_files(ROOT), f"{key} is no longer a library or part of the manifest (3.7.0 keeps every old name)"


@pytest.mark.static
def test_every_old_name_answers_with_the_same_api():
    now, then = baseline.api_surface(ROOT), fixture("api_surface.json")
    problems = []
    for key, names in then.items():
        got = now.get(key, {})
        problems += [f"{key}: {n} is {names[n]} in 3.6.0 and {got.get(n, 'missing')} now" for n in names if got.get(n) != names[n]]
    assert not problems, "\n".join(problems[:30])


def only_added(then: str, now: str, elsewhere: frozenset = frozenset()) -> bool:
    """The declarations of 3.6.0 are all there, unchanged and in order; a package may ADD (a new export of the core: the registry)."""
    import difflib
    import re
    # E07: serverSideSource's options grew (source, date, asOf, arrow, Arrow); the 3.6.0 line is the one before them
    # i10b E09: a footer is a third kind of display row (the option groupFooters)
    now = now.replace("kind: ('leaf' | 'group' | 'footer');", "kind: ('leaf' | 'group');")
    now = re.sub(r"; source: string; date: string; asOf: string; arrow: boolean; Arrow: [^;}]+", " ", now)
    # 3.8.1: the id of a record is a link to the full page: gridColumns takes the host's hrefOf and a record panel opens as a peek (hover, focus, long press); the 3.6.0 line is the one without them
    now = re.sub(r", hrefOf\?: \(\(a0: \{ kind: string; id: string \}\) => string \| null\)", "", now)
    now = now.replace("open(row: Record<string, any>, peeked?: boolean): void;", "open(row: Record<string, any>): void;")
    now = now.replace("/** Opens a row's record panel (pinned: it docks beside the grid and stays until it is closed). */", "/** Opens a row's record panel. */")
    # i10b grid3 E15: toCsv's options grew (quote, eol, decimal, heading) and zipStore takes an entry already deflated (method, size, crc); the 3.6.0 line is the one before them
    now = now.replace("; quote: ('needed' | 'all'); eol: ('crlf' | 'lf'); decimal: string; heading: boolean", "").replace("; method: number; size: number; crc: number", "")
    # i10b grid3 E32: sparklineCell's description says what kind and markers pick; the 3.6.0 line is the first sentence
    now = now.replace(" `kind` picks the line (the default), an area, columns or win/loss squares; `markers` marks the last point, the extremes or every point; the figures are tooltips.", "")
    # i10b grid1 E22/E10: passes and rowFilter take the clock a relative date is read by (ctx); aggFunc's description names the median, the percentiles and the weighted average
    now = now.replace(", ctx?: { now: Date }", "").replace("; median and p0..p100 over the members; wavg with a weight column", "")
    # M02a: register()'s options gained three optional fields; a line is the 3.6.0 line once they are taken out
    now = re.sub(r"(?:uses|provides|legacy): [^;]+; ", "", now)
    # the header of a declaration file names the library and the Elements version of its release: the baseline's 3.6.0 is this release's 3.7.0
    then = re.sub(r"(drishti-[\w-]+) 3\.6\.0", r"\1 " + json.loads((ROOT / "elements" / "drishti_elements.json").read_text(encoding="utf-8"))["elements"], then)
    # M03: an old name that is a pack declares its members' names in the members' order, not the old single index's: every line of 3.6.0 is
    # there as many times as before (a name added or a block moved is no change of meaning; a name lost or changed is)
    from collections import Counter
    words = lambda s: [ln for ln in s.splitlines() if not ln.startswith("/** Starts drishti-")]      # noqa: E731  (an install's one-line description)
    # M04: a name that moved to another library (the bullet bar went from the chart to drishti-visual) is declared there, and the old library
    # re-exports it: a line of 3.6.0 that is in the declarations of another library of this tree is not lost
    return not [ln for ln in (Counter(words(then)) - Counter(words(now))) if ln not in {re.sub(r"(?:uses|provides|legacy): [^;]+; ", "", e) for e in elsewhere}]


@pytest.mark.static
def test_the_declarations_are_the_same():
    now = baseline.declarations(ROOT)
    problems = []
    for f in sorted((FIX / "declarations").rglob("*.d.ts")):
        rel = "elements/" + f.relative_to(FIX / "declarations").as_posix()
        elsewhere = frozenset(ln for other, text in now.items() if other != rel for ln in text.splitlines())
        if not only_added(f.read_text(encoding="utf-8"), now.get(rel) or "", elsewhere):
            problems.append(rel)
    assert not problems, "declarations differ from 3.6.0: " + ", ".join(problems)


@pytest.mark.static
def test_every_style_sheet_is_the_same_byte_for_byte():
    now, then = baseline.sheets(ROOT), fixture("sheets.json")
    assert not [p for p in then if now.get(p) != then[p]], "sheets differ from 3.6.0: " + ", ".join(p for p in then if now.get(p) != then[p])


@pytest.mark.static
def test_sizes_and_closures_stay_within_two_percent():
    now, then = baseline.closures(ROOT), fixture("closures.json")
    problems = []
    for lib, want in then.items():
        got = now.get(lib)
        if got is None:
            problems.append(f"{lib}: gone")
            continue
        extra = sum(PACK_GROWTH.get(n, 0) + GROWTH.get(n, 0) for n in want["requires"] + [lib])             # the packs this name carries (itself and what it requires)
        for k in ("bundle", "closure_js", "closure_css", "closure_engine"):
            if lib in LEANER and k.startswith("closure") and got[k] <= want[k]:
                continue
            if not near(got[k], want[k], (extra + THEMES_GROWTH["js"] + MANIFEST_GROWTH + STRIP_GROWTH["js"] + REPORT17_GROWTH["js"]) if k in ("bundle", "closure_js") else (THEMES_GROWTH["css"] + STRIP_GROWTH["css"] + REPORT17_GROWTH["css"] if k == "closure_css" else 0)):
                problems.append(f"{lib}.{k}: {got[k]} against {want[k]} in 3.6.0")
        for part, w in want["parts"].items():
            g = got["parts"].get(part)
            if g is None or not near(g["js"], w["js"], PART_GROWTH.get(f"{lib}:{part}", 0)) or not near(g["css"], w["css"], PART_CSS_GROWTH.get(f"{lib}:{part}", 0)):
                problems.append(f"{lib}:{part}: {g} against {w} in 3.6.0")
    assert not problems, "\n".join(problems)


@pytest.mark.static
def test_every_module_body_of_3_6_0_is_in_the_tree():
    lost = moved.missing(fixture("bodies.json"), moved.bodies_of_tree(ROOT), allowed())
    assert not lost, "module bodies of 3.6.0 changed or lost (a package lists the modules it may change in its own file tests/baseline_v3_6_0/changes.d/<package>.txt): " + ", ".join(lost)


@pytest.mark.static
def test_the_recorded_bodies_are_the_tag_when_the_tag_is_here():
    import subprocess
    if subprocess.run(["git", "-C", str(ROOT), "rev-parse", "-q", "--verify", "refs/tags/v3.6.0"], capture_output=True).returncode != 0:
        pytest.fail("the tag v3.6.0 is not in this clone: fetch the tags (git fetch --tags); the move proof reads the baseline from it")
    assert moved.bodies_of_ref("v3.6.0", ROOT) == fixture("bodies.json")


def planted(tmp_path: Path) -> Path:
    """A copy of the modules (just the sources) in which one 3.6.0 module is moved, one is changed and one is deleted."""
    for f in ROOT.glob(moved.GLOB):
        d = tmp_path / f.relative_to(ROOT)
        d.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(f, d)
    return tmp_path


@pytest.mark.static
def test_the_move_proof_accepts_a_move_and_new_import_lines(tmp_path):
    tree = planted(tmp_path)
    src = tree / "elements/drishti-kernel/src/drishti_util.js"
    text = src.read_text(encoding="utf-8")
    other = tree / "elements/drishti-inputs/src/drishti_util-moved.js"
    head = moved.HEADER.match(text).group(0)                  # the licence header stays first; the imports and exports are other lines
    other.write_text(head + "import { x } from './drishti_other.js';\nexport { y };\n" + text[len(head):], encoding="utf-8")
    src.unlink()
    assert not moved.missing(fixture("bodies.json"), moved.bodies_of_tree(tree), allowed()), "a moved module, with other import and export lines, is a move"


@pytest.mark.static
def test_the_move_proof_catches_a_changed_a_lost_and_a_comment_edited_module(tmp_path):
    tree = planted(tmp_path)
    changed, lost, commented = ("elements/drishti-core/src/drishti_figure.js", "elements/drishti-core/src/drishti_dom.js", "elements/drishti-core/src/drishti_parse.js")
    now = lambda ref: next((tree / "elements").glob("*/src/" + Path(ref).name))       # noqa: E731  (where a 3.6.0 module is now: its library may have changed)
    now(changed).write_text(now(changed).read_text(encoding="utf-8") + "\nconst planted = 1;\n", encoding="utf-8")
    now(lost).unlink()
    now(commented).write_text(now(commented).read_text(encoding="utf-8").replace("/**", "/** ", 1), encoding="utf-8")
    got = moved.missing(fixture("bodies.json"), moved.bodies_of_tree(tree), allowed())
    assert set(got) == {changed, lost, commented}, got
    assert moved.missing(fixture("bodies.json"), moved.bodies_of_tree(tree), allowed() | {changed, lost, commented}) == [], "an allowed module is not reported"


@pytest.mark.static
def test_the_move_proof_tool_exits_one_on_a_loss(tmp_path):
    import subprocess
    tree = planted(tmp_path)
    (tree / "elements/drishti-kernel/src/drishti_dom.js").unlink()
    cmd = [sys.executable, str(ROOT / "tools/elements/moved.py"), "--against", str(FIX / "bodies.json"), "--tree", str(tree), "--allow-file", str(FIX / "changes.txt"), "--allow-dir", str(FIX / "changes.d")]
    r = subprocess.run(cmd, capture_output=True, text=True)
    assert r.returncode == 1 and "drishti_dom.js" in r.stderr, r.stderr
    assert subprocess.run(cmd[:-4] + ["--tree", str(ROOT)] + cmd[-4:], capture_output=True, text=True).returncode == 0


@pytest.mark.spread
def test_loading_each_old_bundle_does_what_it_did_in_3_6_0(browsers):
    now = browsers.run(baseline.side_effects(browsers, ROOT))
    then = fixture("side_effects.json")
    # M03: an old name that is a pack registers the libraries it holds as themselves too (their globals and registry keys); nothing else differs
    held = {m for lib in json.loads((ROOT / "elements" / "drishti_elements.json").read_text(encoding="utf-8"))["libraries"].values()
            for m in (lib.get("legacy") or []) + [a for p in (lib.get("parts") or {}).values() for a in p.get("alias") or []]}
    def without_members(side):
        side = dict(side or {})
        side["libs"] = [x for x in side.get("libs") or [] if x not in held]
        side["elements"] = [x for x in side.get("elements") or [] if "drishti-" + x.replace("_", "-") not in held]
        side["elements"] = [x for x in side["elements"] if x != "registry"]      # M08: the first library that adds to a registry point creates its table
        side["ce"] = sorted(side.get("ce") or [])        # M05: the elements are defined by the library each belongs to, in the order the libraries load, not in the old file's order
        return side
    problems = [f"{k}: {now.get(k)} against {v} in 3.6.0" for k, v in then.items() if without_members(now.get(k)) != without_members(v)]
    assert not problems, "\n".join(problems[:10])


@pytest.mark.spread
def test_side_effects_are_stable_across_two_loads(browsers):
    assert browsers.run(baseline.side_effects(browsers, ROOT)) == browsers.run(baseline.side_effects(browsers, ROOT))
