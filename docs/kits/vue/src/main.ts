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
/* The Vue starter: the kit's components registered by name; the elements are already defined by the packed file the page loaded. */
import * as Vue from 'vue';
import { vueKit } from '@drishti/elements/kits/vue';
import { App } from './App';

const kit = vueKit(Vue);
const app = Vue.createApp(App);
app.component('DrishtiGrid', kit.DrishtiGrid);
app.component('DrishtiSelect', kit.DrishtiSelect);
app.mount('#app');
