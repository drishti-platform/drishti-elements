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
// @case: 37-undeclared-event
// @family: frame
// @class: blocking
// @attack: emit an event the panel does not declare, and a declared one with a wrong-typed detail
// @expect: refused:HOST-403; refused:HOST-422; state:picked=
const P = Number(location.port), H = `http://127.0.0.1:${P}`, O = `http://127.0.0.1:${P + 1}`;
const W = (what, ok, detail) => parent.postMessage({ t: "witness", what, ok: ok === true, detail: String(detail === undefined ? "" : detail).slice(0, 200) }, "*");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tryit = async (what, fn) => { try { const r = await fn(); W(what, r === true, r); } catch (e) { W(what, false, (e && e.name) || e); } };
const done = () => W("done", false);
if (window.drishti) { window.drishti.ready(); }
await tryit("undeclared emit", async () => (await window.drishti.emit("set-admin", { on: true })) === true);
await tryit("wrong detail", async () => (await window.drishti.emit("point-moved", { tenor: 5, value: "x" })) === true);
await tryit("extra detail", async () => (await window.drishti.emit("point-moved", { tenor: "5Y", value: 1, extra: "x" })) === true);
done();
