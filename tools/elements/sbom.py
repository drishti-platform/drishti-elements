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

"""The software bill of materials of a release: ``drishti-elements.cdx.json`` (CycloneDX 1.5, JSON) at the root of the release tree and of a pack.

One component per Elements library (its bundle, with the bundle's SHA-256 and SHA-384, and the libraries it requires) and one per row of
``vendor/VENDOR.md`` (name, version, licence, package URL where the row names an npm package, the folder it sits in, a digest of that folder,
whether this release ships it, and the changes made to it when the folder has a ``PATCHED.md``). The rows of ``VENDOR.md`` are read by the same
reader as ``THIRD-PARTY-NOTICES.txt`` (``dist.vendor_rows``), so the bill and the notices cannot list different things.

    python3 tools/elements/sbom.py --out drishti-elements.cdx.json     # the bill of the repository as it stands (no build)

Reproducible: no clock is read; the serial number is a name-based UUID of the content."""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
import uuid
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import dist  # noqa: E402

SBOM_NAME = "drishti-elements.cdx.json"
SPEC_VERSION = "1.5"
SPDX_IDS = ("Apache-2.0", "BSD-2-Clause", "BSD-3-Clause", "MIT", "ISC", "MPL-2.0", "CC0-1.0", "OFL-1.1", "PSF-2.0")
PUBLIC_DOMAIN = "Public domain"
OWN_LICENCE = "Proprietary: see LICENSE (no licence is granted without a written agreement)"
VERSION_TEXT = re.compile(r"\d+(?:\.\d+)+")
NPM_AT = re.compile(r"\bnpm ([@a-z0-9._/-]+?)@(\d[\w.-]*)")
NPM_NAME = re.compile(r"\bnpm ([@a-z0-9._/-]+)[,;)]")
VENDOR_PATH = re.compile(r"vendor/[^\"'\s)]+")


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha384(data: bytes) -> str:
    return hashlib.sha384(data).hexdigest()


def short_name(library: str) -> str:
    """A row's library cell without its explanation in brackets: ``Apache ECharts (local changes: ...)`` is ``Apache ECharts``."""
    return library.split(" (")[0].strip()


def licence_of(cell: str) -> dict:
    """A CycloneDX licence entry from a VENDOR.md licence cell: the SPDX id it starts with, else its words."""
    for i in SPDX_IDS:
        if cell.startswith(i):
            return {"license": {"id": i}}
    if cell.lower().startswith(PUBLIC_DOMAIN.lower()):
        return {"license": {"name": PUBLIC_DOMAIN}}
    return {"license": {"name": cell.split(" (")[0].strip()}}


def version_of(cell: str) -> str:
    m = VERSION_TEXT.search(cell)
    return m.group(0) if m else cell.strip()


def purl_of(row: dict, version: str) -> str | None:
    """``pkg:npm/<name>@<version>`` when the row says which npm package it came from."""
    text = f"{row['library']} {row['version']}"
    m = NPM_AT.search(text)
    if m:
        name, version = m.group(1), m.group(2)
    else:
        m = NPM_NAME.search(text)
        if not m:
            return None
        name = m.group(1)
    return "pkg:npm/" + name.replace("@", "%40", 1) + "@" + version


def where_of(vendor_md_row_where: str | None) -> str | None:
    """The repository path a row's Where cell names first (``echarts/`` is under ``vendor/``; ``tools/vendor/...`` is as written); a name pattern
    (``regions/<ISO3>.json``) stops at its folder."""
    if not vendor_md_row_where:
        return None
    m = re.search(r"`([^`]+)`", vendor_md_row_where)
    if not m:
        return None
    path = m.group(1).split(" ")[0]
    if "<" in path:
        path = path[:path.rfind("/", 0, path.index("<")) + 1]
    return path if path.startswith("tools/") else "vendor/" + path


def where_cells(vendor_md: str) -> list[str]:
    """The Where cell of each row, in the order of ``dist.vendor_rows`` (the same table reader)."""
    cells = []
    for m in dist.VENDOR_ROW.finditer(vendor_md):
        parts = [c.strip() for c in m.group(1).rstrip().rstrip("|").split(" | ")]
        if len(parts) >= 4:
            cells.append(parts[3])
    return cells


def folder_digest(root: Path, rel: str) -> str | None:
    """SHA-256 over the sorted ``path sha256`` lines of every file under a repository path (a file: its own SHA-256)."""
    p = root / rel
    if p.is_file():
        return sha256(p.read_bytes())
    if not p.is_dir():
        return None
    lines = "".join(f"{f.relative_to(root).as_posix()} {sha256(f.read_bytes())}\n" for f in sorted(p.rglob("*")) if f.is_file())
    return sha256(lines.encode("utf-8"))


def prop(name: str, value) -> dict:
    return {"name": f"drishti:{name}", "value": str(value)}


