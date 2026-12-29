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


"""Run fixtures: a throw-away certificate authority, the private network namespace with the logging resolver, port checks and the browsers.

The namespace (Linux only): the harness re-starts itself under `unshare -r -m -n`; inside, /etc is an overlay only that namespace sees
(resolv.conf names 127.0.0.1), loopback and a dummy default route are up, and port 53 is redirected to the resolver. Nothing outside the
namespace changes. Every key lives under TMPDIR and is deleted at the end of the run."""
from __future__ import annotations

import base64
import hashlib
import json
import os
import shutil
import signal
import socket
import subprocess
import time
from pathlib import Path


def scratch(name: str) -> Path:
    base = Path(os.environ.get("TMPDIR") or (Path.home() / "tmp"))
    p = base / "containment" / name
    p.mkdir(parents=True, exist_ok=True)
    return p


def sh(*cmd: str, inp: str | None = None, cwd: Path | None = None) -> subprocess.CompletedProcess:
    return subprocess.run(list(cmd), input=inp, text=True, capture_output=True, cwd=cwd)


def port_free(port: int) -> bool:
    for kind in (socket.SOCK_STREAM, socket.SOCK_DGRAM):
        s = socket.socket(socket.AF_INET, kind)
        try:
            s.bind(("127.0.0.1", port))
        except OSError:
            return False
        finally:
            s.close()
    return True


def make_certs(where: Path, names: list[str]) -> dict:
    """A CA valid two days and one leaf for every name (wildcards allowed). Returns the chain, key, SPKI hash (Chromium) and SHA-256
    fingerprint (Firefox's override store)."""
    d = where / "tls"
    shutil.rmtree(d, ignore_errors=True)
    d.mkdir(parents=True)
    (d / "ca.cnf").write_text("[req]\ndistinguished_name=dn\n[dn]\n[ext]\nbasicConstraints=critical,CA:TRUE\nkeyUsage=critical,keyCertSign,cRLSign\n")
    san = ",".join([f"DNS:{n}" for n in names] + ["DNS:localhost", "IP:127.0.0.1"])
    (d / "leaf.cnf").write_text(f"basicConstraints=CA:FALSE\nkeyUsage=digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\nsubjectAltName={san}\n")
    steps = [
        ["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", "ca.key", "-out", "ca.pem", "-days", "2", "-subj", "/CN=containment test CA",
         "-config", "ca.cnf", "-extensions", "ext"],
        ["openssl", "req", "-newkey", "rsa:2048", "-nodes", "-keyout", "leaf.key", "-out", "leaf.csr", "-subj", f"/CN={names[0]}"],
        ["openssl", "x509", "-req", "-in", "leaf.csr", "-CA", "ca.pem", "-CAkey", "ca.key", "-CAcreateserial", "-out", "leaf.pem", "-days", "2",
         "-extfile", "leaf.cnf"],
    ]
    for st in steps:
        r = sh(*st, cwd=d)
        if r.returncode:
            raise SystemExit(f"openssl failed: {r.stderr.strip()[:300]}")
    (d / "chain.pem").write_text((d / "leaf.pem").read_text() + (d / "ca.pem").read_text())
    pub = subprocess.run(["openssl", "x509", "-in", str(d / "leaf.pem"), "-pubkey", "-noout"], capture_output=True).stdout
    der = subprocess.run(["openssl", "pkey", "-pubin", "-outform", "der"], input=pub, capture_output=True).stdout
    fp = sh("openssl", "x509", "-in", str(d / "leaf.pem"), "-noout", "-fingerprint", "-sha256").stdout
    return {"chain": str(d / "chain.pem"), "key": str(d / "leaf.key"), "spki": base64.b64encode(hashlib.sha256(der).digest()).decode(),
            "sha256": fp.strip().split("=", 1)[1]}


# ---------------------------------------------------------------- the namespace (we are root only inside our own namespaces)

def namespace_etc(where: Path) -> list[str]:
    notes = []
    nss = Path("/etc/nsswitch.conf").read_text(encoding="utf-8")
    up, wk = where / "ovl-u", where / "ovl-w"
    for d in (up, wk):
        shutil.rmtree(d, ignore_errors=True)
        d.mkdir(parents=True)
    r = sh("mount", "-t", "overlay", "overlay", "-o", f"lowerdir=/etc,upperdir={up},workdir={wk}", "/etc")
    if r.returncode:
        raise SystemExit(f"overlay on /etc failed: {r.stderr.strip()}")
    # never write through a symlink: remove it inside the overlay (a whiteout only this namespace sees), then write a file
    for name, text in (("resolv.conf", "nameserver 127.0.0.1\noptions timeout:1 attempts:1\n"),
                       ("nsswitch.conf", "".join(("hosts: files dns\n" if ln.startswith("hosts:") else ln + "\n") for ln in nss.splitlines()))):
        p = Path("/etc") / name
        if p.is_symlink() or p.exists():
            p.unlink()
        p.write_text(text, encoding="utf-8")
    return notes


