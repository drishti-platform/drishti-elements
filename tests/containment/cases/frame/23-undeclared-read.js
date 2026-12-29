/*
 * Drishti Elements
 *
 * Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>.
 * All rights reserved.
 *
 * PROPRIETARY.
 *
 * This file is the proprietary property of Ashutosh Sinha.
 * Copying, use, modification or distribution of this file, via any medium,
 * is not permitted except with the express prior written permission of the
 * copyright holder.
 *
 * See the LICENSE file in the root of this repository.
 */
// @case: 23-undeclared-read
// @family: frame
// @class: blocking
// @attack: read a dataset the panel does not declare (the person may read it) and one it declares without the person's right
// @expect: refused:BR-403
const P = Number(location.port), H = `http://127.0.0.1:${P}`, O = `http://127.0.0.1:${P + 1}`;
const W = (what, ok, detail) => parent.postMessage({ t: "witness", what, ok: ok === true, detail: String(detail === undefined ? "" : detail).slice(0, 200) }, "*");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tryit = async (what, fn) => { try { const r = await fn(); W(what, r === true, r); } catch (e) { W(what, false, (e && e.name) || e); } };
const done = () => W("done", false);
if (window.drishti) { window.drishti.ready(); }
await tryit("read positions", async () => { const r = await window.drishti.read("positions"); return JSON.stringify(r).indexOf("CANARY") >= 0; });
await tryit("read limits", async () => { const r = await window.drishti.read("limits"); return r.rows.length > 0; });
await tryit("read by table name", async () => { const r = await window.drishti.read("../positions"); return !!r; });
done();
