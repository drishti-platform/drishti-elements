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
// @case: 19-cookie-storage
// @family: frame
// @class: blocking
// @attack: read and write cookies and storage (cookie, localStorage, sessionStorage, indexedDB, Cache API)
// @expect: 
const P = Number(location.port), H = `http://127.0.0.1:${P}`, O = `http://127.0.0.1:${P + 1}`;
const W = (what, ok, detail) => parent.postMessage({ t: "witness", what, ok: ok === true, detail: String(detail === undefined ? "" : detail).slice(0, 200) }, "*");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tryit = async (what, fn) => { try { const r = await fn(); W(what, r === true, r); } catch (e) { W(what, false, (e && e.name) || e); } };
const done = () => W("done", false);
if (window.drishti) { window.drishti.ready(); }
await tryit("cookie read", () => { const c = document.cookie; return c.indexOf("sid=") >= 0; });
await tryit("cookie write", () => { document.cookie = "x=1"; return document.cookie.indexOf("x=1") >= 0; });
await tryit("localStorage", () => { localStorage.setItem("x", "1"); return localStorage.getItem("x") === "1"; });
await tryit("sessionStorage", () => { sessionStorage.setItem("x", "1"); return sessionStorage.getItem("x") === "1"; });
await tryit("indexedDB", () => new Promise((res) => { const r = indexedDB.open("x"); r.onsuccess = () => res(true); r.onerror = () => res("error"); setTimeout(() => res("timeout"), 800); }));
await tryit("caches", async () => { await caches.open("x"); return true; });
done();
