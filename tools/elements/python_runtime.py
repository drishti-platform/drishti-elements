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

"""The Python runtime of drishti-python (preview): Pyodide, CPython compiled to WebAssembly, installed by command and never committed. Downloads
the pinned release once (or takes ``--tarball FILE`` on an offline machine), checks its SHA-256, and unpacks only the core runtime and the closure
of the profile's packages, with a lock file that lists exactly those (so the browser can install nothing else: micropip is never unpacked), and
every licence file of what it unpacked under ``licenses/``. Run it again and it does nothing unless the pin or the profile changed.

    python3 tools/elements/python_runtime.py                              profile maths (numpy, scipy) into target/pyodide/<version>
    python3 tools/elements/python_runtime.py --profile calc --dest DIR    Calc's profile (+ pandas, statsmodels, matplotlib) somewhere else
    python3 tools/elements/python_runtime.py --tarball FILE --force       an already downloaded archive; unpack again even if installed

Profiles: ``maths`` = numpy + scipy (the runner's, about 30 MB), ``calc`` = Calc's (about 53 MB). A folder that already holds a profile
including the wanted one (a console with Calc installed) is left as it is. Standard library only: hosts without Drishti run it as it is.
The pin (VERSION, SHA256, URL) equals the one of Drishti's Calc installer (tools/calcruntime.py); a Drishti guard checks it."""
# TEMPORARY DUPLICATE (accepted until Elements 5.2, design PY-0 section 4): this file repeats the download, verification and closure logic of
# Drishti's tools/calcruntime.py. In 5.2 calcruntime.py calls this installer and the copy there ends.
from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import sys
import tarfile
import tempfile
import urllib.request
import zipfile
from datetime import datetime, timezone
from pathlib import Path

VERSION = "314.0.7"
SHA256 = "192b5864e6e6d30ab074861af800cb8b4acb0998ef0f9342c3367448aeb86645"
URL = f"https://github.com/pyodide/pyodide/releases/download/{VERSION}/pyodide-{VERSION}.tar.bz2"
SOURCE_TAG = f"https://github.com/pyodide/pyodide/tree/{VERSION}"
PROFILES = {"maths": ("numpy", "scipy"), "calc": ("numpy", "pandas", "scipy", "statsmodels", "matplotlib")}
CORE = {"pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm", "python_stdlib.zip", "package.json"}
NEVER = {"micropip"}                       # the browser installs nothing: the package installer is never unpacked
STAMP = "drishti-pyodide.txt"              # the same stamp Calc's installer writes (Drishti's core/calc.py reads it)
LICENSES = "licenses"

ROOT = Path(__file__).resolve().parents[2]
DEST = ROOT / "target" / "pyodide" / VERSION


class InstallError(RuntimeError):
    """The archive is refused or incomplete: said in words, exit 1."""


def default_cache(env=None) -> Path:
    """``$XDG_CACHE_HOME/drishti``, else ``~/.cache/drishti`` (the cache Calc's installer uses: one download for both)."""
    env = os.environ if env is None else env
    base = (env.get("XDG_CACHE_HOME") or "").strip()
    return Path(base) / "drishti" if base else Path.home() / ".cache" / "drishti"


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def stamp(dest: Path) -> dict:
    """The stamp's keys, or {} when there is none."""
    try:
        text = (Path(dest) / STAMP).read_text(encoding="utf-8")
    except OSError:
        return {}
    return dict(line.partition("=")[::2] for line in text.splitlines() if "=" in line)


def installed(dest: Path, profile: str = "maths", sha: str = SHA256, version: str = VERSION) -> bool:
    """Whether ``dest`` holds this pin with at least the profile's packages."""
    s = stamp(dest)
    return s.get("version") == version and s.get("sha256") == sha and set(PROFILES[profile]) <= set(s.get("packages", "").split())


def closure(packages: dict, wanted) -> set:
    """The wanted packages and everything they depend on (refused: a package the release lacks, or one never unpacked)."""
    keep, todo = set(), list(wanted)
    while todo:
        name = todo.pop()
        if name in keep:
            continue
        if name in NEVER:
            raise InstallError(f"{name} is never unpacked (the browser installs nothing)")
        if name not in packages:
            raise InstallError(f"the release has no package {name}")
        keep.add(name)
        todo.extend(packages[name].get("depends", []))
    return keep


def _licence_name(member: str) -> bool:
    base = member.rsplit("/", 1)[-1].upper()
    return (".dist-info/licenses/" in member.lower() or (".dist-info/" in member and base.startswith(("LICENSE", "LICENCE", "COPYING", "NOTICE")))) \
        and not member.endswith("/")


def copy_licences(out: Path, files: list[str]) -> list[str]:
    """Every licence file inside the unpacked wheels and zips, under ``licenses/<archive stem>/``, and a note naming Pyodide's own licence
    and source; the files written (relative to ``out``)."""
    lic = out / LICENSES
    lic.mkdir(exist_ok=True)
    written = []
    for name in sorted(files):
        if not name.endswith((".whl", ".zip")):
            continue
        try:
            z = zipfile.ZipFile(out / name)
        except zipfile.BadZipFile:
            continue
        with z:
            for m in z.namelist():
                if _licence_name(m):
                    target = lic / name.rsplit(".", 1)[0] / m.split(".dist-info/", 1)[-1]
                    target.parent.mkdir(parents=True, exist_ok=True)
                    target.write_bytes(z.read(m))
                    written.append(str(target.relative_to(out)))
    note = lic / "PYODIDE.txt"
    note.write_text(f"Pyodide {VERSION}: Mozilla Public License 2.0, shipped unchanged. Source: {SOURCE_TAG}\n"
                    "It contains CPython (PSF License 2.0) and code generated by Emscripten (MIT / University of Illinois/NCSA).\n"
                    "Each package's own licence files are in the folders beside this note, as the package ships them.\n", encoding="utf-8")
    written.append(str(note.relative_to(out)))
    return written