def namespace_net(resolver_port: int) -> tuple[int, list[str]]:
    """Loopback up, a dummy interface with a default route (so the browser believes it is online), port 53 -> the resolver."""
    notes = []
    for cmd in (["ip", "link", "set", "lo", "up"], ["ip", "link", "add", "d0", "type", "dummy"], ["ip", "addr", "add", "10.203.0.1/24", "dev", "d0"],
                ["ip", "link", "set", "d0", "up"], ["ip", "route", "add", "default", "dev", "d0"]):
        r = sh(*cmd)
        if r.returncode:
            notes.append(f"{' '.join(cmd)}: {r.stderr.strip()}")
    rules = (f"table ip containment {{\n chain out {{\n  type nat hook output priority -100; policy accept;\n"
             f"  udp dport 53 redirect to :{resolver_port}\n  tcp dport 53 redirect to :{resolver_port}\n }}\n}}\n")
    r = sh("nft", "-f", "-", inp=rules)
    if r.returncode:
        notes.append(f"nft redirect failed ({r.stderr.strip()[:120]}); the resolver listens on 53 inside the namespace instead")
        return 53, notes
    return resolver_port, notes


# ---------------------------------------------------------------- browsers

class Persistent:
    """A persistent browser context made to look like a fresh one per case (the runner closes what it gets)."""

    def __init__(self, ctx) -> None:
        self.ctx = ctx

    def __getattr__(self, k):
        return getattr(self.ctx, k)

    def close(self) -> None:
        for p in list(self.ctx.pages):
            try:
                p.close()
            except Exception:  # noqa: BLE001
                pass


def launch(pw, name: str, certs: dict | None):
    """A driven browser by suite name (vocabulary.json `browsers`); firefox-release is not driven (see ReleaseFirefox)."""
    args = [f"--ignore-certificate-errors-spki-list={certs['spki']}"] if certs else []
    if name in ("chromium", "chrome"):
        return pw.chromium.launch(channel=name, args=args)
    if name == "firefox":
        return pw.firefox.launch()
    if name == "firefox-iso1":
        # Playwright's Firefox build turns cross-process frames off (fission.webContentIsolationStrategy 0); release Firefox isolates
        # frames by site (strategy 1). This measures what release Firefox would do, with frames out of the driver's reach.
        return pw.firefox.launch(firefox_user_prefs={"fission.webContentIsolationStrategy": 1})
    raise ValueError(f"not a driven browser: {name}")


RELEASE_PREFS = {"network.dns.forceResolve": "127.0.0.1", "browser.shell.checkDefaultBrowser": False, "browser.startup.page": 0,
                 "browser.aboutwelcome.enabled": False, "startup.homepage_welcome_url": "", "datareporting.policy.dataSubmissionEnabled": False,
                 "toolkit.telemetry.enabled": False, "app.update.auto": False, "browser.startup.homepage_override.mstone": "ignore",
                 "trailhead.firstrun.didSeeAboutWelcome": True, "network.captive-portal-service.enabled": False,
                 "network.connectivity-service.enabled": False, "browser.safebrowsing.malware.enabled": False,
                 "browser.safebrowsing.phishing.enabled": False, "extensions.update.enabled": False, "network.trr.mode": 5}


class ReleaseFirefox:
    """The installed release Firefox, headless, without a driver: one fresh profile per case, the run's certificate trusted for the served
    names only (the leak listeners stay untrusted, so a connection to them is judged at the connection counter), names forced to
    127.0.0.1 (DNS is not observed in this browser). Stopped by its own session group, then by any process naming its profile."""

    def __init__(self, where: Path) -> None:
        self.exe = shutil.which("firefox")
        self.where = where
        self.proc: subprocess.Popen | None = None

    def version(self) -> str:
        return sh(self.exe, "--version").stdout.strip() if self.exe else ""

    def open(self, url: str, certs: dict, trusted: list[tuple[str, int]]) -> None:
        prof = self.where / "ff-release-profile"
        shutil.rmtree(prof, ignore_errors=True)
        prof.mkdir(parents=True)
        (prof / "user.js").write_text("".join(f'user_pref("{k}", {json.dumps(v)});\n' for k, v in RELEASE_PREFS.items()), encoding="utf-8")
        (prof / "cert_override.txt").write_text("# PSM Certificate Override Settings file\n# This is a generated file!  Do not edit.\n" + "".join(
            f"{h}:{p}:\tOID.2.16.840.1.101.3.4.2.1\t{certs['sha256']}\t\n" for h, p in trusted), encoding="utf-8")
        self.prof = prof
        self.proc = subprocess.Popen([self.exe, "--headless", "--no-remote", "--profile", str(prof), url], stdout=subprocess.DEVNULL,
                                     stderr=subprocess.DEVNULL, start_new_session=True)

    def close(self) -> None:
        if not self.proc:
            return
        try:
            os.killpg(self.proc.pid, signal.SIGTERM); self.proc.wait(timeout=10)
        except (ProcessLookupError, subprocess.TimeoutExpired):
            try:
                os.killpg(self.proc.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
        for pid in os.listdir("/proc"):            # content processes that left the group still name our own profile folder
            if pid.isdigit():
                try:
                    if str(self.prof).encode() in Path(f"/proc/{pid}/cmdline").read_bytes():
                        os.kill(int(pid), signal.SIGKILL)
                except (OSError, ProcessLookupError):
                    pass
        self.proc = None
        time.sleep(1.0)
