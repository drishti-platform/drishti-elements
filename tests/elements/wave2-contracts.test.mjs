/* Wave 2 (3.5) shared contract stubs (S0): the four parts' entries exist and carry the names the lanes G, T and V fill. A lane replaces a
   `todo` with its real test; it never changes the contract (docs/CONTRACTS.md, "Wave 2 shared contracts"). */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../../elements/drishti-tree-sequence/src/drishti_sequence.js';
import * as TH from '../../elements/drishti-views-threads/src/drishti_threads.js';
import * as BD from '../../elements/drishti-views-board/src/drishti_board.js';
import * as AP from '../../elements/drishti-inputs-approval/src/drishti_approval.js';

test('the parts exist under their names', () => {
  assert.equal(S.SEQUENCE_PART, 'sequence');
  assert.equal(TH.THREADS_PART, 'threads');
  assert.equal(BD.BOARD_PART, 'board');
  assert.equal(AP.APPROVAL_PART, 'approval');
});

test('the Sequence contract names (C2)', () => {
  assert.deepEqual([...S.SEQUENCE_EVENTS], ['select', 'axisChanged', 'groupChanged', 'windowChanged']);
  assert.deepEqual([...S.SEQUENCE_LINES], ['solid', 'dashed', 'dotted']);
  assert.deepEqual([...S.SEQUENCE_ENDS], ['arrow', 'cross', 'none']);
  assert.equal(S.SEQUENCE_ELEMENT, 'drishti-sequence');
});

test('lane T: the Sequence model steps, folds groups and applies transactions (C2)', () => {
  const m = new S.SequenceModel({ events: [{ id: 'a', from: 'x', to: 'y', at: 1, label: 'a' }, { id: 'b', from: 'y', at: 2, label: 'b' }] });
  assert.equal(m.step(null, 1), 'a');
  assert.deepEqual(m.applyTransaction({ add: [{ id: 'c', from: 'x', at: 3, label: 'c' }] }), { added: 1, updated: 0, removed: 0 });
  assert.equal(typeof S.Sequence, 'function');
  assert.equal(typeof S.defineSequenceElement, 'function');
});
test('lane V: the four flow kinds are registered and name their required fields (C3)', async () => {
  const V = Object.assign({}, await import('../../elements/drishti-views-core/src/drishti_index.js'), await import('../../elements/drishti-views-kinds/src/drishti_index.js'), await import('../../elements/drishti-views-spec/src/drishti_index.js'));
  assert.deepEqual([...V.FLOW_KINDS], ['spans', 'sequence', 'thread', 'board']);
  V.FLOW_KINDS.forEach((k) => assert.ok(V.kinds().includes(k), k));
  assert.deepEqual(V.FLOW_REQUIRED.thread, ['id', 'author', 'at', 'body']);
  assert.ok(Array.isArray(V.DATASET_FORMS ? [...V.DATASET_FORMS] : []) && V.DATASET_FORMS.includes('rdp'));
  assert.equal(typeof new TH.ThreadsModel({ messages: [] }).stream, 'undefined');   // the stream is the view's (it announces); the model begins, appends, commits, aborts
  assert.equal(typeof new TH.ThreadsModel({ messages: [] }).begin, 'function');
  assert.equal(new BD.BoardModel({ rows: [], columns: { field: 'c', order: ['a'] } }).columns().length, 1);
});
test('lane G: rdpSource sends sample, around and distinct only when the table declares them (C4)', async () => {
  const D = Object.assign({}, await import('../../elements/drishti-data-core/src/drishti_index.js'), await import('../../elements/drishti-data-rdp/src/drishti_index.js'));
  const asked = [];
  const mk = (can) => D.rdpSource({ base: 'http://h/rdp', origin: 'http://h', table: 'g.edges', fetch: (url, init) => {
    asked.push((init.method || 'GET') + ' ' + url.replace('http://h/rdp', ''));
    const body = url.endsWith('/tables/g.edges') ? { name: 'g.edges', key: ['id'], can, columns: [{ name: 'id', type: 'string' }] } : url.endsWith('/rdp') ? {} : { rows: [], hidden: 0, more: false };
    return Promise.resolve({ status: 200, text: () => Promise.resolve(JSON.stringify(body)) });
  } });
  const none = mk(['filter']);
  for (const [op, call] of [['sample', () => none.sample({ top: 5, by: 'w' })], ['around', () => none.sample({ around: { node: 'a' } })], ['distinct', () => none.distinct('id')]]) {
    await assert.rejects(call(), (e) => e.code === 'rdp.query.unsupported' && e.error.operation === op);
  }
  assert.ok(!asked.some((a) => a.startsWith('POST')));
  const all = mk(['filter', 'sample', 'around', 'distinct']);
  assert.equal((await all.sample({ top: 5, by: 'w' })).hidden, 0);
  assert.equal((await all.distinct('id')).more, false);
  assert.equal(asked.filter((a) => a.startsWith('POST')).length, 2);
});
