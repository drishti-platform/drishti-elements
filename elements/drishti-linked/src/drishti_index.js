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
/* drishti-linked: linked and live, the headless part. One PageFrame per page (the columns every panel of the page shows, as views), typed selection
   contexts, the one coordinator that applies the other panels' brushes and asks the server for every figure again, the page clock (as-of follow,
   fixed or a date), the partial, thinned and stale marks, and (S1) the marks drawn as pills with popovers and the linked painter a view takes as options.linked.
   The core never imports this library. */
export { NAMES, readInteract, fieldLabel } from './drishti_interact.js';
export { filterContext, rangeContext, pickContext, isContext, treeOf, treeKey, fieldsOf, FilterRefused } from './drishti_contexts.js';
export { MARK_NAMES, marksOf } from './drishti_marks.js';
export { PageClock } from './drishti_clock.js';
export { PageFrame, FrameView, LIMITS } from './drishti_page-frame.js';
export { LinkCoordinator } from './drishti_coordinator.js';
export { MarkPills } from './drishti_mark-pills.js';
export { linkedPainter } from './drishti_painter.js';
