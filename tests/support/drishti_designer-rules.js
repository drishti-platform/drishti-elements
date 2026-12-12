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
/* The rules editor harness: window.__harness = {ready, format, changes, inspector}. A Format section the way Rachana Studio draws it: Inspector over formatSections,
   every change read by formatChange and written into a plain format object (a list in the object, the key removed when it is empty). */
(function () {
  'use strict';
  var E = window.Drishti.elements, K = E.designer, h = window.__harness = { ready: false, format: {}, changes: [] };
  var family = { types: ['matrix'], order: ['Conditional formatting'], properties: {
    legacyConditional: { type: 'array', maxItems: 20, items: { type: 'object' }, 'x-label': 'Conditional colours (short form)', 'x-control': 'conditional', 'x-group': 'Conditional formatting' },
    rules: { type: 'array', maxItems: 30, items: { type: 'object' }, 'x-label': 'Conditional formatting', 'x-hint': 'Colour a measure by a rule, a colour scale, icons or a colour per value.', 'x-control': 'rules', 'x-group': 'Conditional formatting' } } };
  try {
    var q = new URLSearchParams(location.search), theme = q.get('theme');
    if (theme) { document.documentElement.setAttribute('data-theme', theme); }
    var env = q.get('bare') ? {} : { measures: ['MTM', 'Notional', 'Delta'], fields: ['DESK', 'CCY'], modelMeasures: ['MTM', 'Notional', 'Delta', 'Vega'] };
    if (q.get('format')) { h.format = JSON.parse(q.get('format')); }
    env.format = h.format; env.stateKey = 'harness';                      // as Rachana Studio gives it: the short form is drawn only when the Sutra already has it
    var sec = K.formatSections(family, 'matrix', env)[0], log = document.getElementById('log');
    var insp = new K.Inspector(document.getElementById('pane'), { schemaFor: function () { return sec.schema; }, valuesFor: function () { return K.formatValues(h.format, sec); }, empty: '', head: function () { return []; }, readOnly: !!q.get('ro') });
    insp.show(['p1']);
    insp.on('change', function (e) {
      var ch = K.formatChange(sec, e.path, e.value, e.values);
      if (ch.problem) { log.textContent = ch.problem; return; }
      if (ch.value === undefined) { delete h.format[ch.key]; } else { h.format[ch.key] = ch.value; }
      h.changes.push(ch);
      log.textContent = JSON.stringify(h.format);
    });
    h.inspector = insp; h.section = sec;
    h.ready = true;
  } catch (e) { h.error = String(e && e.stack || e); h.ready = true; }
})();
