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
/* The one statement of how axe-core (vendored under vendor/axe-core, tests only; never shipped) is run over an element or a page: the rules
   tagged WCAG 2.0, 2.1 and 2.2, levels A and AA, and the parts left out, each with its reason. A browser test imports this module in the page
   after axe.min.js; what axe cannot decide (its "incomplete") is not covered (docs/ACCESSIBILITY.md). */

/** The rule tags axe runs. */
export const AXE_TAGS = Object.freeze(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']);

/** Selectors not reported: the code editor's own scroll box (keyboard users scroll it with the cursor in its text area). */
export const AXE_EXCLUDE = Object.freeze(['.CodeMirror-scroll']);

/**
 * One line of words per violation: the rule, its impact and up to two places.
 * @param {Array<object>} violations axe's `violations`
 * @returns {string[]}
 */
export function formatViolations(violations) {
  return (violations || []).map((v) => v.id + ' (' + v.impact + '): ' + v.nodes.slice(0, 2).map((n) =>
    n.target.join(' ') + ' ' + n.html.slice(0, 110) + ' :: ' + (((n.any || [])[0] || (n.all || [])[0] || (n.none || [])[0] || {}).message || '')).join(' | '));
}

/**
 * Runs axe over a part of the page.
 * @param {{run: function}} axe the global the vendored script sets
 * @param {(Element|Document)} context what is checked
 * @param {{exclude?: string[]}} [options] `exclude` adds selectors to {@link AXE_EXCLUDE}
 * @returns {Promise<string[]>} the violations in words; empty when there are none
 */
export async function runAxe(axe, context, options) {
  if (!axe || typeof axe.run !== 'function') { throw new Error('axe is not loaded: add vendor/axe-core/axe.min.js first'); }
  const exclude = AXE_EXCLUDE.concat((options && options.exclude) || []).map((s) => [s]);
  const result = await axe.run({ include: context, exclude: exclude }, { runOnly: { type: 'tag', values: AXE_TAGS.slice() } });
  return formatViolations(result.violations);
}
