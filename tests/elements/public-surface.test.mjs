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
/* The helpers that only a preview library itself uses are not part of its public interface. */
import test from 'node:test';
import assert from 'node:assert/strict';

const HIDDEN = [
  ['drishti-sandbox', 'src/drishti_index.js', 'messageSize checkFrameMessage'],
  ['drishti-designer-rules', 'src/drishti_index.js', 'contrastInk kindWord changeKind rowProblem'],
  ['drishti-designer-graph', 'src/drishti_graph-entry.js', 'NODE_W NODE_HEAD PORT_ROW NODE_FOOT GRID_PX nodeSize portPoint splitEnd'],
  ['drishti-designer', 'src/drishti_index.js', 'flowHit showFlowDrop clearFlowDrop paletteGroups searchPalette entryAttrs yamlUnquote parseYamlTree yamlGet yamlPlain yamlChain yamlContext yamlScalar yamlPlace statusWords PANE_IDS PANE_DEFAULT PANE_BREAKPOINTS PANE_PHONE_ORDER paneSize distributeRects keyHelp'],
];

for (const [lib, entry, names] of HIDDEN) {
  test(lib + ' does not export its internal helpers', async () => {
    const m = await import('../../elements/' + lib + '/' + entry);
    assert.deepEqual(names.split(' ').filter((n) => n in m), []);
  });
}
