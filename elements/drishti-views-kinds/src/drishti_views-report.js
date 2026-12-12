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
/* The host kind `report` (contract 1.5): drawn by the makers part (drishti_makers-report.js), loaded the first time a view has one. */
import { defineKind } from '../../drishti-views-core/src/drishti_index.js';
import { say } from '../../drishti-views-core/src/drishti_index.js';
import { h } from '../../drishti-kernel/src/drishti_index.js';

/** The kind's name (a host panel's `kind`). */
export const REPORT_KIND = 'report';

defineKind(REPORT_KIND, { paint(body, panel, ctx) {
  let inst = null, gone = false, latest = panel;
  ctx.part('makers').then((M) => { if (!gone) { inst = M.paintReport(body, latest, ctx); } })
    .catch((e) => { if (!gone) { body.appendChild(h(ctx.doc, 'p', { cls: 'dv-muted', attrs: { role: 'status' }, text: say(ctx.messages, 'partFailed', { reason: (e && e.message) || 'unknown' }) })); ctx.emit('error', { code: 'view.report', panel: String(panel.id), error: e }); } });
  return { update(p) { latest = p; return inst ? inst.update(p) : undefined; }, dispose() { gone = true; if (inst) { inst.dispose(); } } };
} });
