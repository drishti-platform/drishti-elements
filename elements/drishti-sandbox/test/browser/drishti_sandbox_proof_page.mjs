/*
 * Drishti Elements
 *
 * Copyright (c) 2026 Ashutosh Sinha.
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
/* The page of the browser proof (drishti_sandbox_proof.py): a store, an effect runner, and one code panel mounted through DrishtiSandbox. */
import { DrishtiSandbox } from '../../src/drishti_index.js';

const values = { picked: null }, subs = [];
const proof = window.__proof = { mounted: false, status: null, store: values, effects: [] };
const store = {
  get: (k) => values[k],
  set: (k, v) => { values[k] = v; subs.forEach((f) => f(k, v)); },
  subscribe: (f) => { subs.push(f); return () => { subs.splice(subs.indexOf(f), 1); }; },
};
const kase = new URLSearchParams(location.search).get('case') || 'curve';
DrishtiSandbox.mount(document.getElementById('host'), {
  app: kase, version: '1', page: 'main', panel: 'curve', store: store,
  effects: (event, detail) => { proof.effects.push([event, detail]); },
  onStatus: (s) => { proof.status = s; },
}).then((h) => { proof.mounted = true; proof.status = h.status; });
