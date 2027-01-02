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
/* i10b linked and live, slice S2 (brushing and badges, then the chip strip): what a panel can pick (specOf), the keys on every shape, the contexts a brush
   publishes, the history (undo, redo), the effect of a brush on each panel (filtered, highlighted, not filtered, refused), the "re-asking" state, the chip
   strip (one row, the mode as glyph and word, the keys, one announcement with the server's count). Synthetic data only. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../../elements/drishti-linked/src/drishti_index.js';
import * as B from '../../elements/drishti-linked-brush/src/drishti_brush-entry.js';
import * as K from '../../elements/drishti-linked-chips/src/drishti_chips-entry.js';
const L = Object.assign({}, C, B, K);      // core, brush part, chips part
import * as D from '../../elements/drishti-data-core/src/drishti_index.js';
import { makeDoc, keyEvent } from '../support/fake_dom.mjs';

const WEEKS = []; for (let i = 0; i < 26; i++) { WEEKS.push('W' + (i + 1)); }
const TEAMS = ['Platform', 'Design', 'Data', 'Field Ops'];
const rows = []; for (let i = 0; i < 40; i++) { rows.push({ id: 'T-' + i, team: TEAMS[i % 4], week: i % 26 }); }
const line = { id: 'cost', kind: 'line', title: 'Weekly cost', entry: 'tasks', interact: { as: 'filter', brush: 'x', by: 'week' }, data: { x: WEEKS, series: [{ label: 'Cost', values: WEEKS.map((_, i) => i) }] } };
const bars = { id: 'teams', kind: 'hbar', title: 'Cost by team', entry: 'tasks', interact: { as: 'filter', brush: 'pick', by: 'team' }, data: { bars: TEAMS.map((t, i) => ({ label: t, value: i + 1 })) } };
const grid = { id: 'tasks', kind: 'table', title: 'Tasks', entry: 'tasks', interact: { as: 'filter' }, data: { columns: ['Task', 'Team'], rows: rows.slice(0, 5).map((r) => ({ cells: [{ text: r.id }, { text: r.team }] })) } };
const other = { id: 'other', kind: 'table', title: 'Other', entry: 'plans', interact: { as: 'filter' }, data: { columns: ['x'], rows: [] } };
const scatter = { id: 'sc', kind: 'scatter', title: 'Cost vs weeks', entry: 'tasks', interact: { as: 'filter', brush: 'xy', by: ['week', 'cost'] }, data: { points: [{ x: 1, y: 9, label: 'a' }, { x: 5, y: 3, label: 'b' }, { x: 3, y: 4, label: 'c' }, { x: 8, y: 8, label: 'd' }] } };
const im = (p) => L.readInteract(p);
const timers = () => { const t = { fn: null, set: (fn) => { t.fn = fn; return 1; }, cancel: () => { t.fn = null; }, fire: () => { const f = t.fn; t.fn = null; if (f) { f(); } } }; return t; };
function setup(asks) {
  const frame = new L.PageFrame().declare('tasks', { key: ['id'] }).declare('plans', { key: ['id'] }), tm = timers();
  frame.ingest('tasks', { query: null, asOf: 'live' }, { table: D.ColumnTable.fromRows(rows) });
  frame.ingest('plans', { query: null, asOf: 'live' }, { table: D.ColumnTable.fromRows([{ id: 'P-1', q: 1 }]) });
  const co = new L.LinkCoordinator({ frame: frame, schedule: tm.set, cancel: tm.cancel });
  [line, bars, grid, other].forEach((p) => co.register(p, { ask: (asks || {})[p.id] || null }));
  return { co, tm };
}

test('S2: a panel says what it can pick: steps of a line, bars, the rows of a table, the points of a scatter; a panel that only listens has no brush', () => {
  const sl = L.specOf(line, im(line)), sb = L.specOf(bars, im(bars)), sg = L.specOf(Object.assign({}, grid, { interact: { as: 'filter', brush: 'pick', by: 'team' } }), im(Object.assign({}, grid, { interact: { as: 'filter', brush: 'pick', by: 'team' } })));
  assert.equal(sl.shape, 'range'); assert.equal(sl.items.length, 26); assert.equal(sl.canvas, true);
  assert.equal(sb.shape, 'items'); assert.deepEqual(sb.items.map((i) => i.label), TEAMS); assert.equal(sb.canvas, false);
  assert.equal(sg.items.length, 5); assert.equal(sg.items[0].value, 'Platform', 'a row picks by the column the mapping names');
  const ss = L.specOf(scatter, im(scatter));
  assert.equal(ss.shape, 'rect'); assert.deepEqual(ss.order, [0, 2, 1, 3], 'a scatter reads by x');
  assert.equal(L.specOf(Object.assign({}, line, { kind: 'metric' }), im(Object.assign({}, line, { kind: 'metric' }))), null);
  assert.equal(L.specOf({ id: 'k', kind: 'kv', data: {}, interact: { as: 'filter' } }, im({ id: 'k', kind: 'kv', interact: { as: 'filter' } })), null);
});

test('S2: keys on a line: arrows move, Space picks, Shift+arrows extend, Esc clears; the context is a range of the field', () => {
  const m = new L.BrushModel(L.specOf(line, im(line)));
  assert.deepEqual(m.key(keyEvent('ArrowRight')), { moved: true, changed: false, cleared: false }); assert.equal(m.cursor, 1);
  m.key(keyEvent('End')); assert.equal(m.cursor, 25); m.key(keyEvent('Home')); assert.equal(m.cursor, 0);
  for (let i = 0; i < 9; i++) { m.key(keyEvent('ArrowRight')); }
  assert.equal(m.context(), null, 'moving picks nothing');
  m.key(keyEvent(' ')); assert.deepEqual(m.context(), L.rangeContext('week', 'W10', 'W10'));
  for (let i = 0; i < 7; i++) { m.key(keyEvent('ArrowRight', { shiftKey: true })); }
  assert.deepEqual(m.context(), L.rangeContext('week', 'W10', 'W17')); assert.equal(m.words(), 'W10 to W17');
  m.key(keyEvent('ArrowLeft', { shiftKey: true })); assert.deepEqual(m.context(), L.rangeContext('week', 'W10', 'W16'));
  assert.equal(m.key(keyEvent('Escape')).cleared, true); assert.equal(m.context(), null);
  assert.equal(m.key(keyEvent('Escape', { shiftKey: true })), null, 'Shift+Esc is the page\'s, not the panel\'s');
  m.move(99); assert.equal(m.cursor, 25, 'the cursor stays inside');
});

test('S2: keys on bars: Space picks one, Ctrl+Space adds, Shift+arrows take a run, the same bar again takes it off; the context is a pick of the field', () => {
  const m = new L.BrushModel(L.specOf(bars, im(bars)));
  m.key(keyEvent('ArrowRight')); m.key(keyEvent('ArrowRight')); m.key(keyEvent(' '));
  assert.deepEqual(m.context(), L.pickContext(['team'], [['Data']]));
  m.key(keyEvent('ArrowRight')); m.key(keyEvent(' ', { ctrlKey: true }));
  assert.deepEqual(m.picks, [2, 3], 'Ctrl+Space adds');
  m.key(keyEvent('Home')); m.key(keyEvent(' ')); assert.deepEqual(m.picks, [0], 'Space replaces');
  m.key(keyEvent(' ')); assert.equal(m.context(), null, 'the only picked bar again: off');
  m.key(keyEvent('ArrowRight', { shiftKey: true })); m.key(keyEvent('ArrowRight', { shiftKey: true })); assert.deepEqual(m.picks, [0, 1, 2]);
  m.pick(3, { add: true }); assert.deepEqual(m.picks, [0, 1, 2, 3], 'a click with Shift adds');
  m.pick(3, { add: true }); assert.deepEqual(m.picks, [0, 1, 2], 'and takes off');
});

test('S2: a scatter: `brush: xy` is a box over two fields; the keys pick the points by x and the box is round them', () => {
  const m = new L.BrushModel(L.specOf(scatter, im(scatter)));
  m.setBox(0, 4, 0, 5);
  assert.deepEqual(m.context(), L.filterContext({ and: [{ field: 'week', op: 'gte', value: 0 }, { field: 'week', op: 'lte', value: 4 }, { field: 'cost', op: 'gte', value: 0 }, { field: 'cost', op: 'lte', value: 5 }] }));
  assert.deepEqual(m.selectedLabels(), ['c'], 'the points inside');
  m.clear(); m.key(keyEvent(' ')); m.key(keyEvent('ArrowRight', { shiftKey: true })); m.key(keyEvent('ArrowRight', { shiftKey: true }));
  const t = m.context().tree.and; assert.deepEqual([t[0].value, t[1].value, t[2].value, t[3].value], [1, 5, 3, 9], 'the box round the first three points by x');
  const x = new L.BrushModel(L.specOf(Object.assign({}, scatter, { interact: { as: 'filter', brush: 'x', by: 'week' } }), im(Object.assign({}, scatter, { interact: { as: 'filter', brush: 'x', by: 'week' } }))));
  x.setRange(0, 1); assert.deepEqual(x.context(), L.rangeContext('week', 1, 3), '`brush: x` on a scatter is a range of x');
});

test('S2: a context comes back as the selection (undo, a chip removed), and the selection follows its values when the data is drawn again', () => {
  const m = new L.BrushModel(L.specOf(line, im(line)));
  m.adopt(L.rangeContext('week', 'W3', 'W8')); assert.deepEqual(m.range, [2, 7]);
  m.rebind(L.specOf(Object.assign({}, line, { data: { x: WEEKS.slice(1) } }), im(line))); assert.deepEqual(m.range, [1, 6], 'W3 to W8 are one step earlier now');
  const b = new L.BrushModel(L.specOf(bars, im(bars)));
  b.adopt(L.pickContext(['team'], [['Design'], ['Field Ops']])); assert.deepEqual(b.picks, [1, 3]);
  b.adopt(null); assert.equal(b.active, false);
});

test('S2: describeContext: "Team is Data" for a chip, "Team Data" after "Filtered by"; a range reads Week W10–W17; a box reads both fields', () => {
  assert.deepEqual(L.describeContext(L.pickContext(['team'], [['Data']])), { chip: 'Team is Data', badge: 'Team Data', fields: ['team'] });
  assert.equal(L.describeContext(L.pickContext(['team'], [['Data'], ['Design']])).chip, 'Team is Data, Design');
  assert.equal(L.describeContext(L.rangeContext('week', 'W10', 'W17')).badge, 'Week W10–W17');
  assert.equal(L.describeContext(L.rangeContext('week', 'W10', 'W10')).chip, 'Week W10');
  assert.equal(L.describeContext({ kind: 'keys', ids: ['a', 'b'] }).chip, '2 rows picked');
  const box = new L.BrushModel(L.specOf(scatter, im(scatter))); box.setBox(1, 5, 3, 9);
  assert.equal(L.describeContext(box.context(), { labels: (f) => ({ week: 'Week', cost: 'Cost' }[f]) }).chip, 'Week 1–5, Cost 3–9');
  assert.equal(L.describeContext(null).chip, '');
  assert.equal(L.fieldLabel('week_no'), 'Week no');
});

test('S2: undo and redo walk the brushes; a new change drops what was undone; a panel leaving is not a step', async () => {
  const { co } = setup();
  assert.equal(co.canUndo, false);
  co.publish('teams', L.pickContext(['team'], [['Data']])); co.publish('cost', L.rangeContext('week', 'W1', 'W5'));
  assert.deepEqual(Object.keys(co.contexts()), ['teams', 'cost']);
  assert.equal(co.undo(), true); assert.deepEqual(Object.keys(co.contexts()), ['teams']);
  assert.equal(co.canRedo, true); assert.equal(co.redo(), true); assert.deepEqual(Object.keys(co.contexts()), ['teams', 'cost']);
  co.undo(); co.publish('cost', L.rangeContext('week', 'W2', 'W3')); assert.equal(co.canRedo, false, 'a new change ends the redo line');
  co.clearGroup(); assert.deepEqual(co.contexts(), {}); co.undo(); assert.deepEqual(Object.keys(co.contexts()).sort(), ['cost', 'teams']);
  const was = co._hist.undo.length; co.unregister('cost'); assert.equal(co._hist.undo.length, was, 'unregister is not a step');
  assert.equal(co.undo() && true, true);
});

test('S2: the effect of a brush on each panel: filtered, highlighted, left out, "not filtered (no such field)", "refused (restricted field)"; the mode of the chip is authored', () => {
  const frame = new L.PageFrame().declare('tasks', { key: ['id'] }).declare('plans', { key: ['id'] });
  frame.ingest('tasks', { query: null, asOf: 'live' }, { table: D.ColumnTable.fromRows(rows) });
  frame.ingest('plans', { query: null, asOf: 'live' }, { table: D.ColumnTable.fromRows([{ id: 'P-1', q: 1 }]) });
  const co = new L.LinkCoordinator({ frame: frame });
  const pubs = Object.assign({}, bars, { interact: { as: 'filter', brush: 'pick', by: 'team', to: { hl: 'highlight', gone: 'none' } } });
  co.register(pubs); co.register(grid); co.register(other);
  co.register({ id: 'hl', kind: 'table', entry: 'tasks', title: 'Highlighted', interact: { as: 'filter' } }); co.register({ id: 'gone', kind: 'table', entry: 'tasks', title: 'Gone', interact: { as: 'filter' } });
  co.publish('teams', L.pickContext(['team'], [['Data']]));
  const e = Object.fromEntries(co.effectsOf('teams').map((x) => [x.id, x.effect]));
  assert.deepEqual(e, { teams: 'own', tasks: 'filtered', other: 'not-filtered', hl: 'highlighted', gone: 'left-out' });
  assert.equal(co.modeOf('teams'), 'mixed'); assert.equal(co.effectOn('teams', 'other').skipped[0].code, 'unknown-column');
  const solo = new L.LinkCoordinator({ frame: frame });
  solo.register(bars); solo.register(grid); solo.publish('teams', L.pickContext(['team'], [['Data']]));
  assert.equal(solo.modeOf('teams'), 'filter');
  // a masked column is refused
  const mt = D.ColumnTable.fromRows(rows.map((r) => ({ id: r.id, team: r.team })));
  const masked = new D.ColumnTable(['id', 'team'], [mt.vector('id'), new D.MaskedVector(mt.vector('team'), new Uint8Array(mt.length).fill(1), null)]);
  const mf = new L.PageFrame().declare('tasks', { key: ['id'] }).declare('other', { key: ['id'] });
  mf.ingest('tasks', { query: null, asOf: 'live' }, { table: masked });
  mf.ingest('other', { query: null, asOf: 'live' }, { table: D.ColumnTable.fromRows([{ id: 'x', team: 'Data' }]) });
  const mc = new L.LinkCoordinator({ frame: mf });
  mc.register(Object.assign({}, bars, { id: 'pub', entry: 'other' })); mc.register(grid);
  mc.publish('pub', L.pickContext(['team'], [['Data']]));
  assert.equal(mc.effectOn('pub', 'tasks').effect, 'refused');
});

test('S2: the panels are asked ("re-asking" on, then off), the answers are heard, and one settle comes after all of them with the server\'s count', async () => {
  const log = [], answers = {};
  const { co, tm } = setup({ tasks: () => async () => ({ count: 1204, version: { epoch: 1, seq: 1 } }), cost: () => async () => ({ count: 26, version: { epoch: 1, seq: 1 } }) });
  co._panels.get('tasks').ask = async () => ({ count: 1204, version: { epoch: 1, seq: 1 } });
  co._panels.get('cost').ask = async () => ({ count: 26, version: { epoch: 1, seq: 1 } });
  co.onAsk((id, on) => log.push(id + (on ? '+' : '-'))); co.onAnswered((id, a) => { answers[id] = a.count; }); const settled = []; co.onSettled((s) => settled.push(s));
  co.publish('teams', L.pickContext(['team'], [['Data']]));
  tm.fire(); await co.flush();
  assert.deepEqual(log.sort(), ['cost+', 'cost-', 'tasks+', 'tasks-']);
  assert.deepEqual(answers, { tasks: 1204, cost: 26 });
  assert.equal(settled.length, 1); assert.equal(settled[0].rows, 1204, 'the first row-listing panel\'s own count, as given, never a sum');
  assert.equal(settled[0].change.type, 'publish');
});

function strip(extra) {
  const doc = makeDoc(), s = setup(extra), said = []; const host = doc.body;
  const cs = new L.ChipStrip(doc, s.co, { host: host, announce: (t) => said.push(t) });
  return Object.assign({ doc, cs, said }, s);
}

test('S2 chip strip: one toolbar with a hint inside it; a chip says its mode as glyph and word and where it came from', () => {
  const { cs, co } = strip();
  assert.equal(cs.el.getAttribute('role'), 'toolbar'); assert.match(cs.hint.textContent, /Nothing picked/); assert.equal(cs.hint.hidden, false);
  assert.equal(cs.undoBtn.getAttribute('aria-disabled'), 'true');
  co.publish('teams', L.pickContext(['team'], [['Data']]));
  const chip = cs.chips.children[0];
  assert.equal(chip.tagName, 'BUTTON'); assert.equal(chip.children[0].getAttribute('aria-hidden'), 'true'); assert.equal(chip.children[1].textContent, 'filter');
  assert.match(chip.textContent, /Team is Data · from Cost by team/);
  assert.equal(cs.hint.hidden, true); assert.equal(cs.undoBtn.getAttribute('aria-disabled'), 'false'); assert.equal(cs.clearBtn.getAttribute('aria-disabled'), 'false');
  assert.equal(chip.getAttribute('tabindex') === '0' || cs.items().filter((b) => b.getAttribute('tabindex') === '0').length === 1, true, 'one tab stop');
});

test('S2 chip strip: the chip menu lists each panel\'s effect, including "not filtered (no such field)", and Enter opens it, Esc closes and gives focus back', () => {
  const { cs, co, doc } = strip();
  co.publish('teams', L.pickContext(['team'], [['Data']]));
  const chip = cs.chips.children[0]; chip.focus(); chip.click();
  const pop = doc.body.querySelector('[role="dialog"]');
  assert.ok(pop && doc.activeElement === pop);
  const words = pop.querySelectorAll('li').map((l) => l.textContent);
  assert.ok(words.some((w) => /Tasks.*filtered/.test(w)), words.join('|'));
  assert.ok(words.some((w) => /Other.*not filtered \(no such field\)/.test(w)), words.join('|'));
  assert.ok(words.some((w) => /Cost by team.*this panel/i.test(w)));
  pop.dispatch('keydown', { key: 'Escape' });
  assert.equal(doc.body.querySelector('[role="dialog"]'), null); assert.equal(doc.activeElement, chip);
});

test('S2 chip strip: Delete removes a chip and focus goes to the next; Shift+Esc clears all; Ctrl+Z / Ctrl+Y outside an editor only', () => {
  const { cs, co, doc } = strip();
  co.publish('teams', L.pickContext(['team'], [['Data']])); co.publish('cost', L.rangeContext('week', 'W1', 'W5'));
  const [a, b] = Array.from(cs.chips.children); assert.equal(cs.chips.children.length, 2);
  a.focus(); a.dispatch('keydown', keyEvent('Delete', { target: a }));
  assert.deepEqual(Object.keys(co.contexts()), ['cost']); assert.equal(doc.activeElement, cs.chips.children[0], 'focus on the next chip');
  assert.match(cs.chips.children[0].textContent, /Week W1–W5/);
  const z = keyEvent('z', { ctrlKey: true, target: doc.body }); doc.listeners.keydown.forEach((f) => f(z));
  assert.deepEqual(Object.keys(co.contexts()).sort(), ['cost', 'teams'], 'Ctrl+Z undoes the removal');
  const input = doc.createElement('input'); doc.body.appendChild(input);
  const z2 = keyEvent('z', { ctrlKey: true, target: input }); doc.listeners.keydown.forEach((f) => f(z2));
  assert.equal(Object.keys(co.contexts()).length, 2, 'in an editor Ctrl+Z is the editor\'s');
  const y = keyEvent('y', { ctrlKey: true, target: doc.body }); doc.listeners.keydown.forEach((f) => f(y)); assert.equal(Object.keys(co.contexts()).length, 1, 'Ctrl+Y does it again');
  co.publish('teams', L.pickContext(['team'], [['Data']]));
  cs.chips.children[0].dispatch('keydown', keyEvent('Escape', { shiftKey: true, target: cs.chips.children[0] }));
  assert.deepEqual(co.contexts(), {}, 'Shift+Esc clears all');
});

test('S2 chip strip: one polite announcement per change, with the server\'s count and never a browser-made one', async () => {
  const asks = { tasks: () => async () => ({ count: 1204, version: { epoch: 1, seq: 1 } }) };
  const { cs, co, tm, said } = strip(asks);
  co._panels.get('tasks').ask = async () => ({ count: 1204, version: { epoch: 1, seq: 1 } });
  co.publish('teams', L.pickContext(['team'], [['Data']])); tm.fire(); await co.flush();
  assert.deepEqual(said, ['Team is Data: 2 panels filtered, 1,204 rows']);
  co.clearGroup(); tm.fire(); await co.flush();
  assert.match(said[1], /^All selections cleared/); assert.equal(said.length, 2);
  assert.ok(cs);
});

test('S2 chip strip: the arrows move between the toolbar\'s buttons and the strip keeps one tab stop', () => {
  const { cs, co, doc } = strip();
  co.publish('teams', L.pickContext(['team'], [['Data']])); co.publish('cost', L.rangeContext('week', 'W1', 'W5'));
  const it = cs.items(); assert.ok(it.length >= 5);
  assert.equal(it.filter((b) => b.getAttribute('tabindex') === '0').length, 1);
  it[0].focus(); cs.el.dispatch('keydown', keyEvent('ArrowRight', { target: it[0] }));
  assert.equal(doc.activeElement, it[1]); assert.equal(it[1].getAttribute('tabindex'), '0'); assert.equal(it[0].getAttribute('tabindex'), '-1');
  cs.el.dispatch('keydown', keyEvent('End', { target: it[1] })); assert.equal(doc.activeElement, it[it.length - 1]);
});

test('S2: the state words of a panel: "Filtered by Week W10–W17, Team Data", Picked on its own, a field it could not take', () => {
  const doc = makeDoc(), { co } = setup(), mk = (id) => { const section = doc.createElement('section'), head = doc.createElement('header'), acts = doc.createElement('span'), body = doc.createElement('div'); head.appendChild(acts); section.appendChild(head); section.appendChild(body); doc.body.appendChild(section); return { id: id, element: section, head: head, acts: acts, body: body }; };
  const f = mk('tasks'), st = new L.PanelState(f, co, { group: 'page' }), o = mk('other'), so = new L.PanelState(o, co, { group: 'page' }), own = new L.PanelState(mk('teams'), co, { group: 'page' });
  co.publish('cost', L.rangeContext('week', 'W10', 'W17')); co.publish('teams', L.pickContext(['team'], [['Data']]));
  [st, so, own].forEach((s) => s.refresh());
  assert.equal(st.badge.textContent, 'Filtered by Week W10–W17, Team Data');
  assert.equal(own.badge.textContent, 'Picked: Team Data · Filtered by Week W10–W17');
  assert.equal(so.badge.textContent, 'Not filtered by Week, Team (no such field)');
  st.asking(true); assert.equal(f.body.getAttribute('aria-busy'), 'true'); assert.equal(st.tag.hidden, false); assert.equal(f.element.classList.contains('dl-asking'), true);
  st.asking(false); assert.equal(f.body.getAttribute('aria-busy'), null);
  st.answered({ count: 0 }); assert.equal(st.zero.hidden, false, 'zero rows: "No rows match"');
  st.zero.children[1].click(); assert.deepEqual(co.contexts(), {}, 'Clear takes the selections that hide every row off, together'); assert.equal(co.canUndo, true);
  co.undo(); assert.equal(Object.keys(co.contexts()).length, 2, 'as one step');
});

test('S2: a histogram: `brush: x` is a range of the field the bins cover (the first bin\'s start to the last bin\'s end), and a context comes back as the bins', () => {
  const bins = [0, 1, 2, 3, 4].map((i) => ({ from: i * 10, to: (i + 1) * 10, count: i + 1, label: (i * 10) + ' to ' + ((i + 1) * 10) }));
  const hist = { id: 'h', kind: 'histogram', title: 'Cost bins', entry: 'tasks', interact: { as: 'filter', brush: 'x', by: ['cost'] }, data: { bins } };
  const s = L.specOf(hist, im(hist));
  assert.equal(s.shape, 'range'); assert.equal(s.canvas, true);
  const m = new L.BrushModel(s);
  m.setRange(1, 3); assert.deepEqual(m.context(), L.rangeContext('cost', 10, 40));
  m.clear(); m.pick(2); assert.deepEqual(m.context(), L.rangeContext('cost', 20, 30), 'a click is one bin');
  m.adopt(L.rangeContext('cost', 10, 40)); assert.deepEqual(m.range, [1, 3]);
});
