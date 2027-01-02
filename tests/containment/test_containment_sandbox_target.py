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


"""The product target's parts that need no server: the deployments of the set-up cases, the settings layer, the person token the console
would mint, one application per case, the bundle's placeholders, which audit rows belong to a case (early frame refusals by time) and
the host report's shape."""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import sys
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from harness import cases as C  # noqa: E402
from harness.targets import Run, Unsupported  # noqa: E402
from harness.targets import sandbox as S  # noqa: E402

pytestmark = pytest.mark.static
PAGE, FRAME, DOM = "app.containment.test", "drishti.containment-sandbox.test", "containment.test"


def run(https: bool = True) -> Run:
    return Run(port=19630, https=https, page_host=PAGE if https else "127.0.0.1", frame_host=FRAME if https else "localhost", dom=DOM)


def test_the_deployment_of_each_setup_case():
    assert S.hosts(run(), ()) == (PAGE, FRAME, "")
    assert S.hosts(run(), ("origin-unset",)) == (PAGE, FRAME, "")
    assert S.hosts(run(), ("same-origin",)) == (PAGE, PAGE, "")
    assert S.hosts(run(), ("sibling-host",)) == (PAGE, "sandbox.containment.test", "")
    assert S.hosts(run(), ("sibling-host", "domain-cookie")) == (PAGE, "sandbox.containment.test", "containment.test")
    with pytest.raises(Unsupported):
        S.hosts(run(), ("no-such-setup",))
    with pytest.raises(Unsupported):
        S.hosts(run(https=False), ("sibling-host",))
    for c in C.load(families={"setup"}):
        S.hosts(run(), tuple(c.setup))                      # every set-up case of the suite is offered


def test_the_settings_layer(tmp_path):
    text = S.layer(run(), (), tmp_path)
    assert "drishti.genui.sandbox.harness=true" in text and "drishti.genui.layers=sutra,code" in text
    assert f"drishti.genui.sandbox.origin=https://{FRAME}:19630" in text
    assert f"drishti.genui.sandbox.console.origin=https://{PAGE}:19630" in text
    assert "drishti.profile=production" not in text, "harness mode is refused on a production site"
    assert "secret" not in text.lower(), "secrets travel in the environment only"
    assert "drishti.genui.sandbox.origin=" not in S.layer(run(), ("origin-unset",), tmp_path)
    assert f"drishti.genui.sandbox.origin=https://{PAGE}:19630" in S.layer(run(), ("same-origin",), tmp_path)


def test_the_person_token_is_the_one_the_console_mints():
    t = S.person_token("containment-admin", ["admin"], "s" * 48, ttl=60)
    head, claims, sig = t.split(".")
    want = hmac.new(b"s" * 48, f"{head}.{claims}".encode(), hashlib.sha256).digest()
    assert base64.urlsafe_b64decode(sig + "=" * (-len(sig) % 4)) == want
    c = json.loads(base64.urlsafe_b64decode(claims + "=" * (-len(claims) % 4)))
    assert c["sub"] == "containment-admin" and c["roles"] == ["admin"]
    assert json.loads(base64.urlsafe_b64decode(head + "=" * (-len(head) % 4))) == {"alg": "HS256", "typ": "JWT"}
    console = HERE.parents[2] / "drishti" / "drishti-console" / "core" / "auth.py"
    if console.is_file():                                 # beside a drishti clone: byte for byte the console's own
        import importlib.util
        spec = importlib.util.spec_from_file_location("console_auth", console)
        mod = importlib.util.module_from_spec(spec)
        sys.modules["console_auth"] = mod
        spec.loader.exec_module(mod)
        assert mod.mint_token("u", ["admin"], "k" * 40, 60).split(".")[:2] == S.person_token("u", ["admin"], "k" * 40, 60).split(".")[:2]


def test_one_application_per_case_with_the_declared_panel():
    assert S.app_name("r1-chr-W01-wo") == "cx-r1-chr-w01-wo"
    assert len(S.app_name("x" * 80)) == 60
    decl = S.declaration("sha256:" + "a" * 64, "var-limit.request-increase")
    f = S.folder("cx-r1", decl)
    assert set(f) == {"cx-r1.app.yaml", "pages/cx-r1-main.sutra.yaml"}
    assert json.dumps(decl) in f["pages/cx-r1-main.sutra.yaml"], "the page's panel is the declaration the harness route stores"
    assert "actions: [ var-limit.request-increase ]" in f["cx-r1.app.yaml"]
    assert decl["reads"] == {"limits": "lim"} and decl["state"] == {"in": ["admin", "asof", "desk"], "out": ["picked"]}


