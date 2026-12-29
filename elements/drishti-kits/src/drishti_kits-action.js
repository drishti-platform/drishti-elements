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
/* drishti-kits, Svelte and the rest: Svelte (4 and 5) uses an Elements custom element as it is, and binds properties and events through an action
   (use:elementAction={values}); Angular's directive (docs/KITS.md) and a plain page call bindElement themselves. Each is the one binding. */
import { bindElement } from './drishti_kits-bind.js';

/**
 * A Svelte action: &lt;drishti-grid use:elementAction={{ options, layout: 'terminal', onCellClicked }} /&gt;. The values are those of bindElement.
 * @param {Element} node
 * @param {Object} [values]
 * @returns {{update: function(Object): void, destroy: function(): void}}
 */
export function elementAction(node, values) {
  const b = bindElement(node, values || {});
  return { update: (next) => b.set(next || {}), destroy: () => b.release() };
}
