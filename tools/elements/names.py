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
"""Names not used: other companies' product names this repository does not carry, listed in ``config/names-not-used.txt`` (the only place they
appear). One reader of the list for the guard test (``tests/test_elements_guards.py``) and for the gallery's catalogue, which leaves out a
released changelog entry that holds one (the CHANGELOG itself keeps its released sections as they were).

A name matches case-insensitively, with or without a space, hyphen or underscore between its words, as a whole word (a capital letter may start
or end it inside a longer identifier). Not read: anything under a ``vendor/`` folder, the released sections of a CHANGELOG (from the first
section heading that carries a date), and the list's ``allow:`` (a path prefix) and ``allow-line:`` (a line holding that text) entries."""
from __future__ import annotations

import re
from pathlib import Path

NAMES_FILE = "config/names-not-used.txt"
DATED_HEADING = re.compile(r"^## .*\d{4}-\d{2}-\d{2}", re.M)


def rules_text(root: Path) -> str:
    f = root / NAMES_FILE
    return f.read_text(encoding="utf-8") if f.is_file() else ""


def rules(text: str) -> tuple[re.Pattern | None, re.Pattern | None, list[str], list[str]]:
    """(the pattern of every name, a quick lower-case bytes pattern for a first look at a file, the allowed path prefixes, the allowed line texts)."""
    pats, quick, allow, allow_line = [], [], [], []
    for raw in text.splitlines():
        line = raw.split("  #")[0].strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("allow:"):
            allow.append(line[len("allow:"):].strip())
        elif line.startswith("allow-line:"):
            allow_line.append(line[len("allow-line:"):].strip())
        else:
            words = re.split(r"[\s_-]+", line)
            quick.append(b"[ _-]?".join(re.escape(w.lower().encode("utf-8")) for w in words))
            body = r"[\s_-]?".join(re.escape(w) for w in words)
            pats.append(r"(?:(?<![A-Za-z0-9])|(?<=[a-z0-9])(?=[A-Z]))(?i:" + body + r")(?![a-z0-9])")
    if not pats:
        return None, None, allow, allow_line
    return re.compile("|".join(pats)), re.compile(b"|".join(quick)), allow, allow_line   # quick: a first look at a whole file, lower-cased bytes


def holds_a_name(text: str, rules_of: str) -> bool:
    pattern = rules(rules_of)[0]
    return bool(pattern and pattern.search(text))


def found(files: dict[str, bytes], rules_of: str) -> list[str]:
    """``path:line: name`` for every listed name in the files' names and texts (files: path -> bytes)."""
    pattern, quick, allow, allow_line = rules(rules_of)
    out: list[str] = []
    if pattern is None:
        return out
    for path in sorted(files):
        if path == NAMES_FILE or "/vendor/" in "/" + path or any(path.startswith(a) for a in allow):
            continue
        m = pattern.search(path)
        if m:
            out.append(f"{path}: the file name holds {m.group(0)!r}")
        data = files[path]
        if b"\0" in data[:8192] or not quick.search(data.lower()):
            continue
        try:
            text = data.decode("utf-8")
        except UnicodeDecodeError:
            continue
        if Path(path).name.upper().startswith("CHANGELOG"):
            d = DATED_HEADING.search(text)
            text = text[:d.start()] if d else text
        if not pattern.search(text):
            continue
        for n, line in enumerate(text.splitlines(), 1):
            m = pattern.search(line)
            if m and not any(a in line for a in allow_line):
                out.append(f"{path}:{n}: {m.group(0)!r}")
    return out
