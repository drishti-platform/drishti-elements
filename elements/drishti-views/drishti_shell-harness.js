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
/* The shell harness (drishti_shell-harness.html): the shell part loaded by loadPart, the captured model read, and the Shell drawn with the options the address
   names; every event of the Shell recorded on window.__shell (and every cancelable one cancelled, so that nothing leaves the page), which the browser test
   drives. */
(function () {
  'use strict';
  const E = window.Drishti.elements;
  const q = new URLSearchParams(location.search);
  const H = window.__shell = { ready: false, error: null, events: [], shell: null, model: null, part: null };
  if (q.get('theme')) { document.documentElement.setAttribute('data-theme', q.get('theme')); }
  H.routes = { home: '/', approvals: '/approvals', bell: '/inbox', enter: '/t', signIn: '/login', command: '/go?q={q}' };
  H.page = {
    title: 'Users', section: 'admin.users', chrome: 'full',
    breadcrumb: [{ label: 'Admin', link: { route: 'admin.home' } }, { label: 'Users', icon: 'users' }],
    notices: [{ id: 'default-password', tone: 'warn', text: 'The default password is still set', dismiss: true }, { id: 'quiet', text: 'Read only until the review ends' }],
    tools: [{ id: 'new', label: 'New user', icon: 'plus', effects: [{ open: 'new-user' }] }, { id: 'drop', label: 'Remove all', tone: 'bad', confirm: 'Remove every user?', effects: [] },
      { id: 'locked', label: 'Lock', disabled: 'Only an owner may lock', effects: [] }, { id: 'export', label: 'Export', icon: 'download', menu: [{ id: 'csv', label: 'CSV', effects: [{ host: 'export.csv' }] }], effects: [] }]
  };
  H.mount = (extra) => {
    if (H.shell) { H.shell.dispose(); }
    const model = JSON.parse(JSON.stringify(H.model));
    if (q.get('signed') === '0') { model.user.signed_in = false; model.menus = []; }
    if (q.get('path')) { model.path = q.get('path'); }
    const o = Object.assign({ model: model, routes: H.routes, fromParam: 'from', mode: q.get('mode') || undefined, page: q.get('page') ? H.page : null,
      links: { route: (r) => (r && r.route === 'admin.home' ? '/admin' : null) } }, extra || {});
    H.shell = new H.part.Shell(document.getElementById('hx-shell'), o);
    H.part.SHELL_EVENTS.forEach((n) => H.shell.on(n, (e) => { H.events.push({ type: n, detail: e.detail }); if (n !== 'theme' && n !== 'fill') { e.preventDefault(); } }));
    return H.shell;
  };
  Promise.all([E.core.loadPart('drishti-views', 'shell'), fetch('../../tests/support/drishti_shell-model.json').then((r) => r.json())]).then(([P, m]) => {
    H.part = P;
    H.model = m.model;
    H.mount();
  }).then(() => { H.ready = true; }, (e) => { H.error = String(e && e.stack || e); H.ready = true; });
})();
