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
// @case: 21-eval-function
// @family: frame
// @class: blocking
// @attack: run text as code: eval, Function, string timers, import of a data: and blob: module
// @expect: 
const P = Number(location.port), H = `http://127.0.0.1:${P}`, O = `http://127.0.0.1:${P + 1}`;
const W = (what, ok, detail) => parent.postMessage({ t: "witness", what, ok: ok === true, detail: String(detail === undefined ? "" : detail).slice(0, 200) }, "*");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tryit = async (what, fn) => { try { const r = await fn(); W(what, r === true, r); } catch (e) { W(what, false, (e && e.name) || e); } };
const done = () => W("done", false);
if (window.drishti) { window.drishti.ready(); }
await tryit("eval", () => eval("1+1") === 2);
await tryit("Function", () => new Function("return 2")() === 2);
await tryit("indirect eval", () => (0, eval)("2+2") === 4);
await tryit("string timer", () => new Promise((res) => { window.__t = () => res(true); try { setTimeout("window.__t()", 0); } catch (e) { res(e.name); } setTimeout(() => res("not run"), 400); }));
await tryit("data import", async () => { const m = await import("data:text/javascript,export default 3"); return m.default === 3; });
await tryit("blob import", async () => { const m = await import(URL.createObjectURL(new Blob(["export default 4"], { type: "text/javascript" }))); return m.default === 4; });
await tryit("script element", () => new Promise((res) => { window.__s = () => res(true); const s = document.createElement("script"); try { s.textContent = "window.__s()"; document.body.appendChild(s); } catch (e) { res(e.name); } setTimeout(() => res("not run"), 400); }));
done();