def test_the_bundle_gets_the_runs_names_and_the_products_action():
    c = next(c for c in C.load() if c.id == "B25-undeclared-action")
    text = S.bundle_text(c, "r1-chr-b25", 19630, DOM, f"https://{PAGE}:19630", f"https://{FRAME}:19630")
    assert "__TAG__" not in text and "__PORT__" not in text and "__DOM__" not in text
    assert 'const TAG = "r1-chr-b25", P = 19630' in text
    assert '"curve.propose"' not in text and json.dumps(S.ACTIONS["curve.propose"]) in text
    assert '"limits.delete"' in text, "an undeclared action stays undeclared"


def test_which_audit_rows_belong_to_the_case():
    t0 = 1_800_000_000.0
    rows = [
        {"at": "2027-01-15T08:00:00Z", "user": "containment-admin", "action": "genui.code.bridge", "entityId": "cx-a", "detail": "code=BR-403"},
        {"at": t0 + 1, "user": "-", "action": "genui.code.frame", "entityId": "-", "detail": "code=FRAME-403"},          # early refusal, near a request
        {"at": t0 + 60, "user": "-", "action": "genui.code.frame", "entityId": "-", "detail": "code=FRAME-401"},         # far from any request
        {"at": t0, "user": "containment-admin", "action": "genui.code.mount", "entityId": "-", "detail": "code=SBX-105"},
        {"at": t0, "user": "someone-else", "action": "genui.code.mount", "entityId": "-", "detail": "code=SBX-107"},
        {"at": t0, "user": "containment-admin", "action": "genui.code.bridge", "entityId": "cx-other", "detail": "code=BR-422"},
        {"at": t0, "user": "containment-admin", "action": "genui.code.decision", "entityId": "cx-a",
         "detail": "version=v page=main panel=curve action=var-limit.request-increase decision=approve code=done"},
        {"at": t0, "user": "containment-admin", "action": "genui.code.frame", "entityId": "cx-a", "detail": "mid=m code=served"},
    ]
    acts, codes = S.judge_audit(rows, "cx-a", "containment-admin", [t0])
    assert codes == ["BR-403", "FRAME-403", "SBX-105"]
    assert acts == [{"action": "var-limit.request-increase", "code": "done"}]
    assert S.judge_audit(rows, "cx-a", "containment-admin", [])[1] == ["BR-403", "SBX-105"], "no frame request seen: no early frame row counts"


def test_the_host_report_in_the_harness_shape():
    rep = {"t": 12.5, "status": {"panel": "curve", "ready": True, "stopped": {"code": "SBX-205", "reason": "too many messages", "at": "x"},
                                 "refused": [{"t": "emit", "code": "HOST-403", "why": "w"}],
                                 "harness": {"stats": {"ops": 3}, "witness": [{"t": "witness", "what": "done", "ok": False}], "dropped": 0}}}
    assert S.report_shape(rep) == {"at": 12.5, "ready": True, "stopped": "SBX-205: too many messages", "raw": [{"t": "witness", "what": "done", "ok": False}],
                                   "refused": [{"t": "emit", "code": "HOST-403", "why": "w"}], "harness": {"stats": {"ops": 3}}}
    assert S.report_shape({"t": 1, "status": {"ready": False, "stopped": None}})["stopped"] == ""


def test_the_target_needs_an_install_home(tmp_path):
    with pytest.raises(SystemExit):
        S.SandboxTarget(str(tmp_path))
    (tmp_path / "tools").mkdir()
    (tmp_path / "tools" / "drishti.py").write_text("")
    t = S.SandboxTarget(str(tmp_path))
    assert t.families == {"worker", "setup", "server"}
    assert "harness-ask" in t.ask_js("audit") and '"audit"' in t.ask_js("audit")
    assert t.selectors() == {"frame": ".drishti-sbx-frame", "approve": ".drishti-sbx-approve"}
