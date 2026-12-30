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
/* The engine of drishti-analytics: what runs in the analytics worker (the kernel file, tables in its instances, the executor, the Arrow answers and the
   worker operations with their message guard). This entry is the door of the `engine` part: the worker file imports it as an ES module; the part's
   classic script (drishti_analytics_engine.js) is the same API for Node. A page does not load it: the page's side is the library's bundle
   (AnalyticsRunner, analyticsSource, chartFeed). */
export { KERNEL_FILE, KERNEL_SHA256, KERNEL_ABI, EXPECTED, sha256Hex, compileKernel, Block, Kernel } from './drishti_analytics-kernel.js';
export { MAX_WORDS, TABLE_CAPS, capsOf, kindOfArrow, tableFromArrow, tableFromColumns, tableJsBytes, tableKernelBytes } from './drishti_analytics-table.js';
export { SCRATCH, scratchBytes, execute } from './drishti_analytics-exec.js';
export { BATCH_ROWS, writeAnswer } from './drishti_analytics-result.js';
export { MESSAGE_FIELDS, checkMessage, putTable, queryTable, stats, registerAnalyticsOps } from './drishti_analytics-ops.js';