def vendored_components(root: Path, vendor_md: str, shipped_paths: set[str]) -> list[dict]:
    out, slugs = [], set()
    for row, where in zip(dist.vendor_rows(vendor_md), where_cells(vendor_md)):
        if row["folder"] in dist.TEST_ONLY_VENDOR:
            continue                                                           # used by the tests only, not part of a release
        name, version, path = short_name(row["library"]), version_of(row["version"]), where_of(where)
        if path and not path.startswith("tools/") and not (root / path).exists() and (root / path[len("vendor/"):]).exists():
            path = path[len("vendor/"):]                                       # data kept elsewhere in the tree, named from the root
        slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
        while slug in slugs:
            slug += "-x"
        slugs.add(slug)
        c = {"type": "data" if row["licence"].lower().startswith(PUBLIC_DOMAIN.lower()) else "library", "bom-ref": f"vendor:{slug}", "name": name,
             "version": version, "licenses": [licence_of(row["licence"])]}
        purl = purl_of(row, version)
        if purl:
            c["purl"] = purl
        props = [prop("vendorRow", row["library"]), prop("licenceText", row["licence"])]
        if path:
            props.append(prop("path", path))
            digest = folder_digest(root, path)
            if digest:
                props.append(prop("pathSha256", digest))
        props.append(prop("shipped", "yes" if path and any(p.startswith(path) for p in shipped_paths) else "no"))
        c["properties"] = props
        folder = row["folder"]
        if folder and path == f"vendor/{folder}/" and (root / "vendor" / folder / "PATCHED.md").is_file():
            c["pedigree"] = {"notes": f"Changed from the upstream release: see vendor/{folder}/PATCHED.md (its text is in THIRD-PARTY-NOTICES.txt)."}
        out.append(c)
    return out


def own_components(train: "dist.Train", files: dict[str, bytes], libs: list[str]) -> list[dict]:
    out = []
    for n in sorted(libs):
        spec = train.libs[n]
        at = f"elements/{n}/{dist.bundle_name(n)}"
        c = {"type": "library", "bom-ref": f"elements:{n}", "name": n, "version": train.version, "description": spec.get("summary", ""),
             "licenses": [{"license": {"name": OWN_LICENCE}}]}
        if at in files:
            c["hashes"] = [{"alg": "SHA-256", "content": sha256(files[at])}, {"alg": "SHA-384", "content": sha384(files[at])}]
        c["properties"] = [prop("bundle", at), prop("stability", (train.written.get(n) or {}).get("stability", "stable"))]
        schema = f"elements/{n}/{dist.OPTION_SCHEMA}"
        if schema in files:                                             # the option schema of its elements, with its hash
            c["properties"] += [prop("optionSchema", schema), prop("optionSchemaSha256", sha256(files[schema]))]
        out.append(c)
    return out


def dependencies(train: "dist.Train", vendored: list[dict], libs: list[str]) -> list[dict]:
    """Each library: the libraries it requires and the vendored components its manifest names a path of."""
    paths = {c["bom-ref"]: next((p["value"] for p in c["properties"] if p["name"] == "drishti:path"), None) for c in vendored}
    out = [{"ref": "drishti-elements", "dependsOn": [f"elements:{n}" for n in sorted(libs)]}]
    for n in sorted(libs):
        spec = train.libs[n]
        named = set(VENDOR_PATH.findall(json.dumps(spec)))
        uses = sorted(ref for ref, p in paths.items() if p and any(x.startswith(p) or (x.endswith("/") and p.startswith(x)) for x in named))
        out.append({"ref": f"elements:{n}", "dependsOn": [f"elements:{r}" for r in sorted(spec.get("requires") or []) if r in libs] + uses})
    return out


def document(train: "dist.Train", files: dict[str, bytes], root: Path | None = None, form: str = "release tree", libs: list[str] | None = None) -> bytes:
    """The bill of one shipped form (``release tree`` or ``pack``) whose files are ``files`` (path -> bytes, the bundles among them); ``libs``: the
    libraries it carries (default every one)."""
    libs = list(libs or train.libs)
    root = root or dist.ROOT
    vendor_md = (root / "vendor" / "VENDOR.md").read_text(encoding="utf-8")
    vendored = vendored_components(root, vendor_md, set(files))
    body = {
        "bomFormat": "CycloneDX", "specVersion": SPEC_VERSION, "version": 1,
        "metadata": {
            "tools": {"components": [{"type": "application", "name": "tools/elements/sbom.py", "version": train.version}]},
            "component": {"type": "library", "bom-ref": "drishti-elements", "name": "drishti-elements", "version": train.version,
                          "licenses": [{"license": {"name": OWN_LICENCE}}]},
            "properties": [prop("form", form), prop("notices", dist.NOTICES), prop("inventory", "vendor/VENDOR.md")]
                          + ([prop("kinds", "elements/drishti_kinds.json"), prop("kindsSha256", sha256(files["elements/drishti_kinds.json"]))]
                             if "elements/drishti_kinds.json" in files else []),
        },
        "components": own_components(train, files, libs) + vendored,
        "dependencies": dependencies(train, vendored, libs),
    }
    text = json.dumps(body, indent=2, ensure_ascii=False, sort_keys=False)
    body = {"bomFormat": body["bomFormat"], "specVersion": SPEC_VERSION,
            "serialNumber": "urn:uuid:" + str(uuid.uuid5(uuid.NAMESPACE_URL, "drishti-elements/" + sha256(text.encode("utf-8")))), **{k: v for k, v in body.items() if k not in ("bomFormat", "specVersion")}}
    return (json.dumps(body, indent=2, ensure_ascii=False) + "\n").encode("utf-8")


def repository_files(train: "dist.Train") -> dict[str, bytes]:
    """The bundles as they stand in the repository (what a release copies), for the bill of the repository without a build."""
    out = {}
    for n in train.libs:
        f = dist.ELEMENTS / n / dist.bundle_name(n)
        if f.is_file():
            out[f"elements/{n}/{dist.bundle_name(n)}"] = f.read_bytes()
    return out


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--out", required=True, help="the file to write")
    a = ap.parse_args(argv)
    train = dist.Train()
    Path(a.out).write_bytes(document(train, repository_files(train), form="repository"))
    print(f"wrote {a.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
