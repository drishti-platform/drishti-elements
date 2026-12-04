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
/* The kinds of contract 1.5 that are documents and states: group (panels nested), prose (a document in blocks), image and alert. Their painters are in the pages part,
   loaded beside the bundle (with its sheet) the first time a view has one; the frame, its states and the update are here. */
import { defineKind } from './drishti_views-kinds.js';

/** The kinds the pages part draws. */
export const PAGE_KINDS = Object.freeze(['group', 'prose', 'image', 'alert']);
const PART = 'drishti-views:pages';

PAGE_KINDS.forEach((kind) => defineKind(kind, { paint(body, panel, ctx) {
  let P = null, drawn = null, gone = false, latest = panel;
  const draw = () => { if (drawn) { drawn.dispose(); } drawn = P.paint(kind, body, latest, ctx); ctx.emit('drawn', { panel: String(panel.id), kind: kind }); };
  Promise.all([ctx.library(PART), ctx.styles(PART)]).then((both) => { if (!gone) { P = both[0]; draw(); } })
    .catch((e) => ctx.emit('error', { code: 'view.pages', panel: String(panel.id), error: e }));
  return { update(p) { latest = p; if (P) { draw(); } }, dispose() { gone = true; if (drawn) { drawn.dispose(); } } };
} }));
