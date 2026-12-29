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
/* The Vue starter's page: a desk picker and a grid of trades. The options are computed, so the grid draws again only when the desk changes. */
import * as Vue from 'vue';
import { vueKit } from '@drishti/elements/kits/vue';

const { DrishtiGrid, DrishtiSelect } = vueKit(Vue);

interface Trade { desk: string; book: string; pnl: number }

const TRADES: Trade[] = [
  { desk: 'Rates', book: 'Swaps', pnl: 1250000 },
  { desk: 'Rates', book: 'Bonds', pnl: -310000 },
  { desk: 'Credit', book: 'Indices', pnl: 420000 },
];

const COLUMNS = [
  { field: 'desk', header: 'Desk' },
  { field: 'book', header: 'Book' },
  { field: 'pnl', header: 'P&L', type: 'number', format: 'amount0' },
];

export const App = Vue.defineComponent({
  name: 'DeskPage',
  setup() {
    const desk = Vue.ref('Rates'), picked = Vue.ref('');
    const options = Vue.computed(() => ({ columns: COLUMNS, rows: TRADES.filter((t) => t.desk === desk.value), getRowId: (r: Trade) => r.desk + '/' + r.book }));
    return () => Vue.h('main', { class: 'desk' }, [
      Vue.h(DrishtiSelect, { label: 'Desk', options: { options: ['Rates', 'Credit'] }, value: desk.value, onChange: (d: { value: string }) => { desk.value = d.value; } }),
      Vue.h(DrishtiGrid, { layout: 'panel', density: 'compact', options: options.value, style: { height: '320px' },
                           onCellClicked: (d: { columnId: string }) => { picked.value = d.columnId; } }),
      Vue.h('p', { 'aria-live': 'polite' }, picked.value ? 'Picked ' + picked.value : 'Pick a cell'),
    ]);
  },
});
