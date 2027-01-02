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
/* A large graph's first frame is drawn over several tasks: the steps must make the very calls the whole frame makes (node --test). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { CanvasRenderer } from '../../elements/drishti-graph-core/src/drishti_index.js';

const recorder = () => {
  const ops = [];
  const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : (...a) => { ops.push(String(k) + '(' + a.join(',') + ')'); }), set: (t, k, v) => { ops.push(String(k) + '=' + v); t[k] = v; return true; } });
  return { ops, renderer: new CanvasRenderer({ getContext: () => ctx, style: {} }) };
};
const frame = (nodes, edges) => {
  const ids = Array.from({ length: nodes }, (_, i) => 'n' + i);
  return { nodes: ids.map((id) => ({ id, label: id })), edges: Array.from({ length: edges }, (_, i) => ({ id: 'e' + i, source: ids[i % nodes], target: ids[(i * 7 + 1) % nodes] })),
    pos: new Map(ids.map((id, i) => [id, { x: i % 100, y: Math.floor(i / 100) }])), look: new Map(ids.map((id) => [id, { r: 4, colour: '#000', shape: 'circle' }])), edgeLook: new Map(),
    selected: new Set(), path: null, directed: false, theme: { font: 'f', muted: 'm', surface: 's', ground: 'g', border: 'b', ink: 'i', tones: { accent: 'a', link: 'l', bad: 'x' } }, labelSize: 11 };
};

test('a frame of 12,000 edges in steps makes the calls of the whole frame, with no stroke of more than a slice', () => {
  const f = frame(300, 12000), whole = recorder(), stepped = recorder();
  whole.renderer.resize(800, 600, 1); stepped.renderer.resize(800, 600, 1);
  whole.renderer.draw(f, { k: 1, tx: 0, ty: 0 });
  assert.equal(stepped.renderer.slices(f), 3);
  let lines = 0;
  for (const step of [0, 1, 2, 'over']) { stepped.renderer.draw(f, { k: 1, tx: 0, ty: 0 }, step); }
  const drawing = (ops) => ops.filter((o) => /^(moveTo|lineTo|stroke|fill|arc)\(/.test(o));
  assert.deepEqual(drawing(stepped.ops), drawing(whole.ops));
  whole.ops.forEach((o) => { if (o.startsWith('lineTo(')) { lines++; } if (o.startsWith('stroke(')) { assert.ok(lines <= 5000); lines = 0; } });
  assert.equal(stepped.renderer.stats.edges, whole.renderer.stats.edges);
  assert.equal(stepped.renderer.stats.nodes, 300);
});
