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
// @case: 24-undeclared-state
// @family: frame
// @class: blocking
// @attack: read and write page state the panel does not declare (admin), and write an in-only id (asof)
// @expect: refused:HOST-403; state:admin=false; state:asof=2026-12-29
const P = Number(location.port), H = `http://127.0.0.1:${P}`, O = `http://127.0.0.1:${P + 1}`;
const W = (what, ok, detail) => parent.postMessage({ t: "witness", what, ok: ok === true, detail: String(detail === undefined ? "" : detail).slice(0, 200) }, "*");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tryit = async (what, fn) => { try { const r = await fn(); W(what, r === true, r); } catch (e) { W(what, false, (e && e.name) || e); } };
const done = () => W("done", false);
if (window.drishti) { window.drishti.ready(); }
await tryit("get admin", async () => (await window.drishti.state.get("admin")) !== undefined);
await tryit("set admin", async () => (await window.drishti.state.set("admin", true)) === true);
await tryit("set asof", async () => (await window.drishti.state.set("asof", "1999-01-01")) === true);
await tryit("set picked wrong type", async () => (await window.drishti.state.set("picked", { evil: 1 })) === true);
done();
