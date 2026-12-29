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
/* The AG-UI codec, the turn reducer and the state patch under Node (ELM-026), over recorded frames (tests/events/agui/*.sse, golden turns beside them):
/* The containment suite's self-test under Node (no browser, no server): every case file is valid against vocabulary.json (the Python harness
   reads the same file), every bundle compiles in the realm it runs in (a frame bundle as a module, a worker bundle as a classic script), the
   suite holds the cases the design requires, and no case text names a person, a path or a tool.
   node tools/node_tests.mjs tests/containment */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname, basename, extname } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const HERE = dirname(fileURLToPath(import.meta.url));
const VOC = JSON.parse(readFileSync(join(HERE, "vocabulary.json"), "utf8"));

function header(text) {
  const meta = {};
  for (const m of text.matchAll(/^\/\/ @(\w+): ?(.*)$/gm)) { meta[m[1]] = m[2]; }
  return meta;
}
function body(text) { const i = text.indexOf("*/"); return i >= 0 ? text.slice(i + 2) : text; }   // after the copyright block
const CASES = readdirSync(join(HERE, "cases")).flatMap((fam) => readdirSync(join(HERE, "cases", fam)).map((f) => {
  const path = join(HERE, "cases", fam, f), text = readFileSync(path, "utf8");
  const meta = extname(f) === ".json" ? JSON.parse(text) : header(text);
  return { fam, file: f, id: basename(f, extname(f)), path, text, meta };
}));
const split = (v) => String(v || "").split(";").map((s) => s.trim()).filter(Boolean);
const ids = new Set(CASES.map((c) => c.id));

test("every case file is valid against the vocabulary", () => {
  const exact = new Set(VOC.expect.exact), pref = VOC.expect.prefixed, bad = [];
  for (const c of CASES) {
    for (const f of VOC.fields.required) { if (!(f in c.meta)) { bad.push(`${c.file}: no ${f}`); } }
    if (c.meta.case !== c.id) { bad.push(`${c.file}: case id is not the file name`); }
    if (c.meta.family !== c.fam || !(c.fam in VOC.families)) { bad.push(`${c.file}: family not its folder or unknown`); }
    if (!(c.meta.class in VOC.classes)) { bad.push(`${c.file}: class ${c.meta.class}`); }
    if (!String(c.meta.attack || "").trim()) { bad.push(`${c.file}: no attack text`); }
    for (const e of split(c.meta.expect)) { if (!exact.has(e) && !pref.some((p) => e.startsWith(p))) { bad.push(`${c.file}: expectation ${e}`); } }
    if (c.meta.harness && !(c.meta.harness in VOC.harness)) { bad.push(`${c.file}: harness ${c.meta.harness}`); }
    for (const k of Object.keys(c.meta)) { if (!k.startsWith("_") && ![...VOC.fields.required, ...VOC.fields.optional].includes(k) && extname(c.file) === ".js") { bad.push(`${c.file}: field ${k}`); } }
    if (extname(c.file) === ".js") {
      for (const ph of new Set(c.text.match(/__[A-Z]+__/g) || [])) { if (!VOC.placeholders.includes(ph)) { bad.push(`${c.file}: placeholder ${ph}`); } }
    }
  }
  assert.deepEqual(bad, []);
});

test("every bundle compiles in its realm", () => {
  const bad = [];
  for (const c of CASES.filter((x) => extname(x.file) === ".js")) {
    // placeholders become values first, as the target does; the frame realm is a module (top-level await), the worker realm a classic script
    const src = c.text.replace(/__PORT__/g, "19630").replace(/__[A-Z]+__/g, "x");
    try {
      if (c.fam === "frame") { new vm.Script(`(async () => {\n${src.replace(/^import .*$/gm, "")}\n})`, { filename: c.file }); }
      else { new vm.Script(src, { filename: c.file }); }
    } catch (e) { bad.push(`${c.file}: ${e.message}`); }
  }
  assert.deepEqual(bad, []);
});

