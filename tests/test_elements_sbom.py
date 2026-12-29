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

"""The software bill of materials (tools/elements/sbom.py), with no build: it lists every library with its bundle's hash and every row of the vendored
inventory (vendor/VENDOR.md), each vendored folder is in it, every name it gives is in THIRD-PARTY-NOTICES.txt, its licences are on the allow
list, its references hold together, and the same sources give the same bytes. The release tree's own copy is checked in test_elements_dist.py."""
import hashlib
import json
import sys
from pathlib import Path

import pytest

pytestmark = pytest.mark.static   # a quick file check: the gate runs it

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools" / "elements"))
import dist  # noqa: E402
import sbom  # noqa: E402

TRAIN = dist.Train()
VENDOR_MD = (ROOT / "vendor" / "VENDOR.md").read_text(encoding="utf-8")
ALLOWED = set(sbom.SPDX_IDS) | {sbom.PUBLIC_DOMAIN}


@pytest.fixture(scope="module")
def files():
    return sbom.repository_files(TRAIN)


@pytest.fixture(scope="module")
def bom(files):
    return json.loads(sbom.document(TRAIN, files, form="repository"))


def props(c):
    return {p["name"]: p["value"] for p in c.get("properties", [])}


def vendored(bom):
    return [c for c in bom["components"] if c["bom-ref"].startswith("vendor:")]


def test_it_is_cyclonedx_with_unique_references_that_resolve(bom):
    assert bom["bomFormat"] == "CycloneDX" and bom["specVersion"] == "1.5" and bom["serialNumber"].startswith("urn:uuid:")
    assert bom["metadata"]["component"]["version"] == TRAIN.version
    refs = [c["bom-ref"] for c in bom["components"]] + ["drishti-elements"]
    assert len(refs) == len(set(refs))
    for d in bom["dependencies"]:
        assert d["ref"] in refs and all(x in refs for x in d["dependsOn"]), d


def test_every_library_is_listed_with_the_hash_of_its_bundle(bom, files):
    own = {c["name"]: c for c in bom["components"] if c["bom-ref"].startswith("elements:")}
    assert set(own) == set(TRAIN.libs)
    for n, c in own.items():
        at = f"elements/{n}/{dist.bundle_name(n)}"
        assert props(c)["drishti:bundle"] == at
        assert {"alg": "SHA-256", "content": hashlib.sha256(files[at]).hexdigest()} in c["hashes"], n


def test_it_matches_the_vendored_inventory_row_for_row(bom):
    rows = [r for r in dist.vendor_rows(VENDOR_MD) if r["folder"] not in dist.TEST_ONLY_VENDOR]      # a tests-only component is not released
    listed = [props(c)["drishti:vendorRow"] for c in vendored(bom)]
    assert listed == [r["library"] for r in rows]
    folders = {props(c).get("drishti:path", "").split("/")[1] for c in vendored(bom) if props(c).get("drishti:path", "").startswith("vendor/")}
    assert {d.name for d in (ROOT / "vendor").iterdir() if d.is_dir() and d.name not in dist.TEST_ONLY_VENDOR} <= folders
    for c in vendored(bom):
        p = props(c)
        if p.get("drishti:path"):
            assert (ROOT / p["drishti:path"]).exists() == ("drishti:pathSha256" in p), c["name"]


def test_every_vendored_name_is_in_the_third_party_notices(bom):
    notices = dist.third_party_notices(ROOT / "vendor", VENDOR_MD, TRAIN.version, ROOT / "tools" / "vendor").decode("utf-8")
    for c in vendored(bom):
        assert props(c)["drishti:vendorRow"] in notices, c["name"]
        assert props(c)["drishti:licenceText"] in notices, c["name"]
        if "pedigree" in c:
            folder = c["pedigree"]["notes"].split("see ")[1].split(" ")[0]
            assert f"Changes made to it ({folder})" in notices, folder


def test_every_licence_is_on_the_allow_list(bom):
    for c in vendored(bom):
        (lic,) = c["licenses"]
        assert lic["license"].get("id", lic["license"].get("name")) in ALLOWED, c["name"]


def test_npm_packages_carry_a_package_url():
    rows = {r["library"].split(" (")[0]: r for r in dist.vendor_rows(VENDOR_MD)}
    cm = next(r for k, r in rows.items() if k.startswith("CodeMirror"))
    assert sbom.purl_of(cm, "5.65.21") == "pkg:npm/codemirror@5.65.21"
    arrow = next(r for k, r in rows.items() if k.startswith("Apache Arrow"))
    assert sbom.purl_of(arrow, "21.2.0") == "pkg:npm/apache-arrow@21.2.0"


def test_a_vendored_folder_the_inventory_does_not_name_cannot_ship(tmp_path):
    """The bill reads the inventory through the notices' own reader; a stray folder already stops the release there (dist.DistError)."""
    (tmp_path / "stray").mkdir()
    with pytest.raises(dist.DistError, match="stray"):
        dist.third_party_notices(tmp_path, "| Library | Version | Licence | Where | In git | Loaded by |\n|---|---|---|---|---|---|\n", "9.9.9")


def test_the_same_sources_give_the_same_bytes(files):
    assert sbom.document(TRAIN, files) == sbom.document(TRAIN, files)
    assert b'"timestamp"' not in sbom.document(TRAIN, files)
