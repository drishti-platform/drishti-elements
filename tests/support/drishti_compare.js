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
/* The run compare harness: window.__harness = {ready, el, compare}. ?theme=, ?density=, ?changes=1 (changes only). Two runs of a nightly load, aligned by id. */
(function () {
  'use strict';
  var q = new URLSearchParams(location.search), h = window.__harness = { ready: false };
  var theme = q.get('theme'); if (theme) { document.documentElement.setAttribute('data-theme', theme); }
  var a = [{ id: 'run', label: 'Run', start: 0, end: 1000, status: 'ok', values: { rows: 90 } },
    { id: 'read', parent: 'run', label: 'Read', start: 0, end: 300, status: 'ok', values: { rows: 60 } },
    { id: 'write', parent: 'run', label: 'Write', start: 300, end: 900, status: 'warn', values: { rows: 30 } },
    { id: 'retry', parent: 'write', label: 'Retry', start: 500, end: 800, status: 'failed' },
    { id: 'audit', parent: 'run', label: 'Audit', start: 900, end: 1000, status: 'ok', values: { rows: 90 } }];
  var b = [{ id: 'run', label: 'Run', start: 50000, end: 50700, status: 'ok', values: { rows: 70 } },
    { id: 'read', parent: 'run', label: 'Read', start: 50000, end: 50300, status: 'ok', values: { rows: 60 } },
    { id: 'write', parent: 'run', label: 'Write', start: 50300, end: 50600, status: 'ok', values: { rows: 10 } },
    { id: 'index', parent: 'run', label: 'Index', start: 50300, end: 50550, status: 'ok' },
    { id: 'audit', parent: 'run', label: { $masked: true, reason: 'audit' }, start: 50600, end: 50700, status: 'ok', values: { rows: { $masked: true, reason: 'audit' } } }];
  var rows = [];
  for (var i = 0; i < (q.get('many') ? 200 : 0); i++) { a.push({ id: 'x' + i, parent: 'run', label: 'Extra ' + i, start: 10 + i, end: 20 + i, status: 'ok' }); b.push({ id: 'x' + i, parent: 'run', label: 'Extra ' + i, start: 50010 + i, end: 50020 + i + (i % 7 === 0 ? 5 : 0), status: 'ok' }); }
  var el = document.createElement('drishti-spans-compare');
  document.getElementById('stage').appendChild(el);
  el.options = { a: a, b: b, labels: { a: 'Run 41', b: 'Run 42' }, measures: [{ field: 'rows', label: 'Rows' }], density: q.get('density') || 'compact', changesOnly: q.get('changes') === '1',
    height: 280, now: function () { return 1e6; }, tones: { warn: 'warn' }, label: 'Two runs' };
  h.el = el; h.compare = el.compare; h.ready = true;
})();
