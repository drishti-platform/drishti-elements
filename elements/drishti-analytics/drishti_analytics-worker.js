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
/* The analytics worker (FD-2b section 6): the data worker of drishti-data-core with the kernel operations registered first (an.put, an.query,
   an.drop, an.stats: src/drishti_analytics-ops.js, through the engine's entry), the pattern drishti-grid-columnar's pivot worker uses. One worker, one protocol, one table store:
   the data worker's own operations (decode, bin, column, query, cancel, drop) answer as they do in drishti_data-worker.js.

   Every message passes the guard first (checkMessage: a closed list of operations, each with its own fields; a message that names an address is
   refused). The kernel file and Arrow JS come from fixed addresses beside this file. A page's policy for this worker:
   default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src <the static files>. Started by AnalyticsRunner (src/drishti_analytics-runner.js). */
import { checkMessage, registerAnalyticsOps } from './src/drishti_analytics-engine.js';
import '../drishti-data-core/drishti_data-worker.js';

registerAnalyticsOps();
const handle = self.onmessage;
self.onmessage = (e) => {
  const why = checkMessage(e.data);
  if (why) { self.postMessage({ id: e.data && typeof e.data.id === 'number' ? e.data.id : undefined, ok: false, error: why + ' [AN-400]' }); return undefined; }
  return handle(e);
};
