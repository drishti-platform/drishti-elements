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
/* drishti-views's threads part (threaded discussion over a dataset (lane V)); loaded beside the bundle by loadPart('drishti-views', 'threads') only when a page draws it. S0 stub: its lane fills it. */

/** The part's name. */
export const THREADS_PART = 'threads';

/**
 * The `panel.data` of a `thread` panel, a dataset kind like `grid` (ViewModel contract 1.4); every value except `markup` and `states` is
 * a field name of the dataset. A row click fires the panel's row event exactly as `grid` does. Bodies are drawn by `inertContent` (no
 * second Markdown code).
 * @typedef {Object} ThreadData
 * @property {string} dataset
 * @property {string} id
 * @property {string} author
 * @property {string} at
 * @property {string} body
 * @property {string} [thread] the field messages group by
 * @property {string} [role]
 * @property {string} [state]
 * @property {string} [labels] a list field
 * @property {'plain'|'basic'} [markup]
 * @property {Object<string, {label: string, tone?: string}>} [states]
 */
