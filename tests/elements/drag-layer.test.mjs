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
/* Elements 5.3, the drag layer without a browser (node --test, tests/support/fake_dom.mjs): the panels that offer a drag, where a reorder lands,
   the four view events in the shape the 1.13 painter reads, the item dimmed at its target until the host answers, a refusal back in place
   with the server's words and Dismiss, "Move to…" from the keyboard, a right click and a long press, Escape, and a plain swipe that only
   scrolls. The drawn look and axe run in the browser suite. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { FakeEvent, fakePage } from '../support/fake_dom.mjs';
import * as D from '../../elements/drishti-views-drag/src/drishti_index.js';
import { DragLayer } from '../../elements/drishti-views-drag/src/drishti_index.js';

test('drag model: what a panel offers; an older board without a move list offers nothing', () => {
  assert.equal(D.dragFacts({ id: 'b', kind: 'board', data: {} }), null);
  assert.equal(D.dragFacts({ id: 'b', kind: 'board', on: { move: [{ do: 'host' }] } }).move, 'board');
  assert.equal(D.dragFacts({ id: 't', kind: 'tree', reparent: true }).move, 'tree');
  assert.equal(D.dragFacts({ id: 't', kind: 'table', reparent: true }), null);
  assert.equal(D.dragFacts({ id: 'q', kind: 'table', reorder: true }).reorder, true);
  assert.equal(D.dragFacts({ id: 'q', kind: 'chart', reorder: true }), null);
  const f = D.dragFacts({ id: 'u', kind: 'table', drag: { as: 'trade' }, drop: { accepts: ['trade', 'Bad', 'x'.repeat(40), 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] } });
  assert.deepEqual([f.drag, f.accepts], ['trade', ['trade', 'a', 'b', 'c', 'd', 'e', 'f', 'g']]);
  assert.equal(D.lifts(D.dragFacts({ id: 'n', kind: 'table', drop: { accepts: ['trade'] } })), false);
  assert.deepEqual(D.DRAG_EVENTS, ['move', 'reorder', 'drop', 'move-to']);
});

test('drag model: where a reorder lands, nothing for a place it is already in', () => {
  const k = ['a', 'b', 'c', 'd'];
  assert.equal(D.reorderBefore(k, 'b', 'd', false), 'd');
  assert.equal(D.reorderBefore(k, 'b', 'c', false), null);
  assert.equal(D.reorderBefore(k, 'b', 'b', true), null);
  assert.equal(D.reorderBefore(k, 'b', 'a', false), 'a');
  assert.equal(D.reorderBefore(k, 'b', 'd', true), '');
  assert.equal(D.reorderBefore(k, 'd', 'd', true), null);
  assert.equal(D.reorderBefore(k, 'd', '', true), null);
  assert.equal(D.reorderBefore(k, 'x', 'a', false), null);
});

test('drag model: details in the painter\'s shape; the keys that open "Move to…"; a target\'s words', () => {
  assert.deepEqual(D.eventDetail('move', { panel: 'b', key: 'T1', to: 'checking', lane: '', before: 'T2' }), { panel: 'b', key: 'T1', to: 'checking', before: 'T2' });
  assert.deepEqual(D.eventDetail('move', { panel: 't', key: 'CP1', parent: '' }), { panel: 't', key: 'CP1', parent: '' });
  assert.deepEqual(D.eventDetail('reorder', { panel: 'q', key: 'r4', before: '' }), { panel: 'q', key: 'r4' });
  assert.deepEqual(D.eventDetail('drop', { panel: 'ns', type: 'trade', key: 'T1', at: 'T0' }), { panel: 'ns', key: 'T1', type: 'trade', at: 'T0' });
  assert.deepEqual(D.eventDetail('move-to', { panel: 'b', key: 'T1', extra: 1 }), { panel: 'b', key: 'T1' });
  assert.equal(D.opensMenu({ key: 'm' }), true); assert.equal(D.opensMenu({ key: 'M', shiftKey: true }), false);
  assert.equal(D.opensMenu({ key: 'F10', shiftKey: true }), true); assert.equal(D.opensMenu({ key: 'F10' }), false);
  assert.equal(D.opensMenu({ key: 'ContextMenu' }), true); assert.equal(D.opensMenu({ key: 'm', ctrlKey: true }), false);
  const say = (t, v) => t.replace('{type}', v.type);
  assert.deepEqual(D.takes('trade', ['trade'], say), { ok: true, words: 'Accepts: trade. Release to add.' });
  assert.deepEqual(D.takes('trade', ['counterparty'], say), { ok: false, words: 'Does not accept: trade.' });
});

// ---- a painted page: a table that reorders and offers trades, a board, a tree, a target that takes trades, one that does not ----------
function page() {
  const p = fakePage(), root = p.host(), d = p.doc;
  const el = (tag, attrs, kids) => { const e = d.createElement(tag); Object.entries(attrs || {}).forEach(([k, v]) => e.setAttribute(k, v)); (kids || []).forEach((c) => e.append(c)); return e; };
  const queue = el('section', {}), tb = el('tbody', {});
  ['r1', 'r2', 'r3', 'r4'].forEach((k) => tb.appendChild(el('tr', { 'data-dv-key': k }, [el('td', {}, ['Row ' + k]), el('td', {}, [el('button', {}, ['Open'])])])));
  queue.appendChild(el('table', {}, [tb]));
  const board = el('section', {}), cols = {};
  ['new', 'checking'].forEach((c) => { const cell = el('div', { 'data-column': c, 'data-lane': 'null' }); const ul = el('ul', {}); cell.appendChild(ul); cols[c] = { cell, ul }; board.appendChild(cell); });
  ['T1041', 'T1042'].forEach((k) => cols.new.ul.appendChild(el('li', { 'data-id': k, tabindex: k === 'T1041' ? '0' : '-1', 'aria-label': 'TRD-' + k.slice(1) }, ['TRD-' + k.slice(1)])));
  cols.checking.ul.appendChild(el('li', { 'data-id': 'T1039', tabindex: '-1' }, ['TRD-1039']));
  const tree = el('section', {}), ul = el('ul', {});
  ['NS-North', 'CP-118', 'NS-South'].forEach((k) => ul.appendChild(el('li', { 'data-dv-key': k }, [k])));
  tree.appendChild(ul);
  const ns = el('section', {}), watch = el('section', {});
  ns.appendChild(el('ul', {}, [el('li', { 'data-dv-key': 'T0977' }, ['TRD-0977'])]));
  [queue, board, tree, ns, watch].forEach((x) => root.appendChild(x));
  const got = [];
  let cancel = false;
  const layer = new DragLayer(root, { emit: (n, det) => { got.push([n, det]); return !cancel; } });
  layer.panel('queue', queue, D.dragFacts({ id: 'queue', kind: 'table', title: 'Work queue', reorder: true, drag: { as: 'trade' } }));
  layer.panel('board', board, D.dragFacts({ id: 'board', kind: 'board', on: { move: [{ do: 'host' }] } }), { items: '[data-id]', keyOf: (e) => e.getAttribute('data-id'), slots: '[data-column]', roving: false });
  layer.panel('tree', tree, D.dragFacts({ id: 'tree', kind: 'tree', reparent: true }));
  layer.panel('ns', ns, D.dragFacts({ id: 'ns', kind: 'table', title: 'Netting set NS-South', drop: { accepts: ['trade'] } }));
  layer.panel('watch', watch, D.dragFacts({ id: 'watch', kind: 'table', title: 'Watch list', drop: { accepts: ['counterparty'] } }));
  let under = null;
  d.elementFromPoint = () => under;
  const point = (type, x, y, extra) => { const e = new FakeEvent(type, Object.assign({ clientX: x, clientY: y, button: 0, pointerType: 'mouse', bubbles: true }, extra)); return e; };
  const press = (target, extra) => { const e = point('pointerdown', 10, 10, extra); e.target = target; target.dispatchEvent(e); };
  const moveOver = (target, x, extra) => { under = target; d.body.dispatchEvent(point('pointermove', x || 40, x || 40, extra)); };
  const release = () => d.body.dispatchEvent(point('pointerup', 40, 40));
  const key = (target, k, extra) => { const e = new FakeEvent('keydown', Object.assign({ key: k, bubbles: true }, extra)); e.target = target; target.dispatchEvent(e); return e; };
  const row = (k) => root.querySelectorAll('[data-dv-key="' + k + '"]')[0];
  const card = (k) => root.querySelectorAll('[data-id="' + k + '"]')[0];
  return { p, root, d, layer, got, queue, board, tree, ns, watch, cols, press, moveOver, release, key, row, card, cancelNext: (on) => { cancel = on; } };
}

test('drag layer: the items are marked for the keyboard and a screen reader; roving focus with the arrows', () => {
  const t = page();
  const r1 = t.row('r1');
  assert.equal(r1.getAttribute('tabindex'), '0');
  assert.equal(t.row('r2').getAttribute('tabindex'), '-1');
  assert.equal(r1.getAttribute('aria-keyshortcuts'), 'M Shift+F10');
  assert.equal(t.root.querySelectorAll('#' + r1.getAttribute('aria-describedby'))[0].textContent, 'Press M or Shift+F10 to move it');
  assert.equal(t.card('T1042').getAttribute('tabindex'), '-1');                    // the board keeps its own focus order
  assert.equal(t.row('T0977').getAttribute('aria-keyshortcuts'), null);             // a drop target only: nothing to pick up
  t.key(r1, 'ArrowDown');
  assert.equal(t.p.doc.activeElement, t.row('r2'));
  assert.equal(t.row('r2').getAttribute('tabindex'), '0');
  t.key(t.row('r2'), 'End');
  assert.equal(t.p.doc.activeElement, t.row('r4'));
});

test('drag layer: M, Shift+F10, the menu key and a right click raise move-to; nothing for a press on a button or a target-only panel', () => {
  const t = page();
  t.key(t.row('r2'), 'm');
  t.key(t.card('T1042'), 'F10', { shiftKey: true });
  t.key(t.row('CP-118'), 'ContextMenu');
  const cm = new FakeEvent('contextmenu', { bubbles: true }); cm.target = t.row('r3'); t.row('r3').dispatchEvent(cm);
  assert.equal(cm.defaultPrevented, true);
  t.key(t.row('T0977'), 'm');
  t.key(t.row('r1').querySelectorAll('button')[0], 'm');
  assert.deepEqual(t.got, [['move-to', { panel: 'queue', key: 'r2' }], ['move-to', { panel: 'board', key: 'T1042' }], ['move-to', { panel: 'tree', key: 'CP-118' }], ['move-to', { panel: 'queue', key: 'r3' }]]);
});

test('drag layer: inside a shadow root the place under the pointer is asked of that root, not of the document (which answers the host)', () => {
  const t = page();
  let under = null;
  t.d.elementFromPoint = () => null;                                                 // the document sees only the host element
  t.root.getRootNode = () => ({ elementFromPoint: () => under });
  t.press(t.row('r4').children[0]);
  under = t.row('r2').children[0];
  t.d.body.dispatchEvent(new FakeEvent('pointermove', { clientX: 40, clientY: 40, button: 0, pointerType: 'mouse', bubbles: true }));
  assert.equal(t.row('r2').classList.contains('dv-drag-line-before'), true);
  t.release();
  assert.deepEqual(t.got, [['reorder', { panel: 'queue', key: 'r4', before: 'r2' }]]);
});

test('drag layer: a reorder shows its line, raises reorder, the row waits dimmed at its target, the host\'s answer and draw settle it', () => {
  const t = page();
  t.press(t.row('r4').children[0]);
  t.moveOver(t.row('r2').children[0], 12);                                          // inside the threshold: not lifted yet
  assert.equal(t.root.querySelectorAll('.dv-drag-lift').length, 0);
  t.moveOver(t.row('r2').children[0]);
  assert.equal(t.row('r4').classList.contains('dv-drag-ghost'), true);
  assert.equal(t.root.querySelectorAll('.dv-drag-lift')[0].textContent, 'Row r4Open');
  assert.equal(t.row('r2').classList.contains('dv-drag-line-before'), true);
  t.release();
  assert.deepEqual(t.got, [['reorder', { panel: 'queue', key: 'r4', before: 'r2' }]]);
  assert.equal(t.row('r2').classList.contains('dv-drag-line-before'), false);
  const rows = t.queue.querySelectorAll('tr');
  assert.deepEqual(rows.map((r) => r.getAttribute('data-dv-key') || 'copy'), ['r1', 'copy', 'r2', 'r3', 'r4']);
  assert.equal(rows[1].classList.contains('dv-drag-pending'), true);
  assert.equal(rows[1].getAttribute('aria-busy'), 'true');
  assert.ok(rows[1].textContent.includes('Saving'));
  assert.equal(t.row('r4').hidden, true);
  assert.deepEqual(t.layer.pending, [{ panel: 'queue', key: 'r4', state: 'pending', words: '' }]);
  t.layer.answer('queue', 'r4');
  assert.equal(rows[1].classList.contains('dv-drag-pending'), false);
  const tb = t.queue.querySelectorAll('tbody')[0], r4 = t.row('r4');            // the host draws its data: r4 before r2
  r4.remove(); r4.hidden = false; tb.childNodes.splice(1, 0, r4); r4.parentNode = tb;
  t.layer.refresh('queue');
  assert.equal(t.queue.querySelectorAll('.dv-drag-copy').length, 0);
  assert.deepEqual(t.layer.pending, []);
  assert.equal(r4.classList.contains('dv-drag-pending'), false);
});

test('drag layer: a host draw before its answer keeps the row dimmed where the host put it', () => {
  const t = page();
  t.layer.gesture('queue', 'reorder', { key: 'r1' });
  assert.deepEqual(t.got, [['reorder', { panel: 'queue', key: 'r1' }]]);
  t.layer.refresh('queue');                                                         // the host drew again (its own pending place)
  assert.equal(t.row('r1').classList.contains('dv-drag-pending'), true);
  assert.equal(t.row('r1').hidden, false);
  assert.ok(t.row('r1').textContent.includes('Saving'));
});

test('drag layer: a board card to another stage, refused: back where it was with the server\'s words, Dismiss, said assertively', async () => {
  const t = page();
  t.press(t.card('T1042'));
  t.moveOver(t.cols.checking.cell);
  assert.equal(t.cols.checking.cell.classList.contains('dv-drag-into'), true);
  t.release();
  assert.deepEqual(t.got, [['move', { panel: 'board', key: 'T1042', to: 'checking' }]]);
  assert.deepEqual(t.cols.checking.ul.children.map((c) => c.getAttribute('data-id') || 'copy'), ['T1039', 'copy']);
  assert.equal(t.card('T1042').hidden, true);
  t.layer.answer('board', 'T1042', { refused: 'You raised this one. A second person must confirm it.' });
  assert.equal(t.cols.checking.ul.children.length, 1);
  const c = t.card('T1042');
  assert.equal(c.hidden, false);
  assert.equal(c.classList.contains('dv-drag-refused'), true);
  assert.ok(c.textContent.includes('You raised this one. A second person must confirm it. Back where it was.'));
  await new Promise((r) => setTimeout(r, 40));                                      // the live region is emptied, then filled
  const live = t.p.doc.body.querySelectorAll('[data-drishti-live="assertive"]')[0];
  assert.ok(live && live.textContent.includes('Not moved: You raised this one'));
  const x = c.querySelectorAll('.dv-drag-dismiss')[0];
  assert.equal(x.getAttribute('aria-label'), 'Dismiss: TRD-1042 was not moved');
  x.click();
  assert.equal(c.classList.contains('dv-drag-refused'), false);
  assert.equal(t.p.doc.activeElement, c);
  assert.deepEqual(t.layer.pending, []);
});

test('drag layer: a card dropped before another card in a column; the same cell without a place raises nothing', () => {
  const t = page();
  t.press(t.card('T1042'));
  t.moveOver(t.cols.new.cell);
  assert.equal(t.cols.new.cell.classList.contains('dv-drag-into'), false);
  t.moveOver(t.card('T1039'));
  t.release();
  assert.deepEqual(t.got, [['move', { panel: 'board', key: 'T1042', to: 'checking', before: 'T1039' }]]);
  assert.deepEqual(t.cols.checking.ul.children.map((c) => c.getAttribute('data-id') || 'copy'), ['copy', 'T1039']);
});

test('drag layer: a tree node given a new parent, or the top level', () => {
  const t = page();
  t.press(t.row('CP-118'));
  t.moveOver(t.row('NS-South'));
  assert.equal(t.row('NS-South').classList.contains('dv-drag-into'), true);
  t.release();
  t.press(t.row('NS-North'));
  t.moveOver(t.tree);
  t.release();
  assert.deepEqual(t.got, [['move', { panel: 'tree', key: 'CP-118', parent: 'NS-South' }], ['move', { panel: 'tree', key: 'NS-North', parent: '' }]]);
  assert.equal(t.tree.querySelectorAll('.dv-drag-child').length, 1);
});

test('drag layer: across panels a target says in words whether it takes the type; only an accepting one raises drop', () => {
  const t = page();
  t.press(t.row('r3'));
  t.moveOver(t.watch);
  assert.equal(t.watch.classList.contains('dv-drag-no'), true);
  assert.equal(t.watch.textContent, 'Does not accept: trade.');
  t.moveOver(t.row('T0977'));
  assert.equal(t.watch.classList.contains('dv-drag-no'), false);
  assert.equal(t.ns.classList.contains('dv-drag-ok'), true);
  assert.ok(t.ns.textContent.includes('Accepts: trade. Release to add.'));
  t.release();
  assert.deepEqual(t.got, [['drop', { panel: 'ns', key: 'r3', type: 'trade', at: 'T0977' }]]);
  assert.equal(t.ns.querySelectorAll('.dv-drag-copy').length, 1);
  assert.ok(t.ns.textContent.includes('Row r3') && !t.ns.textContent.includes('Accepts'));
  assert.notEqual(t.row('r3').hidden, true);
  t.press(t.row('r2'));
  t.moveOver(t.watch);
  t.release();
  assert.equal(t.got.length, 1);
});

test('drag layer: a drop is settled by the answer: taken, its copy loses Saving until the target is drawn; refused, the copy goes and the item says why', async () => {
  const t = page();
  const drop = (k) => { t.press(t.row(k)); t.moveOver(t.row('T0977')); t.release(); };
  drop('r3');
  assert.deepEqual(t.layer.pending, [{ panel: 'queue', key: 'r3', state: 'pending', words: '' }]);
  assert.equal(t.row('r3').classList.contains('dv-drag-pending'), false);               // the item never left its panel
  t.layer.answer('ns', 'r3');                                                             // answered by the target the drop named
  const copy = t.ns.querySelectorAll('.dv-drag-copy')[0];
  assert.ok(copy && !copy.classList.contains('dv-drag-pending') && !copy.textContent.includes('Saving'));
  t.layer.refresh('ns');                                                                  // the host drew the target: the copy and the move go
  assert.equal(t.ns.querySelectorAll('.dv-drag-copy').length, 0);
  assert.deepEqual(t.layer.pending, []);
  drop('r2');
  t.layer.refresh('ns');                                                                  // a draw before the answer keeps the pending copy
  assert.equal(t.ns.querySelectorAll('.dv-drag-copy.dv-drag-pending').length, 1);
  t.layer.answer('queue', 'r2', { refused: 'This trade is already in another netting set.' });   // answered by the item's own panel
  assert.equal(t.ns.querySelectorAll('.dv-drag-copy').length, 0);
  const r = t.row('r2');
  assert.equal(r.classList.contains('dv-drag-refused'), true);
  assert.ok(r.textContent.includes('This trade is already in another netting set. Back where it was.'));
  await new Promise((res) => setTimeout(res, 40));
  const live = t.p.doc.body.querySelectorAll('[data-drishti-live="assertive"]')[0];
  assert.ok(live && live.textContent.includes('Not moved: This trade is already in another netting set.'));
  t.layer.refresh('queue');                                                               // the refusal keeps its words across a draw
  assert.equal(t.row('r2').classList.contains('dv-drag-refused'), true);
  r.querySelectorAll('.dv-drag-dismiss')[0].click();
  assert.deepEqual(t.layer.pending, []);
});

test('drag layer: the hint is added to a row\'s own description, never put in its place', () => {
  const t = page();
  t.row('r1').setAttribute('aria-describedby', 'own-words');
  t.layer.refresh('queue');
  const by = t.row('r1').getAttribute('aria-describedby').split(' ');
  assert.equal(by[0], 'own-words');
  assert.equal(by.length, 2);
  t.layer.refresh('queue');
  assert.equal(t.row('r1').getAttribute('aria-describedby').split(' ').length, 2);
});

test('drag layer: Escape puts a held item back; a cancelled event draws nothing', () => {
  const t = page();
  t.press(t.row('r4'));
  t.moveOver(t.row('r1'));
  const e = new FakeEvent('keydown', { key: 'Escape', bubbles: true }); t.p.doc.body.dispatchEvent(e);
  assert.equal(e.defaultPrevented, true);
  assert.equal(t.row('r4').classList.contains('dv-drag-ghost'), false);
  assert.equal(t.root.querySelectorAll('.dv-drag-lift').length, 0);
  t.release();
  assert.deepEqual(t.got, []);
  t.cancelNext(true);
  assert.equal(t.layer.gesture('queue', 'reorder', { key: 'r4', before: 'r1' }), false);
  assert.equal(t.queue.querySelectorAll('.dv-drag-copy').length, 0);
  assert.deepEqual(t.layer.pending, []);
});

test('drag layer: touch lifts after a long press; a swipe only scrolls; a long press let go opens "Move to…"', () => {
  const t = page(), touch = { pointerType: 'touch' };
  t.press(t.card('T1041'), touch);
  t.moveOver(t.cols.checking.cell, 60, touch);                                       // moved before the long press: a scroll
  t.p.advance(600);
  t.release();
  assert.deepEqual(t.got, []);
  t.press(t.card('T1041'), touch);
  t.p.advance(500);
  assert.equal(t.card('T1041').classList.contains('dv-drag-ghost'), true);
  const tm = new FakeEvent('touchmove', { cancelable: true }); t.p.doc.dispatchEvent ? t.p.doc.dispatchEvent(tm) : null;
  t.moveOver(t.cols.checking.cell, 60, touch);
  t.release();
  assert.deepEqual(t.got, [['move', { panel: 'board', key: 'T1041', to: 'checking' }]]);
  t.press(t.card('T1042'), touch);
  t.p.advance(500);
  t.release();
  assert.deepEqual(t.got[1], ['move-to', { panel: 'board', key: 'T1042' }]);
});

test('drag layer: destroy takes its listeners and its hint away', () => {
  const t = page();
  t.layer.destroy();
  assert.equal(t.root.querySelectorAll('[id^="dv-drag-hint-"]').length, 0);
  t.key(t.row('r1'), 'm');
  assert.deepEqual(t.got, []);
});

test('drag view: the panels a ViewModel offers, nested ones too; a view that offers none binds nothing', async () => {
  const { dragPanels, viewDrag } = await import('../../elements/drishti-views-drag/src/drishti_index.js');
  const vm = { panels: [{ id: 'g', kind: 'group', panels: [{ id: 'q', kind: 'table', reorder: true }] }, { id: 'c', kind: 'chart' }, { id: 'b', kind: 'board', on: { move: [{ do: 'host' }] } }] };
  assert.deepEqual(dragPanels(vm).map((x) => x.facts.panel), ['q', 'b']);
  const p = fakePage(), root = p.host();
  assert.equal(viewDrag({ root, vm: { panels: [{ id: 'c', kind: 'chart' }] }, frames: new Map(), emit: () => true }), null);
});

test('drag view: events leave through the view\'s emit; the board reads its cards; answer and a new ViewModel reach the layer', async () => {
  const { viewDrag } = await import('../../elements/drishti-views-drag/src/drishti_index.js');
  const p = fakePage(), root = p.host(), d = p.doc;
  const mk = (tag, attrs) => { const e = d.createElement(tag); Object.entries(attrs || {}).forEach(([k, v]) => e.setAttribute(k, v)); return e; };
  const q = mk('section'), b = mk('section'), cell = mk('div', { 'data-column': 'done', 'data-lane': 'null' });
  const r1 = mk('div', { 'data-dv-key': 'r1' }), r2 = mk('div', { 'data-dv-key': 'r2' }), card = mk('div', { 'data-id': 'T1' });
  r1.textContent = 'one'; r2.textContent = 'two'; card.textContent = 'T1';
  q.append(r1, r2); b.append(cell, card); root.append(q, b);
  const frames = new Map([['q', { element: q }], ['b', { element: b }]]), got = [];
  const vm = { panels: [{ id: 'q', kind: 'table', reorder: true }, { id: 'b', kind: 'board', on: { move: [{ do: 'host' }] } }] };
  const v = viewDrag({ root, vm, frames, emit: (n, det) => { got.push([n, det]); return true; } });
  const key = (t, k) => { const e = new FakeEvent('keydown', { key: k, bubbles: true }); e.target = t; t.dispatchEvent(e); };
  key(card, 'm');
  assert.deepEqual(got, [['move-to', { panel: 'b', key: 'T1' }]]);
  assert.equal(card.getAttribute('tabindex'), null);                                 // the board keeps its own focus order
  v.layer.gesture('q', 'reorder', { key: 'r2', before: 'r1' });
  assert.deepEqual(got[1], ['reorder', { panel: 'q', key: 'r2', before: 'r1' }]);
  v.answer('q', 'r2', { refused: 'Frozen after the cut-off.' });
  assert.ok(r2.textContent.includes('Frozen after the cut-off.'));
  v.update({ panels: [{ id: 'q', kind: 'table' }] });                                // q offers nothing now, b is gone
  key(r1, 'm');
  assert.equal(got.length, 2);
  v.destroy();
});

test('selection gate: an action that sends a selection is off with words while nothing or too much is selected, on in between', async () => {
  const { eachActions, eachWhy, viewDrag } = await import('../../elements/drishti-views-drag/src/drishti_index.js');
  const act = { id: 'confirm', label: 'Confirm', effects: [{ do: 'host', action: 'trades.confirm', with: { trades: { each: 'blotter', record: { id: '@.ID' }, max: 2 } } }] };
  const vm = { panels: [{ id: 'blotter', kind: 'table', select: 'multi', actions: [act, { id: 'other', label: 'Other', effects: [{ do: 'notify', text: 'x' }] }] }] };
  assert.deepEqual(eachActions(vm), [{ panel: 'blotter', id: 'confirm', each: 'blotter', max: 2 }]);
  assert.equal(eachWhy(0, 2), 'Select one or more rows first');
  assert.equal(eachWhy(3, 2), 'At most 2 rows at a time: 3 are selected');
  assert.equal(eachWhy(2, 2), '');
  const p = fakePage(), root = p.host(), d = p.doc;
  const frame = d.createElement('section'), bar = d.createElement('div'), b = d.createElement('button'), other = d.createElement('button');
  b.setAttribute('data-action', 'confirm'); other.setAttribute('data-action', 'other');
  bar.append(b, other); frame.appendChild(bar); root.appendChild(frame);
  let picks = [], heard = null;
  const v = viewDrag({ root, vm, frames: new Map([['blotter', { element: frame }]]), emit: () => true, selected: () => picks, on: (n, fn) => { heard = fn; return () => { heard = null; }; } });
  assert.equal(b.disabled, true);
  const note = b.nextSibling;
  assert.equal(note.textContent, 'Select one or more rows first');
  assert.equal(b.getAttribute('aria-describedby'), note.id);
  assert.equal(other.disabled, false);
  picks = ['T1', 'T2']; heard();
  assert.equal(b.disabled, false); assert.equal(note.hidden, true);
  picks = ['T1', 'T2', 'T3']; heard();
  assert.equal(b.disabled, true); assert.equal(note.textContent, 'At most 2 rows at a time: 3 are selected');
  assert.equal(bar.querySelectorAll('.dv-each-why').length, 1);
  v.destroy();
  assert.equal(heard, null);
});

test('selection gate: a button the host turned off stays off when the selection fits', async () => {
  const { viewDrag } = await import('../../elements/drishti-views-drag/src/drishti_index.js');
  const vm = { panels: [{ id: 'q', kind: 'grid', actions: [{ id: 'go', effects: [{ do: 'host', with: { rows: { each: 'q', record: {} } } }] }] }] };
  const p = fakePage(), root = p.host(), d = p.doc, frame = d.createElement('section'), b = d.createElement('button');
  b.setAttribute('data-action', 'go'); b.disabled = true; frame.appendChild(b); root.appendChild(frame);
  const v = viewDrag({ root, vm, frames: new Map([['q', { element: frame }]]), emit: () => true, selected: () => ['a'], on: () => null });
  assert.equal(b.disabled, true);
  assert.equal(b.nextSibling.hidden, true);
  v.destroy();
});

test('<drishti-tree> with reparent: a node row dragged onto another raises drishti:move {panel, key, parent} on the element; answerMove settles it', async () => {
  const { treeDrag } = await import('../../elements/drishti-views-drag/src/drishti_index.js');
  const p = fakePage(), d = p.doc, el = d.createElement('drishti-tree');
  el.id = 'org';
  ['NS-1', 'NS-2', 'T-9'].forEach((k) => { const r = d.createElement('div'); r.setAttribute('data-dv-key', k); r.textContent = k; el.appendChild(r); });
  d.body.appendChild(el);
  const got = [];
  el.addEventListener('drishti:move', (e) => got.push(['move', e.detail]));
  el.addEventListener('drishti:move-to', (e) => got.push(['move-to', e.detail]));
  const b = treeDrag(el);
  const row = (k) => el.querySelectorAll('[data-dv-key="' + k + '"]')[0];
  const pt = (type, x) => new FakeEvent(type, { clientX: x, clientY: x, button: 0, pointerType: 'mouse', bubbles: true });
  const down = pt('pointerdown', 10); down.target = row('T-9'); row('T-9').dispatchEvent(down);
  d.elementFromPoint = () => row('NS-2');
  d.body.dispatchEvent(pt('pointermove', 40));
  d.body.dispatchEvent(pt('pointerup', 40));
  assert.deepEqual(got, [['move', { panel: 'org', key: 'T-9', parent: 'NS-2' }]]);
  assert.equal(el.querySelectorAll('.dv-drag-pending').length, 1);
  b.answer('T-9', { refused: 'A trade stays under its netting set' });
  assert.equal(el.querySelectorAll('.dv-drag-pending').length, 0);
  const k = new FakeEvent('keydown', { key: 'm', bubbles: true }); k.target = row('NS-1'); row('NS-1').dispatchEvent(k);
  assert.deepEqual(got[1], ['move-to', { panel: 'org', key: 'NS-1' }]);
  b.destroy();
});

test('<drishti-tree>: a selection reaches the page as drishti:selection-changed {ids, path}, listed in the kinds catalogue with move and move-to', async () => {
  const { Tree } = await import('../../elements/drishti-tree-core/src/drishti_index.js');
  const p = fakePage(), el = p.doc.createElement('drishti-tree'), heard = [];
  el.addEventListener('drishti:selection-changed', (e) => heard.push(e.detail));
  Tree.prototype.emit.call({ events: { emit() {} }, host: el, win: p.doc.defaultView }, 'selectionChanged', { ids: ['NS-1'], path: ['Group', 'NS-1'] });
  assert.deepEqual(heard, [{ ids: ['NS-1'], path: ['Group', 'NS-1'] }]);
  const { readFileSync } = await import('node:fs');
  const kinds = JSON.parse(readFileSync(new URL('../../elements/drishti_kinds.json', import.meta.url), 'utf8')).kinds;
  const tree = kinds.find((x) => x.kind === 'el.tree');
  ['ready', 'selection-changed', 'move', 'move-to'].forEach((n) => assert.ok(Object.values(tree.eventDetail).some((v) => v.dom === 'drishti:' + n), n));
});
