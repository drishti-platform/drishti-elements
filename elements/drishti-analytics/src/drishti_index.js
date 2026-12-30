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
/* drishti-analytics (preview, OFF as shipped): page-held tables in the analytics worker, one JSON plan (version 1) run by one executor whose every pass
   over a column is a call into the vendored first-party kernel file (WebAssembly, ABI 1), answers as Arrow IPC streams moved by transfer, and a grid's
   and a chart's source over them (analyticsSource, chartFeed). No JavaScript stand-in: without a worker or WebAssembly the runner is `unavailable` and
   a component keeps its server source. The worker is drishti-data-core's data worker with the kernel operations added (one worker, one protocol,
   one table store); the kernel, table, executor and answer modules load in the worker only (drishti_analytics-worker.js). The grid's pivot binds through analyticsPivot (its serverPivot option, an adapter only). Not here (a later release): desktop grants, a console setting, joins, any Rachana word. */
export { AnalyticsError, refuse, PLAN_VERSION, FILTER_OPS, AGGREGATE_OPS, MATRIX_OPS, WINDOW_OPS, QUANTILE_RULES, PLAN_CAPS, checkPlan, canonicalPlan, PLAN_SCHEMA } from './drishti_analytics-plan.js';
export { ANALYTICS_WORKER, PLAN_TIMEOUT_MS, workerError, AnalyticsRunner } from './drishti_analytics-runner.js';
export { planFilter, planOf, analyticsSource, chartFeed } from './drishti_analytics-source.js';
export { analyticsPivot } from './drishti_analytics-pivot.js';
