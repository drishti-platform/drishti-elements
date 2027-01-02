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
"""drishti-python (preview), the static guards and the installer:

* only drishti-python names Pyodide, WebAssembly or a .wasm file among the libraries; no other library requires it, no kit or default load
  names it, and the gallery's sandbox frame never gets 'wasm-unsafe-eval';
* the sample function table: hashes match the files, every ``mirrors`` names a real drishti-math function, every function without a twin
  has vectors with a value per case and a tolerance no looser than 1e-9 relative (with its reason);
* the installer (tools/elements/python_runtime.py) on a tiny made-up archive: a wrong hash refused, only the closure unpacked, the lock file
  rewritten to exactly that, micropip never unpacked, the licences copied, a folder that already holds a larger profile left as it is."""
import hashlib
import importlib.util
import io
import json
import re
import tarfile
import zipfile
from pathlib import Path

import pytest

pytestmark = pytest.mark.static

ROOT = Path(__file__).resolve().parents[1]
LIB = ROOT / "elements" / "drishti-python"
FUNCS = ROOT / "tests" / "elements" / "python-functions"
RUNTIME_NAMES = re.compile(r"pyodide|WebAssembly|\.wasm\b|wasm-unsafe-eval", re.I)


def _installer():
    spec = importlib.util.spec_from_file_location("python_runtime", ROOT / "tools" / "elements" / "python_runtime.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_only_drishti_python_names_the_runtime():
    for lib in sorted((ROOT / "elements").iterdir()):
        if not lib.is_dir() or lib.name in ("drishti-python", "drishti-python-element"):
            continue
        for f in sorted(lib.rglob("*")):
            if f.suffix in (".js", ".json", ".html", ".css") and f.is_file():
                assert not RUNTIME_NAMES.search(f.read_text(encoding="utf-8")), f"{f.relative_to(ROOT)} names the Python runtime: only drishti-python may"
    for f in sorted((ROOT / "gallery").rglob("*")):
        if f.is_file() and f.suffix in (".js", ".html"):
            assert "wasm-unsafe-eval" not in f.read_text(encoding="utf-8"), f"{f.relative_to(ROOT)}: the gallery and its sandbox frame never allow WebAssembly"


def test_drishti_python_is_on_request_only():
    for m in sorted((ROOT / "elements").glob("*/drishti_library.json")):
        if m.parent.name not in ("drishti-python", "drishti-python-element"):
            d = json.loads(m.read_text(encoding="utf-8"))
            assert "drishti-python" not in json.dumps(d.get("requires", [])) + json.dumps(d.get("peers", [])), f"{m.parent.name} requires drishti-python"
    for f in [ROOT / "elements" / "drishti_train.json", *sorted((ROOT / "elements" / "drishti-kits").rglob("*.json"))]:
        if f.is_file():
            assert "drishti-python" not in f.read_text(encoding="utf-8"), f"{f.relative_to(ROOT)} names drishti-python: it is in no default bundle"
    lib = json.loads((LIB / "drishti_library.json").read_text(encoding="utf-8"))
    assert lib["stability"] == "preview" and lib["requires"] == ["drishti-kernel"] and "indexOrder" not in lib
    worker = (LIB / "drishti_python-worker.js").read_text(encoding="utf-8")
    runner = (LIB / "src" / "drishti_python-runner.js").read_text(encoding="utf-8")
    assert "serviceWorker" not in worker + runner, "no service worker (design PY-0, P5)"
    assert "micropip" not in worker and "loadPackagesFromImports" not in worker, "the worker installs nothing a function did not declare"


def test_the_sample_table_matches_its_files_and_vectors():
    decls = json.loads((FUNCS / "functions.json").read_text(encoding="utf-8"))
    math_index = (ROOT / "elements" / "drishti-math" / "src" / "drishti_index.js").read_text(encoding="utf-8")
    assert {d["name"] for d in decls} == {"sample.quantile", "sample.quantiles", "sample.fit_gamma"}
    for d in decls:
        f = FUNCS / d["file"]
        assert hashlib.sha256(f.read_bytes()).hexdigest() == d["sha256"], f"{d['name']}: the table's SHA-256 is not the file's"
        assert d["url"] == "/tests/elements/python-functions/" + d["file"]
        assert f.stat().st_size <= 20 * 1024, f"{d['file']}: a browser function file is at most 20 KB"
        assert re.search(r"^def " + re.escape(d["name"].rsplit(".", 1)[1]) + r"\(", f.read_text(encoding="utf-8"), re.M), d["name"]
        if d.get("mirrors"):
            lib, fn = d["mirrors"].split(":")
            assert lib == "drishti-math" and re.search(r"\b" + re.escape(fn) + r"\b", math_index), f"{d['name']} mirrors {d['mirrors']}: no such function"
        else:
            v = json.loads((FUNCS / d["vectors"]).read_text(encoding="utf-8"))
            assert v["source"].startswith("computed by the server's CPython from " + d["file"]), v["source"]
            assert 0 < v["tolerance"]["rel"] <= 1e-9 and (v["tolerance"]["rel"] <= 1e-12 or v.get("toleranceReason")), v["tolerance"]
            assert v["cases"] and all("expect" in c or c.get("throws") for c in v["cases"])


# ---- the installer, on a tiny made-up archive ----------------------------------------------------------------------------------------------

def _wheel(name: str, licence: str) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr(f"{name}/__init__.py", "")
        z.writestr(f"{name}-1.0.dist-info/licenses/LICENSE.txt", licence)
        z.writestr(f"{name}-1.0.dist-info/METADATA", "Name: " + name)
    return buf.getvalue()


def _archive(tmp: Path) -> Path:
    lock = {"info": {"version": "0"}, "packages": {
        "numpy": {"file_name": "numpy-1.0.whl", "depends": []},
        "scipy": {"file_name": "scipy-1.0.whl", "depends": ["numpy", "libfoo"]},
        "libfoo": {"file_name": "libfoo-1.0.zip", "depends": []},
        "pandas": {"file_name": "pandas-1.0.whl", "depends": ["numpy"]},
        "micropip": {"file_name": "micropip-1.0.whl", "depends": []}}}
    files = {"pyodide/pyodide-lock.json": json.dumps(lock).encode(), "pyodide/pyodide.mjs": b"//", "pyodide/pyodide.asm.mjs": b"//",
             "pyodide/pyodide.asm.wasm": b"\0asm", "pyodide/python_stdlib.zip": b"PK", "pyodide/package.json": b"{}",
             "pyodide/console.html": b"<html>", "pyodide/numpy-1.0.whl": _wheel("numpy", "BSD numpy"), "pyodide/scipy-1.0.whl": _wheel("scipy", "BSD scipy"),
             "pyodide/libfoo-1.0.zip": _wheel("libfoo", "MIT foo"), "pyodide/pandas-1.0.whl": _wheel("pandas", "BSD pandas"),
             "pyodide/micropip-1.0.whl": _wheel("micropip", "MPL")}
    out = tmp / "pyodide-test.tar.bz2"
    with tarfile.open(out, "w:bz2") as t:
        for name, data in files.items():
            info = tarfile.TarInfo(name)
            info.size = len(data)
            t.addfile(info, io.BytesIO(data))
    return out


def test_the_installer_unpacks_only_the_profile_closure_with_licences(tmp_path):
    R = _installer()
    tar = _archive(tmp_path)
    sha = hashlib.sha256(tar.read_bytes()).hexdigest()
    said = []
    say = lambda *a, **k: said.append(" ".join(map(str, a)))   # noqa: E731
    dest = tmp_path / "rt"
    assert R.install(dest, "maths", tarball=tar, say=say, sha="0" * 64) == 1 and not dest.exists(), "a wrong hash is refused"
    assert any("refusing" in s for s in said)
    assert R.install(dest, "maths", tarball=tar, say=say, sha=sha) == 0
    names = sorted(p.name for p in dest.iterdir())
    assert names == sorted(["drishti-pyodide.txt", "libfoo-1.0.zip", "licenses", "numpy-1.0.whl", "package.json", "pyodide-lock.json", "pyodide.asm.mjs",
                            "pyodide.asm.wasm", "pyodide.mjs", "python_stdlib.zip", "scipy-1.0.whl"]), names
    lock = json.loads((dest / "pyodide-lock.json").read_text(encoding="utf-8"))
    assert sorted(lock["packages"]) == ["libfoo", "numpy", "scipy"], "the lock lists exactly what is here"
    assert (dest / "licenses" / "scipy-1.0" / "licenses" / "LICENSE.txt").read_text(encoding="utf-8") == "BSD scipy"
    assert (dest / "licenses" / "libfoo-1.0" / "licenses" / "LICENSE.txt").is_file()
    assert "Mozilla Public License 2.0" in (dest / "licenses" / "PYODIDE.txt").read_text(encoding="utf-8")
    st = R.stamp(dest)
    assert st["version"] == R.VERSION and st["sha256"] == sha and st["profile"] == "maths" and st["packages"] == "numpy scipy"
    assert R.install(dest, "maths", tarball=tar, say=say, sha=sha) == 0 and "already installed" in said[-1]
    calc = tmp_path / "calc"
    with pytest.raises(R.InstallError, match="no package"):          # the tiny archive has no statsmodels: the closure refuses, in words
        R.closure(json.loads(json.dumps({"numpy": {}, "pandas": {}})), R.PROFILES["calc"])
    with pytest.raises(R.InstallError, match="never unpacked"):
        R.closure({"micropip": {"depends": []}}, ["micropip"])
    (calc).mkdir()
    (calc / R.STAMP).write_text(f"version={R.VERSION}\nsha256={sha}\npackages={' '.join(R.PROFILES['calc'])}\n", encoding="utf-8")
    assert R.installed(calc, "maths", sha), "a console with Calc installed needs nothing more"
    assert not R.installed(dest, "calc", sha)
    assert R.install(dest, "nothing", tarball=tar, say=say, sha=sha) == 1


def test_the_installer_pin_and_profiles():
    R = _installer()
    assert R.PROFILES["maths"] == ("numpy", "scipy")
    assert set(R.PROFILES["maths"]) <= set(R.PROFILES["calc"])
    assert re.fullmatch(r"[0-9a-f]{64}", R.SHA256) and R.URL.endswith(f"/{R.VERSION}/pyodide-{R.VERSION}.tar.bz2")
    assert R.URL.startswith("https://github.com/pyodide/pyodide/releases/download/")
    assert R.DEST.relative_to(ROOT).parts[0] == "target", "installed into the git-ignored build folder, never committed"


def test_the_runner_worker_starts_pyodide_through_the_one_shared_start():
    worker = (LIB / "drishti_python-worker.js").read_text(encoding="utf-8")
    assert re.search(r"^import \{[^}]*\bstartPyodide\b[^}]*\bhideJsModules\b[^}]*\} from './drishti_python-start\.js';$", worker, re.M) or \
        re.search(r"^import \{[^}]*\bhideJsModules\b[^}]*\bstartPyodide\b[^}]*\} from './drishti_python-start\.js';$", worker, re.M)
    for own in ("loadPyodide", "unregisterJsModule", "function sameOrigin"):
        assert own not in worker, f"the worker keeps its own {own}"


def test_the_runner_element_is_in_the_web_component_contract_and_the_kind_manifest():
    page = (ROOT / "docs" / "WEB_COMPONENTS.md").read_text(encoding="utf-8")
    assert "#### `<drishti-python-runner>`" in page
    kinds = json.loads((ROOT / "elements" / "drishti_kinds.json").read_text(encoding="utf-8"))["kinds"]
    k = next(x for x in kinds if x["tag"] == "drishti-python-runner")
    assert k["genui"] == "not-offered" and "preview" in k["genuiWhy"], "a preview element is never offered to a generator"
    assert (ROOT / "docs" / "element-contracts" / "drishti-python-runner.md").is_file()
