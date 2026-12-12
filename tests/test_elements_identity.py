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

"""Elements is the same Elements: the module bodies recorded from v3.6.0 (tests/baseline_v3_6_0/bodies.json) and the move proof (tools/elements/moved.py),
asserted on the tree being tested: every module body of 3.6.0 is in the tree, identical, in some module (a move is a move), except the modules
``tests/baseline_v3_6_0/changes.txt`` lists (each with its package). The nine old library names were removed in 4.0.0; their API, sheet and size
identity tests went with them.

The move proof's own tests plant a violation and show it caught."""
import json
import shutil
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools" / "elements"))
import moved  # noqa: E402

FIX = ROOT / "tests" / "baseline_v3_6_0"


def fixture(name: str):
    return json.loads((FIX / name).read_text(encoding="utf-8"))


def allowed() -> set[str]:
    files = [FIX / "changes.txt"] + sorted((FIX / "changes.d").glob("*.txt"))   # changes.d: one file per package (a new package adds its own file, so none conflict)
    return {ln.split("#")[0].strip() for f in files if f.is_file() for ln in f.read_text(encoding="utf-8").splitlines() if ln.split("#")[0].strip()}


@pytest.mark.static
def test_every_module_body_of_3_6_0_is_in_the_tree():
    lost = moved.missing(fixture("bodies.json"), moved.bodies_of_tree(ROOT), allowed())
    assert not lost, "module bodies of 3.6.0 changed or lost (a package lists the modules it may change in tests/baseline_v3_6_0/changes.txt): " + ", ".join(lost)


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
    other = tree / "elements/drishti-inputs-core/src/drishti_util-moved.js"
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
    assert subprocess.run(cmd[:-6] + ["--tree", str(ROOT)] + cmd[-4:], capture_output=True, text=True).returncode == 0
