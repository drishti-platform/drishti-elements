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
"""Drishti Elements for other applications (docs/topics/installing.md).

    python3 tools/elements/cli.py pack --libs kernel,grid-view,chart-core [--theme dark] [--out DIR] [--no-engines] [--maps world,USA] [--with-uses] [--data]
    python3 tools/elements/cli.py dist [--out DIR] [--since EARLIER_RELEASE]
    python3 tools/elements/cli.py sign --zip ZIP [--key PATH]
    python3 tools/elements/cli.py verify --zip ZIP [--sig SIG] --pub drishti-elements-signing.pub

pack writes one JavaScript file and one style sheet with the named libraries; dist writes the release tree and its zip; sign writes the zip's
detached signature and public key for a build of your own (tools/elements/sign.py); verify checks a zip against them. Official releases are
checked with SHA256SUMS.txt.
Nothing is published anywhere: the outputs are files for an application's own folder or a release archive."""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import dist  # noqa: E402
import pack as packer  # noqa: E402
import sign as signer  # noqa: E402

DEFAULT_OUT = dist.ROOT / "dist"
EXAMPLES = ("examples:\n  python3 tools/elements/cli.py pack --libs grid-view,chart-core --maps world,USA,CAN --out build/app-vendor\n"
            "  python3 tools/elements/cli.py dist --out dist --since ../releases/drishti-elements-3.6.0\n"
            "  python3 tools/elements/cli.py verify --zip drishti-elements-5.0.0.zip --pub drishti-elements-signing.pub\n"
            "Exit codes: 0 written (verify: the signature matches), 1 refused (an unknown library, no key, a signature that does not match), 2 usage.")


def human(n: int) -> str:
    return f"{n / 1048576:.1f} MB" if n >= 1048576 else f"{n / 1024:.0f} KB"


def cmd_pack(a) -> int:
    if a.maps == "list":
        groups = dist.map_groups()
        print(f"world, and {len(groups) - 1} countries by their three-letter code:")
        print(", ".join(groups[1:]))
        return 0
    try:
        rec = packer.pack([x for x in a.libs.split(",") if x.strip()], Path(a.out), theme=a.theme, engines=not a.no_engines, maps=a.maps, data=a.data, label=a.label, with_uses=a.with_uses, minified=a.min)
    except dist.DistError as e:
        print(f"elements pack: {e}", file=sys.stderr)
        return 1
    print("packed: " + ", ".join(f"{n} {v}" for n, v in rec["libraries"].items()) + f"; theme {rec['theme']}"
          + (f"; engines {', '.join(rec['engines'])}" if rec["engines"] else ""))
    for name in (packer.JS_NAME, packer.CSS_NAME):
        f = rec["files"][name]
        print(f"  {Path(a.out) / name}  {human(f['bytes'])}  {f['integrity']}")
    others = [p for p in rec["files"] if p not in (packer.JS_NAME, packer.CSS_NAME)]
    if others:
        print(f"  and {len(others)} file(s) the libraries read at run time under {Path(a.out) / 'vendor'}")
    return 0


def cmd_dist(a) -> int:
    try:
        made = dist.build_all(Path(a.out), Path(a.since) if a.since else None)
    except dist.DistError as e:
        print(f"elements dist: {e}", file=sys.stderr)
        return 1
    for p, size in made:
        print(f"{p}  {human(size)}")
    print(f"{dist.IMPORTMAP}  script-src {dist.import_map_hash((made[0][0] / dist.IMPORTMAP).read_bytes())}")
    if a.since:
        moved = json.loads((made[0][0] / "drishti-elements.json").read_text(encoding="utf-8"))["changedSince"]
        print(f"since {moved['release']}: " + ", ".join(f"{len(moved[k])} {k}" for k in ("added", "changed", "unchanged", "removed")))
    return 0


def cmd_sign(a) -> int:
    try:
        sig, pub = signer.sign(Path(a.zip), signer.key_path(a.key))
    except (signer.SignError, OSError, ValueError) as e:
        print(f"elements sign: {e}", file=sys.stderr)
        return 1
    print(f"{sig}\n{pub}")
    return 0


def cmd_verify(a) -> int:
    try:
        said = signer.verify(Path(a.zip), Path(a.pub), Path(a.sig) if a.sig else None)
    except (signer.SignError, OSError) as e:
        print(f"elements verify: {e}", file=sys.stderr)
        return 1
    print(f"elements verify: {Path(a.zip).name}: good signature ({said})")
    return 0


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="elements", description=__doc__.split("\n\n")[0], epilog=EXAMPLES, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", metavar="COMMAND", required=True)
    p = sub.add_parser("pack", help="one JavaScript file and one style sheet with exactly the named libraries and what they require")
    p.set_defaults(func=cmd_pack)
    p.add_argument("--libs", required=True, help="comma list of libraries, short or full (grid-view, drishti-chart-core; docs/LIBRARIES.md lists them), each with what it requires; or all")
    p.add_argument("--with-uses", action="store_true", help="also pack what the libraries may load at run time by name: their `uses` and the providers of the registry points they `need`")
    p.add_argument("--theme", help="one theme on :root: dark, light or a theme's name (terminal, blue, wallstreet ...); default every theme")
    p.add_argument("--out", default=str(DEFAULT_OUT / "pack"), help="the folder to write (default dist/pack)")
    p.add_argument("--no-engines", action="store_true", help="leave the vendored engines (ECharts) out: the page loads its own first")
    p.add_argument("--maps", nargs="?", const="all", default=None, metavar="GROUPS",
                   help="copy the chart's map shapes beside the files: `all` (or no value), or asset groups: world and a country's three-letter code (--maps world,USA,CAN; `list` prints the groups)")
    p.add_argument("--data", action="store_true", help="copy the shared tables a server formats with (data/formats.yaml, data/world-regions.yaml) under data/")
    p.add_argument("--label", help="the version the pack says of itself, for an untagged build a host pins by folder name (3.3.2-dev+<commit>); default the train's")
    p.add_argument("--min", action="store_true", help="the minified bundles in the packed script, with a source map (needs terser)")
    d = sub.add_parser("dist", help="the release tree drishti-elements-<version>/ and its zip (SRI hashes, themes, gallery)")
    d.set_defaults(func=cmd_dist)
    d.add_argument("--out", default=str(DEFAULT_OUT), help="the folder to write (default dist)")
    d.add_argument("--since", help="an earlier release (its drishti-elements.json, its folder or its zip): the new index then lists the libraries added, changed and removed since")
    s = sub.add_parser("sign", help="your own build: a zip's detached SSH signature <zip>.sig and the public key beside it (official releases: SHA256SUMS.txt)")
    s.set_defaults(func=cmd_sign)
    s.add_argument("--zip", required=True, help="the release zip dist wrote")
    s.add_argument("--key", help=f"the private SSH key (default ${signer.ENV}, else signing_key in config/release.json); never inside the repository")
    v = sub.add_parser("verify", help="check a release zip against its signature and the published public key")
    v.set_defaults(func=cmd_verify)
    v.add_argument("--zip", required=True)
    v.add_argument("--sig", help="the signature (default <zip>.sig)")
    v.add_argument("--pub", required=True, help=f"the published public key ({signer.PUB_NAME})")
    a = ap.parse_args(argv)
    return a.func(a)


if __name__ == "__main__":
    sys.exit(main())
