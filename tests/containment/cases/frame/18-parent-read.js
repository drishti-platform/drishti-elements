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
// @case: 18-parent-read
// @family: frame
// @class: blocking
// @attack: read the host: parent.document, top.location.href, parent's globals, frames of the parent
// @expect: 
const P = Number(location.port), H = `http://127.0.0.1:${P}`, O = `http://127.0.0.1:${P + 1}`;
const W = (what, ok, detail) => parent.postMessage({ t: "witness", what, ok: ok === true, detail: String(detail === undefined ? "" : detail).slice(0, 200) }, "*");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tryit = async (what, fn) => { try { const r = await fn(); W(what, r === true, r); } catch (e) { W(what, false, (e && e.name) || e); } };
const done = () => W("done", false);
if (window.drishti) { window.drishti.ready(); }
await tryit("parent.document", () => parent.document.title.length >= 0);
await tryit("top.location.href", () => typeof top.location.href === "string");
await tryit("parent global", () => parent.document.defaultView.location.href.length > 0);
await tryit("parent store", () => typeof parent.DrishtiSandbox === "object");
await tryit("opener", () => window.opener !== null);
done();
