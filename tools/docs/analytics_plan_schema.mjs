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
/* The JSON Schema of drishti-analytics' plan, written from the code (PLAN_SCHEMA, the one home) into docs/api/drishti-analytics-plan.schema.json.

       node tools/docs/analytics_plan_schema.mjs            # write it
       node tools/docs/analytics_plan_schema.mjs --check    # exit 1 when the file is stale (a Node test asks the same) */
import { readFileSync, writeFileSync } from 'node:fs';
import { PLAN_SCHEMA } from '../../elements/drishti-analytics/src/drishti_index.js';

export const SCHEMA_FILE = new URL('../../docs/api/drishti-analytics-plan.schema.json', import.meta.url);
export const schemaText = () => JSON.stringify(PLAN_SCHEMA, null, 2) + '\n';

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  if (process.argv.includes('--check')) {
    let now = '';
    try { now = readFileSync(SCHEMA_FILE, 'utf8'); } catch (e) { now = ''; }
    if (now !== schemaText()) { console.error('docs/api/drishti-analytics-plan.schema.json is stale: run node tools/docs/analytics_plan_schema.mjs'); process.exit(1); }
  } else { writeFileSync(SCHEMA_FILE, schemaText()); console.log('wrote docs/api/drishti-analytics-plan.schema.json'); }
}
