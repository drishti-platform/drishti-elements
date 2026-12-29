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

"""The signed release zip (tools/elements/sign.py): a throwaway key made in the temporary folder signs a small zip; verify accepts it and
refuses a changed zip, another key and a signature made for something else; the key comes from --key, the environment or config and is never
in the repository, whose config/release.json names none."""
import json
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

import pytest

pytestmark = [pytest.mark.static, pytest.mark.skipif(shutil.which("ssh-keygen") is None, reason="no ssh-keygen")]

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools" / "elements"))
import cli  # noqa: E402
import sign  # noqa: E402


def make_key(folder: Path, name: str = "key") -> Path:
    key = folder / name
    subprocess.run(["ssh-keygen", "-q", "-t", "ed25519", "-N", "", "-C", "throwaway", "-f", str(key)], check=True)
    return key


@pytest.fixture
def release(tmp_path):
    z = tmp_path / "drishti-elements-0.0.0-test.zip"
    with zipfile.ZipFile(z, "w") as f:
        f.writestr("drishti-elements-0.0.0-test/README.md", "# Drishti Elements\n")
    (tmp_path / "keys").mkdir()
    return z, make_key(tmp_path / "keys")


def test_sign_then_verify_and_a_changed_zip_fails(release, capsys):
    z, key = release
    assert cli.main(["sign", "--zip", str(z), "--key", str(key)]) == 0
    sig, pub = z.with_name(z.name + ".sig"), z.with_name(sign.PUB_NAME)
    assert sig.read_text().startswith("-----BEGIN SSH SIGNATURE-----")
    assert pub.read_text().split()[0] == "ssh-ed25519" and pub.read_text().split()[2] == sign.IDENTITY
    assert "PRIVATE" not in pub.read_text()
    assert cli.main(["verify", "--zip", str(z), "--pub", str(pub)]) == 0
    assert "good signature" in capsys.readouterr().out
    with zipfile.ZipFile(z, "a") as f:
        f.writestr("drishti-elements-0.0.0-test/extra.txt", "changed")
    assert cli.main(["verify", "--zip", str(z), "--pub", str(pub)]) == 1
    assert "does not match" in capsys.readouterr().err


def test_another_key_or_another_namespace_does_not_verify(release, tmp_path):
    z, key = release
    sig, pub = sign.sign(z, key)
    other = make_key(tmp_path, "other")
    (tmp_path / "other.pub.txt").write_text(sign.public_key(other))
    with pytest.raises(sign.SignError, match="does not match"):
        sign.verify(z, tmp_path / "other.pub.txt")
    sig.unlink()
    subprocess.run(["ssh-keygen", "-Y", "sign", "-q", "-f", str(key), "-n", "file", str(z)], check=True)
    with pytest.raises(sign.SignError, match="does not match"):
        sign.verify(z, pub)                                   # signed for the namespace "file", not for a release


def test_the_key_comes_from_the_flag_the_environment_or_config_and_never_from_the_repository(release, tmp_path, monkeypatch):
    _, key = release
    monkeypatch.delenv(sign.ENV, raising=False)
    empty = tmp_path / "release.json"
    empty.write_text(json.dumps({"signing_key": ""}))
    with pytest.raises(sign.SignError, match="no signing key"):
        sign.key_path(None, empty)
    assert sign.key_path(str(key), empty) == key.resolve()
    monkeypatch.setenv(sign.ENV, str(key))
    assert sign.key_path(None, empty) == key.resolve()
    monkeypatch.delenv(sign.ENV)
    empty.write_text(json.dumps({"signing_key": str(key)}))
    assert sign.key_path(None, empty) == key.resolve()
    with pytest.raises(sign.SignError, match="no signing key at"):
        sign.key_path(str(tmp_path / "missing"), empty)
    with pytest.raises(sign.SignError, match="inside the repository"):
        sign.key_path(str(ROOT / "config" / "release.json"), empty)
    assert json.loads((ROOT / "config" / "release.json").read_text(encoding="utf-8"))["signing_key"] == ""


def test_sign_without_a_key_refuses(release, monkeypatch, capsys):
    z, _ = release
    monkeypatch.delenv(sign.ENV, raising=False)
    assert cli.main(["sign", "--zip", str(z)]) == 1
    assert "no signing key" in capsys.readouterr().err
