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
/* A ViewModel chart panel (DataChart, contract 1.1 and 1.7) under Node: the ONE option builder. A chart panel's type, fields and keys are read with the rows of its
/* Writes chart-looks-before.json: what every chart of chart_looks_cases.mjs draws (panelVisual's spec, panelOption's option) with the code as it stands. Run it ONLY
   on code that has none of the looks (A4b E0a): node tests/elements/fixtures/gen_chart_looks_before.mjs */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import * as R from '../../../elements/drishti-chart-report/src/drishti_index.js';
import { CASES, ENV } from './chart_looks_cases.mjs';

const out = {};
for (const c of CASES) {
  out[c.name] = { spec: JSON.stringify(R.panelVisual(c.d, c.rows, { id: 'c' }).spec), option: JSON.stringify(R.panelOption(c.d, c.rows, ENV, { id: 'c' })) };
}
writeFileSync(join(dirname(fileURLToPath(import.meta.url)), 'chart-looks-before.json'), JSON.stringify(out, null, 1) + '\n');
console.log('wrote ' + Object.keys(out).length + ' charts');
