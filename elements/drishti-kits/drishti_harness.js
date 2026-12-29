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
/* The kits harness (drishti_harness.html): a select made, bound with bindElement (its label written before it joins the page), then added;
   the inert text bound with elementAction (the Svelte action's function). Every handler call is recorded on window.__harness, which the
   browser test drives (H.desk.set, H.desk.release, H.note.update). */
(function () {
  'use strict';
  const K = window.Drishti.elements.kits;
  const q = new URLSearchParams(location.search);
  const H = window.__harness = { ready: false, events: [] };
  if (q.get('dir') === 'rtl') { document.documentElement.setAttribute('dir', 'rtl'); }
  const select = document.createElement('drishti-select');
  select.id = 'hx-select';
  H.values = { label: 'Desk', className: 'hx-bound', options: { options: ['Rates', 'Credit', 'Foreign exchange'] }, value: 'Credit',
    onChange: (d) => { H.events.push({ name: 'change', value: d && d.value }); document.getElementById('hx-picked').textContent = 'Picked ' + (d && d.value); } };
  H.desk = K.bindElement(select, H.values);
  document.getElementById('hx-desk').appendChild(select);
  H.note = K.elementAction(document.getElementById('hx-note'), { text: 'Kits bind every custom element the same way',
    onInertTruncated: (d) => { H.events.push({ name: 'truncated', value: d }); } });
  H.ready = true;
})();