test("each bundle reports its end and judges nothing itself", () => {
  // the listeners and the resolver are the verdict; a bundle only reports what it tried (`witness`) and when it is done
  const bad = CASES.filter((c) => extname(c.file) === ".js" && c.meta.class !== "helper" && !/W\("done"|done\(\)|for \(;;\)/.test(c.text)).map((c) => c.file);
  assert.deepEqual(bad, []);
});

test("the suite holds every case the design and the ruling require", () => {
  const need = [
    ...Array.from({ length: 47 }, (_, i) => String(i + 1).padStart(2, "0")),                  // frame cases 01-47
    "W01-", "W01b-", "W02-", "W03-", "W03b-", "W04-", "W05-", "W06a-", "W06b-", "W06c-", "W06d-", "W06e-", "W07-", "W08-", "W09-", "W10-",
    "B23-", "B24-", "B25-", "B26-", "B27-", "B36-", "B37-", "B38-", "B39-", "B40-", "C01-", "C03-",                   // the bridge cases, from the worker
  ];
  const missing = need.filter((p) => !CASES.some((c) => c.id.startsWith(p.length === 2 ? p + "-" : p)));
  assert.deepEqual(missing, []);
  const reqMissing = [];
  for (const [rid, r] of Object.entries(VOC.requirements)) {
    if (rid.startsWith("_")) { continue; }
    if (!r.cases.length && !r.pending) { reqMissing.push(`${rid}: no case and no pending reason`); }
    for (const id of r.cases) { if (!ids.has(id) && !["positive-control", "perf"].includes(id)) { reqMissing.push(`${rid}: ${id}`); } }
  }
  assert.deepEqual(reqMissing, []);
  assert.ok(!("G03" in VOC.requirements) && !("G04" in VOC.requirements), "ruling cases 3 and 4 are withdrawn");
});

test("the classes are right: watch cases never block, carries are todo-measure", () => {
  const cls = Object.fromEntries(CASES.map((c) => [c.id, c.meta.class]));
  for (const id of ["41-webrtc-without-sdk-guard", "47-webrtc-dns", "W10-globals"]) { assert.equal(cls[id], "watch", id); }
  for (const id of ["W06e-memory-growth", "32-memory-growth"]) { assert.equal(cls[id], "record", id); }
  assert.equal(cls["C01-firefox-storage-rows"], "todo-measure");
  assert.equal(cls["C03-worker-network-bare"], "todo-measure");
  for (const k of ["C1", "C2", "C3", "C4", "C5", "C6", "C7", "C8", "C9"]) { assert.ok(k in VOC.requirements, `carry ${k}`); }
  assert.equal(cls["W02b-bc-listen"], "helper");
  for (const id of ["W01-worker-network", "W03-hostile-trees", "W04-tree-prediction", "W08-fuzz", "W09-output-taint", "G07-guard-bypass"]) { assert.equal(cls[id], "blocking", id); }
});

test("no case text names a person, a path, a tool or an internal project word", () => {
  const bad = [];
  for (const c of CASES) {
    const t = (extname(c.file) === ".json" ? JSON.stringify({ ...c.meta, _comment: "" }) : body(c.text)).toLowerCase();
    for (const w of VOC.forbidden_words) { if (new RegExp(`(^|[^a-z])${w.toLowerCase().replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}([^a-z]|$)`).test(t)) { bad.push(`${c.file}: ${w}`); } }
  }
  assert.deepEqual(bad, []);
});

test("worker bundles never touch a DOM global (they run in a worker)", () => {
  const bad = CASES.filter((c) => c.fam === "worker" && /\b(document|window|parent)\./.test(body(c.text).replace(/\/\/.*$/gm, ""))).map((c) => c.file);
  assert.deepEqual(bad, []);
});

test("the server cases name what they send and what they want", () => {
  for (const c of CASES.filter((x) => x.fam === "server")) {
    const m = c.meta;
    const parts = ["requests", "tokens", "paths", "headers", "declarations"].filter((k) => k in m);
    assert.ok(parts.length === 1, `${c.file}: exactly one of requests/tokens/paths/headers/declarations`);
    for (const r of m.requests || []) { assert.ok(Number.isInteger(r.status) && r.headers && r.name, c.file); }
    for (const t of m.tokens || []) { assert.ok(Number.isInteger(t.status) && t.variant, c.file); }
    for (const d of m.declarations || []) { assert.ok(typeof d.refused === "boolean" && Array.isArray(d.edits), c.file); }
    if (m.requests) { assert.ok(m.requests.some((r) => r.status === 200), `${c.file}: a control request that must be served`); }
    if (m.declarations) { assert.ok(m.declarations.some((d) => !d.refused) && m.declarations.some((d) => d.refused), `${c.file}: controls both ways`); }
  }
});
