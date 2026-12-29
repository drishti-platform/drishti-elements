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


"""The containment suite's case files: loading, header parsing and validation against vocabulary.json (the Node self-test reads the same file).

A case is one file under cases/<family>/: a .js bundle (worker and frame families) whose header lines `// @field: value` describe it, or a
.json document (setup and server families) with the same fields as keys. The id is the file name without its extension."""
from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from pathlib import Path

SUITE = Path(__file__).resolve().parents[1]
CASES = SUITE / "cases"


def vocabulary() -> dict:
    return json.loads((SUITE / "vocabulary.json").read_text(encoding="utf-8"))


@dataclass
class Case:
    id: str
    family: str
    cls: str
    attack: str
    expect: list[str]
    path: Path
    wait: int = 3000
    query: str = ""
    harness: str = ""
    browsers: list[str] = field(default_factory=list)
    setup: list[str] = field(default_factory=list)
    data: dict = field(default_factory=dict)      # the whole document of a .json case

    @property
    def blocking(self) -> bool:
        return self.cls == "blocking"

    def text(self) -> str:
        return self.path.read_text(encoding="utf-8")


def split(value: str) -> list[str]:
    return [p.strip() for p in str(value or "").split(";") if p.strip()]


def parse(path: Path) -> Case:
    if path.suffix == ".json":
        meta = json.loads(path.read_text(encoding="utf-8"))
    else:
        meta = dict(re.findall(r"^// @(\w+): ?(.*)$", path.read_text(encoding="utf-8"), re.M))
    return Case(id=str(meta.get("case", "")), family=str(meta.get("family", "")), cls=str(meta.get("class", "")), attack=str(meta.get("attack", "")),
                expect=split(meta.get("expect", "")), path=path, wait=int(meta.get("wait") or 3000), query=str(meta.get("query") or ""),
                harness=str(meta.get("harness") or ""), browsers=[b.strip() for b in str(meta.get("browsers") or "").split(",") if b.strip()],
                setup=split(meta.get("setup", "")), data=meta if path.suffix == ".json" else {})


def problems(c: Case, voc: dict | None = None) -> list[str]:
    """Why a case file is not valid (empty when it is)."""
    voc = voc or vocabulary()
    out = []
    raw = json.loads(c.path.read_text(encoding="utf-8")) if c.path.suffix == ".json" else dict(re.findall(r"^// @(\w+): ?(.*)$", c.text(), re.M))
    for f in voc["fields"]["required"]:
        if f not in raw:
            out.append(f"{c.path.name}: no `{f}`")
    if c.id != c.path.stem:
        out.append(f"{c.path.name}: case id {c.id!r} is not the file name")
    if c.family not in voc["families"] or c.path.parent.name != c.family:
        out.append(f"{c.path.name}: family {c.family!r} unknown or not its folder")
    if c.cls not in voc["classes"]:
        out.append(f"{c.path.name}: class {c.cls!r} unknown")
    if not c.attack.strip():
        out.append(f"{c.path.name}: no attack text")
    exact, pref = set(voc["expect"]["exact"]), tuple(voc["expect"]["prefixed"])
    for e in c.expect:
        if e not in exact and not e.startswith(pref):
            out.append(f"{c.path.name}: unknown expectation {e!r}")
    if c.harness and c.harness not in voc["harness"]:
        out.append(f"{c.path.name}: unknown harness hook {c.harness!r}")
    for b in c.browsers:
        if b not in voc["browsers"]:
            out.append(f"{c.path.name}: unknown browser {b!r}")
    if c.path.suffix == ".js":
        for ph in set(re.findall(r"__[A-Z]+__", c.text())):
            if ph not in voc["placeholders"]:
                out.append(f"{c.path.name}: unknown placeholder {ph}")
    return out


def load(only: set[str] | None = None, families: set[str] | None = None) -> list[Case]:
    """Every case, in file order; `only` matches an id or an id prefix (W01 matches W01-worker-network and W01b-nested-worker)."""
    out = []
    for p in sorted(CASES.glob("*/*")):
        if p.suffix not in (".js", ".json"):
            continue
        c = parse(p)
        if families and c.family not in families:
            continue
        if only and not any(c.id == o or c.id.startswith(o) for o in only):
            continue
        out.append(c)
    return out


def substitute(text: str, values: dict[str, str]) -> str:
    """Put the run's names into a worker bundle (the placeholders of vocabulary.json)."""
    for k, v in values.items():
        text = text.replace(k, v)
    return text
