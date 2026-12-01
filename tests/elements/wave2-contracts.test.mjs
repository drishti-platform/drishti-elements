/* Wave 2 (3.5) shared contract stubs (S0): the four parts' entries exist and carry the names the lanes G, T and V fill. A lane replaces a
   `todo` with its real test; it never changes the contract (docs/CONTRACTS.md, "Wave 2 shared contracts"). */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../../elements/drishti-tree/src/drishti_sequence.js';
import * as TH from '../../elements/drishti-views/src/drishti_threads.js';
import * as BD from '../../elements/drishti-views/src/drishti_board.js';
import * as AP from '../../elements/drishti-inputs/src/drishti_approval.js';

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

test.todo('lane T: Sequence draws, steps, folds groups and applies transactions (C2)');
test.todo('lane V: spans, sequence, thread and board kinds paint from contract 1.4 records (C3)');
test.todo('lane G: rdpSource sends sample, around and distinct only when the table declares them (C4)');
