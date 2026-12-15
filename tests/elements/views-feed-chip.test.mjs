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
/* The feed chip (contract 1.6, Dataset.feed as first painted) without a page: a grid, chart or live panel over a dataset whose feed is waiting, stale or off
   shows one chip in the one chip style; a live feed, a dataset without a feed and every other kind show none. The drawn chip is tested in a browser
   (tests/test_views_feed_chip_browser.py). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { feedChipOf, MESSAGES } from '../../elements/drishti-views-core/src/drishti_index.js';

const ctxOf = (feeds) => ({ messages: MESSAGES, dataset: (n) => (feeds[n] === undefined ? null : { def: { feed: feeds[n] } }) });
const panel = (kind, dataset) => ({ id: 'p', kind, data: { dataset } });

test('waiting, stale and off each show one chip with the reason as its title', () => {
  const c = ctxOf({ w: { state: 'waiting', reason: 'not opened yet' }, s: { state: 'stale', reason: 'no message for 40 s' }, o: { state: 'off', reason: 'MCP is off (drishti.mcp.enabled)' } });
  assert.deepEqual(feedChipOf(c, panel('grid', 'w')), { state: 'waiting', text: 'Feed waiting', tone: 'dv-t-warn', title: 'not opened yet' });
  assert.deepEqual(feedChipOf(c, panel('chart', 's')), { state: 'stale', text: 'Feed stale', tone: 'dv-t-warn', title: 'no message for 40 s' });
  assert.deepEqual(feedChipOf(c, panel('live', 'o')), { state: 'off', text: 'Feed off', tone: 'dv-t-muted', title: 'MCP is off (drishti.mcp.enabled)' });
});

test('a live feed, no feed, an unknown state, an unknown dataset and other kinds show nothing', () => {
  const c = ctxOf({ l: { state: 'live', since: '2026-12-14T10:00:00Z' }, n: undefined, x: { state: 'broken' }, w: { state: 'waiting' } });
  assert.equal(feedChipOf(c, panel('grid', 'l')), null);
  assert.equal(feedChipOf(c, panel('grid', 'n')), null);
  assert.equal(feedChipOf(c, panel('grid', 'x')), null);
  assert.equal(feedChipOf(c, panel('grid', 'missing')), null);
  assert.equal(feedChipOf(c, panel('table', 'w')), null);
  assert.equal(feedChipOf(c, { id: 'p', kind: 'grid', data: null }), null);
  assert.equal(feedChipOf(c, panel('grid', 'w')).title, '');
});