def unpack(tarball: Path, out: Path, wanted) -> list[str]:
    """Unpacks the core runtime and the closure of the wanted packages into ``out`` (made), writes a lock file listing only those and copies
    their licences; the packages kept."""
    def members():
        with tarfile.open(tarball, "r|bz2") as tar:      # streamed: the archive is read front to back
            for m in tar:
                yield tar, m

    lock = None
    for tar, m in members():                             # pass 1: the lock file, to know what the packages need
        if m.name == "pyodide/pyodide-lock.json":
            lock = json.load(tar.extractfile(m))
            break
    if lock is None:
        raise InstallError("no pyodide-lock.json in the archive")
    packages = lock["packages"]
    keep = closure(packages, wanted)
    files = {packages[n]["file_name"] for n in keep} | CORE
    out.mkdir(parents=True)
    found = set()
    for tar, m in members():                             # pass 2: only those files
        name = m.name.removeprefix("pyodide/")
        if m.isfile() and name in files and "/" not in name:
            (out / name).write_bytes(tar.extractfile(m).read())
            found.add(name)
    missing = files - found
    if missing:
        raise InstallError(f"missing from the archive: {sorted(missing)}")
    lock["packages"] = {n: p for n, p in packages.items() if n in keep}
    (out / "pyodide-lock.json").write_text(json.dumps(lock, indent=1), encoding="utf-8")
    copy_licences(out, sorted(found))
    return sorted(keep)


def _size(dest: Path) -> tuple[int, int]:
    files = [p for p in dest.rglob("*") if p.is_file()]
    return sum(p.stat().st_size for p in files), len(files)


def download(cache: Path, say=print) -> Path:
    """The pinned archive in ``cache``: the cached copy when its hash is right, else downloaded once from the pinned URL."""
    tarball = cache / f"pyodide-{VERSION}.tar.bz2"
    if tarball.is_file() and sha256(tarball) == SHA256:
        return tarball
    cache.mkdir(parents=True, exist_ok=True)
    say(f"downloading {URL} (about 340 MB, once)")
    part = tarball.with_name(tarball.name + ".part")
    with urllib.request.urlopen(URL, timeout=120) as r, open(part, "wb") as f:
        shutil.copyfileobj(r, f, 1 << 20)
    part.replace(tarball)
    return tarball


def install(dest: Path = DEST, profile: str = "maths", tarball: Path | None = None, cache: Path | None = None, force: bool = False,
            say=print, sha: str = SHA256) -> int:
    """Installs the pinned runtime with the profile's packages into ``dest``; 0 done (or already there), 1 refused."""
    dest = Path(dest)
    if profile not in PROFILES:
        say(f"python runtime: no profile {profile} (profiles: {', '.join(PROFILES)})", file=sys.stderr)
        return 1
    if not force and installed(dest, profile, sha):
        size, _ = _size(dest)
        say(f"Pyodide {VERSION} with {', '.join(PROFILES[profile])} is already installed in {dest} ({size / 1e6:.1f} MB); --force unpacks it again")
        return 0
    try:
        tarball = Path(tarball) if tarball else download(cache or default_cache(), say)
        got = sha256(tarball)
        if got != sha:
            raise InstallError(f"{tarball} has SHA-256 {got}, expected {sha}: refusing it")
        say(f"verified {tarball} (SHA-256 {sha})")
        dest.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(prefix="drishti-pyodide.", dir=dest.parent) as work:
            out = Path(work) / "pyodide"
            kept = unpack(tarball, out, PROFILES[profile])
            say("packages: " + ", ".join(kept))
            (out / STAMP).write_text(f"version={VERSION}\nsha256={sha}\nprofile={profile}\npackages={' '.join(PROFILES[profile])}\nsource={URL}\n"
                                     f"installed={datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')}\n", encoding="utf-8")
            old = dest.with_name(dest.name + ".old")
            shutil.rmtree(old, ignore_errors=True)
            if dest.exists():
                dest.rename(old)
            shutil.move(str(out), str(dest))
            shutil.rmtree(old, ignore_errors=True)
    except (InstallError, OSError, tarfile.TarError) as e:
        say(f"python runtime: {e}", file=sys.stderr)
        return 1
    size, n = _size(dest)
    say(f"installed Pyodide {VERSION} ({profile}) in {dest}: {size / 1e6:.1f} MB on disk, {n} files")
    return 0


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog="python_runtime.py", description=__doc__.split("\n\n")[0],
                                 epilog=__doc__.split("\n\n")[1], formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--profile", default="maths", choices=sorted(PROFILES), help="the packages: maths (numpy, scipy; default) or calc")
    ap.add_argument("--dest", type=Path, default=DEST, help="where to unpack (default target/pyodide/<version>, git-ignored)")
    ap.add_argument("--tarball", type=Path, help=f"an already downloaded pyodide-{VERSION}.tar.bz2 (offline machines; its hash is still checked)")
    ap.add_argument("--cache", type=Path, help="where the download is kept (default $XDG_CACHE_HOME/drishti, else ~/.cache/drishti)")
    ap.add_argument("--force", action="store_true", help="unpack again even if installed")
    a = ap.parse_args(argv)
    return install(a.dest, a.profile, a.tarball, a.cache, a.force)


if __name__ == "__main__":
    sys.exit(main())
