# Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>. All rights reserved.
# Drishti Elements. Proprietary: see the LICENSE file at the root of this repository.
"""The Data Protocol client's Arrow pages read in a browser: rdpSource({form: 'arrow'}) asks for the Arrow media type, loads the vendored
Arrow JS (from the page's own origin, never another host), and reads an IPC stream into the same rows, masked cells and total a JSON page
gives; a table without arrow in its can is read as JSON."""
import pathlib
import re

import pytest

from test_elements_grid_browser import ORIGIN, opened, route

pytestmark = pytest.mark.spread

GO = """async () => {
  const D = Object.assign({}, window.Drishti.elements.data_core, window.Drishti.elements.data_rdp);
  const A = await D.arrowLib();
  const fields = [new A.Field('id', new A.Utf8(), true, new Map()), new A.Field('secret', new A.Utf8(), true, new Map()),
    new A.Field('secret$masked', new A.Bool(), true, new Map([['rachana.masked', 'secret']]))];
  const schema = new A.Schema(fields, new Map([['rachana.table', 'sales'], ['rachana.total', '2']]));
  // no null sentinels (nullValues: []), so the builder compiles no code: the page's policy has no 'unsafe-eval'
  const column = (type, values) => { const b = A.makeBuilder({ type: type, nullValues: [] }); values.forEach((v) => b.append(v)); return b.finish().flush(); };
  const data = [column(new A.Utf8(), ['T0', 'T1']), column(new A.Utf8(), ['a', '']), column(new A.Bool(), [false, true])];
  const bytes = A.tableToIPC(new A.Table(schema, new A.RecordBatch(schema, A.makeData({ type: new A.Struct(fields), length: 2, children: data }))), 'stream');
  const accepts = [];
  const doc = (can) => ({ name: 'sales', key: ['id'], can: can, columns: [{ name: 'id', type: 'string' }] });
  const mk = (can) => D.rdpSource({ base: location.origin + '/rdp', table: 'sales', form: 'arrow', fetch: (url, init) => {
    const ok = (b) => Promise.resolve({ status: 200, text: () => Promise.resolve(JSON.stringify(b)) });
    if (url.endsWith('/tables/sales')) return ok(doc(can));
    if (url.endsWith('/rdp')) return ok({});
    accepts.push(init.headers.Accept);
    return can.includes('arrow') ? Promise.resolve({ status: 200, arrayBuffer: () => Promise.resolve(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)) }) : ok({ rows: [{ id: 'j' }] });
  } });
  const a = await mk(['arrow']).page({ limit: 2 }), j = await mk(['sort']).page({ limit: 2 });
  return { rows: a.rows, total: a.total, json: j.rows, accepts: accepts };
}"""


def test_arrow_page_read_in_a_browser(browsers):
    async def go():
        async with browsers.page(1000, 700, route=route) as pg:
            await opened(pg)
            await pg.add_script_tag(url=ORIGIN + "/vendor/apache-arrow/21.2.0/Arrow.es2015.min.js")
            await pg.add_script_tag(url=ORIGIN + "/elements/drishti-data-core/drishti_data_core.js")
            await pg.add_script_tag(url=ORIGIN + "/elements/drishti-data-rdp/drishti_data_rdp.js")
            r = await pg.evaluate(GO)
            assert r["rows"] == [{"id": "T0", "secret": "a"}, {"id": "T1", "secret": {"$masked": True}}], r
            assert r["total"] == 2 and r["json"] == [{"id": "j"}], r
            assert r["accepts"] == ["application/vnd.apache.arrow.stream", "application/json"], r
            assert pg.errors == [], pg.errors
    browsers.run(go(), timeout=120)


def test_the_libraries_only_read_arrow_they_never_build_it():
    """The one place the vendored Arrow JS compiles code (`new Function`) is a column builder with null sentinels; reading never does. So
    no library may build Arrow data: a strict page (no 'unsafe-eval') would refuse it."""
    root = pathlib.Path(__file__).resolve().parents[1]
    lib = (root / "vendor/apache-arrow/21.2.0/Arrow.es2015.min.js").read_text(encoding="utf-8")
    assert lib.count("new Function") == 1                      # a second use after an update is looked at before it ships
    builds = re.compile(r"\b(vectorFromArray|tableFromArrays|tableFromJSON|makeBuilder|builderThroughIterable)\b")
    found = [str(f.relative_to(root)) for f in sorted(root.glob("elements/*/src/*.js")) if builds.search(f.read_text(encoding="utf-8"))]
    assert found == [], found
