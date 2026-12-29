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
"""A zip's detached signature for builds of your own: an SSH signature (``ssh-keygen -Y``), made with your key and checked by anyone with
your public key (official releases are checked with SHA256SUMS.txt). No network, no package: OpenSSH 8.1 or later, which every current Linux, macOS and Windows 10+ has.

    python3 tools/elements/cli.py sign   --zip dist/drishti-elements-<version>.zip [--key PATH]
    python3 tools/elements/cli.py verify --zip drishti-elements-<version>.zip [--sig ZIP.sig] --pub drishti-elements-signing.pub

``sign`` writes ``<zip>.sig`` and ``drishti-elements-signing.pub`` (the public half) beside the zip; both are published with it. The private key's
path comes from ``--key``, else the ``DRISHTI_ELEMENTS_SIGNING_KEY`` environment variable, else ``signing_key`` in ``config/release.json`` (empty
in the repository: a key and its path belong to the publisher's machine, never to the repository, and a key inside the repository is refused).
``verify`` is ``ssh-keygen -Y verify`` with the namespace and identity below; docs/topics/installing.md#checking-a-download-and-signing-your-own-builds shows the same check by hand."""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CONFIG = ROOT / "config" / "release.json"
ENV = "DRISHTI_ELEMENTS_SIGNING_KEY"
NAMESPACE = "drishti-elements-release"      # what the signature is for: a signature made for anything else does not verify
IDENTITY = "drishti-elements"               # the signer's name in the allowed-signers line
PUB_NAME = "drishti-elements-signing.pub"


class SignError(Exception):
    pass


def ssh_keygen() -> str:
    exe = shutil.which("ssh-keygen")
    if not exe:
        raise SignError("ssh-keygen (OpenSSH 8.1 or later) is not on the PATH")
    return exe


def key_path(explicit: str | None = None, config: Path = CONFIG) -> Path:
    """The private key: ``explicit``, else the environment variable, else ``config/release.json``. Refused when unset, missing or inside the
    repository."""
    raw = explicit or os.environ.get(ENV) or (json.loads(config.read_text(encoding="utf-8")).get("signing_key", "") if config.is_file() else "")
    if not raw:
        raise SignError(f"no signing key: pass --key, or set {ENV}, or signing_key in config/release.json (on the publishing machine only)")
    key = Path(raw).expanduser().resolve()
    if not key.is_file():
        raise SignError(f"no signing key at {key}")
    if key.is_relative_to(ROOT):
        raise SignError("the signing key is inside the repository: keep it outside, where it cannot be committed")
    return key


def public_key(key: Path) -> str:
    """The public half of ``key``: its ``.pub`` beside it, else read from the key (``ssh-keygen -y``, which asks for a passphrase if it has one)."""
    pub = key.with_name(key.name + ".pub")
    text = pub.read_text(encoding="utf-8") if pub.is_file() else subprocess.run([ssh_keygen(), "-y", "-f", str(key)], check=True, capture_output=True, text=True).stdout
    parts = text.split()
    if len(parts) < 2:
        raise SignError(f"no public key for {key}")
    return f"{parts[0]} {parts[1]} {IDENTITY}\n"


def sign(zip_path: Path, key: Path) -> tuple[Path, Path]:
    """``<zip>.sig`` and ``drishti-elements-signing.pub`` beside ``zip_path``, made with ``key``."""
    if not zip_path.is_file():
        raise SignError(f"no zip at {zip_path}")
    sig = zip_path.with_name(zip_path.name + ".sig")
    sig.unlink(missing_ok=True)                                        # ssh-keygen will not overwrite
    run = subprocess.run([ssh_keygen(), "-Y", "sign", "-q", "-f", str(key), "-n", NAMESPACE, str(zip_path)], capture_output=True, text=True)
    if run.returncode or not sig.is_file():
        raise SignError(f"ssh-keygen could not sign: {run.stderr.strip()}")
    pub = zip_path.with_name(PUB_NAME)
    pub.write_text(public_key(key), encoding="utf-8")
    return sig, pub


def allowed_signers(pub_text: str) -> str:
    """The one allowed-signers line for the public key: the identity, the namespace, the key."""
    parts = pub_text.split()
    if len(parts) < 2:
        raise SignError("the public key file holds no key")
    return f'{IDENTITY} namespaces="{NAMESPACE}" {parts[0]} {parts[1]}\n'


def verify(zip_path: Path, pub: Path, sig: Path | None = None) -> str:
    """Whether ``sig`` (default ``<zip>.sig``) is a signature of ``zip_path`` by the key in ``pub``: ssh-keygen's message; raises on a mismatch."""
    sig = sig or zip_path.with_name(zip_path.name + ".sig")
    for f in (zip_path, sig, pub):
        if not f.is_file():
            raise SignError(f"no file {f}")
    with tempfile.TemporaryDirectory(prefix="elements-verify-") as tmp:
        allowed = Path(tmp) / "allowed_signers"
        allowed.write_text(allowed_signers(pub.read_text(encoding="utf-8")), encoding="utf-8")
        with zip_path.open("rb") as data:
            run = subprocess.run([ssh_keygen(), "-Y", "verify", "-f", str(allowed), "-I", IDENTITY, "-n", NAMESPACE, "-s", str(sig)],
                                 stdin=data, capture_output=True, text=True)
    if run.returncode:
        raise SignError(f"the signature does not match: {(run.stderr or run.stdout).strip()}")
    return run.stdout.strip()
