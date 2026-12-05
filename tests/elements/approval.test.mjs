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
/* The approval panel's model without a page: risky paths resolved (one that is not in the request is listed as such), the payload as tree
   rows, earlier approvals (void ones said, an amendment voiding every approval on screen), the action keys, the deadline, the amendment. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as AP from '../../elements/drishti-inputs-approval/src/drishti_approval.js';

const PAYLOAD = { desk: 'Rates', limit: { amount: 5000000, currency: 'USD' }, legs: [{ notional: 10 }, { notional: 20 }] };

test('the part names the panel and the events', () => {
  assert.equal(AP.APPROVAL_PART, 'approval');
  assert.equal(typeof AP.ApprovalPanel, 'function');
  assert.deepEqual([...AP.APPROVAL_EVENTS], ['decided', 'stale', 'edited', 'cancelled', 'next', 'previous']);
});

test('each risky path is resolved against the payload; a missing one is listed, never skipped', () => {
  const f = AP.riskyFields(PAYLOAD, ['limit.amount', 'legs[1].notional', 'limit.hedge', 'nothing.here']);
  assert.deepEqual(f.map((x) => [x.path, x.present, x.value]), [['limit.amount', true, 5000000], ['legs[1].notional', true, 20], ['limit.hedge', false, undefined], ['nothing.here', false, undefined]]);
  assert.deepEqual(AP.riskyFields(PAYLOAD, undefined), []);
});

test('the payload is rows of a tree with depth, branches and the risky mark', () => {
  const rows = AP.payloadRows(PAYLOAD, ['limit.amount']);
  assert.deepEqual(rows.map((r) => r.path), ['desk', 'limit', 'limit.amount', 'limit.currency', 'legs', 'legs[0]', 'legs[0].notional', 'legs[1]', 'legs[1].notional']);
  assert.equal(rows.find((r) => r.path === 'limit').branch, true);
  assert.equal(rows.find((r) => r.path === 'limit.amount').risky, true);
  assert.equal(rows.find((r) => r.path === 'limit.amount').depth, 1);
  assert.equal(rows.find((r) => r.path === 'legs').size, 2);
  const masked = AP.payloadRows({ a: { $masked: true, reason: 'x' } });
  assert.equal(masked[0].branch, false, 'a restricted value is a leaf');
});

test('earlier approvals: a void one says why; an amendment voids every approval on screen only', () => {
  const list = [{ who: 'A', state: 'approved', reason: 'fine' }, { who: 'B', state: 'void', reason: 'the amount changed' }, { who: 'C', state: 'rejected' }];
  const rows = AP.approvalRows(list);
  assert.deepEqual(rows.map((r) => r.text), ['approved: fine', 'void: the amount changed', 'rejected']);
  assert.equal(rows[1].void, true);
  const am = AP.approvalRows(list, true);
  assert.deepEqual(am.map((r) => r.text), ['void: amended', 'void: the amount changed', 'rejected']);
  assert.equal(list[0].state, 'approved', 'the input is not changed');
});

test('an action gets the first letter of its label when it is unique and not the panel\'s own key', () => {
  assert.deepEqual(AP.actionKeys([{ id: 'approve', label: 'Approve' }, { id: 'reject', label: 'Reject' }]), { approve: 'a', reject: 'r' });
  assert.deepEqual(AP.actionKeys([{ id: 'a1', label: 'Approve' }, { id: 'a2', label: 'Amend' }, { id: 'e', label: 'Escalate' }]), {});   // a twice; e is the edit key
});

test('a deadline is milliseconds or an ISO text; anything else is none', () => {
  assert.equal(AP.deadlineMs(5), 5);
  assert.equal(AP.deadlineMs('2026-12-01T00:00:00Z'), Date.parse('2026-12-01T00:00:00Z'));
  assert.equal(AP.deadlineMs(''), null); assert.equal(AP.deadlineMs('soon'), null); assert.equal(AP.deadlineMs(undefined), null);
});

test('an amendment is the leaf changes and the two JSON texts', () => {
  const after = JSON.parse(JSON.stringify(PAYLOAD)); after.limit.amount = 6000000;
  const a = AP.amendment(PAYLOAD, after);
  assert.deepEqual(a.rows, [{ path: 'limit.amount', old: 5000000, value: 6000000 }]);
  assert.ok(a.before.includes('5000000') && a.after.includes('6000000'));
});
