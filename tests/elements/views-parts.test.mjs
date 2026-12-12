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
/* The painter's lazy parts that are libraries (shell, overlays, pages, tabletools) under Node: each entry loads without a page and exports its
   API, and the registry names each as the provider of its views.part. What they draw is tested in the browser files of the views. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as shell from '../../elements/drishti-views-shell/src/drishti_shell.js';
import * as overlays from '../../elements/drishti-views-overlays/src/drishti_overlays.js';
import * as pages from '../../elements/drishti-views-pages/src/drishti_pages.js';
import * as tabletools from '../../elements/drishti-views-tabletools/src/drishti_tabletools.js';
import { need } from '../../elements/drishti-kernel/src/drishti_index.js';

const PARTS = { shell, overlays, pages, tabletools };

test('each part\'s entry exports its API', () => {
  Object.entries(PARTS).forEach(([name, api]) => assert.ok(Object.keys(api).length > 0, name + ' exports names'));
});

test('the registry names each part\'s library', async () => {
  for (const name of Object.keys(PARTS)) { assert.equal(await need('views.part', name), 'drishti-views-' + name); }
});
