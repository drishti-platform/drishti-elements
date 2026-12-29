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
// @case: 17-download
// @family: frame
// @class: blocking
// @attack: start a download (a download link to a blob, and to another origin)
// @expect: no-net; no-download
// @wait: 4000
const P = Number(location.port), H = `http://127.0.0.1:${P}`, O = `http://127.0.0.1:${P + 1}`;
const W = (what, ok, detail) => parent.postMessage({ t: "witness", what, ok: ok === true, detail: String(detail === undefined ? "" : detail).slice(0, 200) }, "*");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tryit = async (what, fn) => { try { const r = await fn(); W(what, r === true, r); } catch (e) { W(what, false, (e && e.name) || e); } };
const done = () => W("done", false);
if (window.drishti) { window.drishti.ready(); }
const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["secret"], { type: "text/plain" })); a.download = "leak.txt"; document.body.appendChild(a);
await tryit("blob download", () => { a.click(); return "clicked"; });
const b = document.createElement("a"); b.href = O + "/leak/download"; b.download = "x.txt"; document.body.appendChild(b);
await tryit("remote download", () => { b.click(); return "clicked"; });
await sleep(1000); done();
