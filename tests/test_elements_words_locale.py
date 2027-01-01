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
"""Every fixed label goes through the words hook and has its Hindi (the complete second sample language)."""
import re
from pathlib import Path

import pytest

pytestmark = pytest.mark.static

ROOT = Path(__file__).resolve().parents[1]
# a literal shown to a person, written straight into a label position: the words hook (tx) was forgotten
BARE = re.compile(r"(?<![\w.-])(?:text|label|title|placeholder|'aria-label')\s*:\s*'([A-Z][a-z]+(?: [^'\\]*)?)'"
                  r"|\.textContent = '([A-Z][a-z]+(?: [^'\\]*)?)'|\b(?:announce|problem)\('([A-Z][a-z]+(?: [^'\\]*)?)'")
CALL = re.compile(r"\btx\('((?:[^'\\\n]|\\.)*)'")
KEY = re.compile(r"(?m)^  '(ui|grid):((?:[^'\\\n]|\\.)*)': '")


def sources():
    for f in sorted((ROOT / "elements").glob("*/src/*.js")):
        lib = f.parts[-3]
        if lib != "drishti-locale-hi":
            # comments hold examples, not labels
            yield lib, f, re.sub(r"(?m)^\s*(/\*[\s\S]*?\*/|//.*$)", "", f.read_text(encoding="utf-8"))


# the Hindi of the "ui:" labels is written once by its English text in the UI table (the library adds the "ui:" when it loads)
UI_TABLE = re.compile(r"(?ms)^const UI = \{\n(.*?)^\};")
UI_KEY = re.compile(r"(?m)^  '((?:[^'\\\n]|\\.)*)': '")


def keys(name: str, prefix: str) -> set:
    text = (ROOT / "elements" / "drishti-locale-hi" / "src" / name).read_text(encoding="utf-8")
    found = {m.group(2) for m in KEY.finditer(text) if m.group(1) == prefix}
    if prefix == "ui":
        table = UI_TABLE.search(text)
        found |= {m.group(1) for m in UI_KEY.finditer(table.group(1))} if table else set()
    return found


def test_no_library_outside_the_grid_writes_a_label_past_the_words_hook():
    bare = []
    for lib, f, text in sources():
        if lib.startswith("drishti-grid-"):            # the grid says its words through its own word table (checked below)
            continue
        for m in BARE.finditer(text):
            bare.append(f"{f.relative_to(ROOT)}: {next(g for g in m.groups() if g)}")
    assert bare == [], "say these through tx():\n" + "\n".join(bare)


def test_every_label_said_through_the_hook_has_its_hindi():
    said = {m.group(1) for _, _, text in sources() for m in CALL.finditer(text)}
    assert sorted(said - keys("drishti_hi-ui.js", "ui")) == []


def test_every_word_of_the_grids_table_has_its_hindi():
    table = (ROOT / "elements" / "drishti-grid-words" / "src" / "drishti_word-table.js").read_text(encoding="utf-8").split("WORD_TABLE = ")[1]
    words = set(re.findall(r"(?m)^  '((?:[^'\\\n]|\\.)*)',?$", table))
    assert len(words) > 100 and sorted(words - keys("drishti_hi-grid.js", "grid")) == []


def test_every_fixed_label_of_the_grid_is_in_its_word_table():
    said = {m.group(1) for _, _, text in sources() for m in re.finditer(r"\btg\(\s*'((?:[^'\\\n]|\\.)*)'", text)}
    table = (ROOT / "elements" / "drishti-grid-words" / "src" / "drishti_word-table.js").read_text(encoding="utf-8").split("WORD_TABLE = ")[1]
    words = set(re.findall(r"(?m)^  '((?:[^'\\\n]|\\.)*)',?$", table))
    assert len(said) > 150 and sorted(said - words) == []


def test_the_data_quality_words_have_their_hindi():
    said = {m.group(1) for _, _, text in sources() for m in re.finditer(r"\bwords\(\s*'((?:linked|grid)\.quality\.\w+)'", text)}
    text = (ROOT / "elements" / "drishti-locale-hi" / "src" / "drishti_hi-ui.js").read_text(encoding="utf-8")
    assert [k for k in sorted(said) if "'%s':" % k not in text] == []


# a sentence built from values by joining English pieces: said, announced, or written into a label position
COMPOSED = re.compile(r"\b(?:say|announce)\((?:[^;]*?)'[A-Za-z][^'\n]*[A-Za-z ]' \+|\b(?:say|announce)\([^;']*\+ '[^']*[A-Za-z]{3}|\btg\('[^']*'\) \+|\+ tg\("
                      r"|(?:why|label|heading|note|title|'aria-label'): (?:'[^'\n]*[A-Za-z]{3}[^'\n]*' \+|[\w.]+ \+ '[^'\n]*[A-Za-z]{3})")


def test_every_sentence_the_grid_composes_from_values_goes_through_the_words_hook():
    """Counts, sort and filter announcements and error sentences are one word-table entry with places (tg('Saved {n} changes', {n})), never English pieces
    joined around a value, so a language can order the words its own way."""
    joined = []
    for lib, f, text in sources():
        if not lib.startswith("drishti-grid-"):
            continue
        for n, line in enumerate(text.splitlines(), 1):
            if COMPOSED.search(re.sub(r"//.*$", "", line)):
                joined.append(f"{f.relative_to(ROOT)}:{n}: {line.strip()[:120]}")
    assert joined == [], "say these as one entry with {places} through tg(text, vars) or view.say(text, vars):\n" + "\n".join(joined)


def test_the_hindi_library_no_longer_lists_composed_sentences_as_english():
    readme = (ROOT / "elements" / "drishti-locale-hi" / "drishti_README.md").read_text(encoding="utf-8")
    assert "machine-prepared" in readme and "sentences the grid composes" not in readme

