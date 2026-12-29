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
/* drishti-kits: the framework kits of Elements. One binding (bindElement) and the contract of every custom element (KIT_ELEMENTS, generated from the
   code with docs/WEB_COMPONENTS.md), wrapped for React (reactKit), Vue 3 (vueKit) and Svelte (elementAction); Angular's directive and a plain page
   call bindElement. No framework is imported or shipped: the application passes its own. The custom elements themselves come from their libraries
   (each library's install, or the packed file); a kit only binds them. Typed entries for React and Vue: @drishti/elements/kits/react and /kits/vue. */
export { KIT_ELEMENTS } from './drishti_kits-table.js';
export { KIT_RESERVED, kitElement, camelName, kebabName, handlerName, handlerEvent, sortValues, attributeText, markupAttributes, bindElement } from './drishti_kits-bind.js';
export { reactMarkup, reactComponent, reactKit } from './drishti_kits-react.js';
export { vueEventName, vueComponent, vueKit } from './drishti_kits-vue.js';
export { elementAction } from './drishti_kits-action.js';
