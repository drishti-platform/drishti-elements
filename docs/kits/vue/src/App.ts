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
/* The Vue starter's page: a desk picker and a grid of trades, its P&L cells drawn by a Vue component. The options are computed, so the grid draws again only when the desk changes. */
import * as Vue from 'vue';
import { vueKit, vueCellRenderer } from '@drishti/elements/kits/vue';
import type { GridViewOptions } from '@drishti/elements/grid-view';

const { DrishtiGrid, DrishtiSelect } = vueKit(Vue);

interface Trade { desk: string; book: string; pnl: number }

const TRADES: Trade[] = [
  { desk: 'Rates', book: 'Swaps', pnl: 1250000 },
  { desk: 'Rates', book: 'Bonds', pnl: -310000 },
  { desk: 'Credit', book: 'Indices', pnl: 420000 },
];

/* A cell drawn by a Vue component: the column's cellRenderer. */
const PnlCell = Vue.defineComponent({
  props: { value: { type: null }, text: { type: String, required: true } },
  setup: (p) => () => Vue.h('span', { class: Number(p.value) < 0 ? 'loss' : 'gain' }, p.text),
});

const COLUMNS: GridViewOptions['columns'] = [
  { field: 'desk', header: 'Desk' },
  { field: 'book', header: 'Book' },
  { field: 'pnl', header: 'P&L', type: 'number', format: 'amount0', cellRenderer: vueCellRenderer(Vue, PnlCell) },
];

export const App = Vue.defineComponent({
  name: 'DeskPage',
  setup() {
    const desk = Vue.ref('Rates'), picked = Vue.ref('');
    const options = Vue.computed((): GridViewOptions => ({ columns: COLUMNS, rows: TRADES.filter((t) => t.desk === desk.value), getRowId: (r) => String(r.desk) + '/' + String(r.book) }));
    return () => Vue.h('main', { class: 'desk' }, [
      Vue.h(DrishtiSelect, { label: 'Desk', options: { options: ['Rates', 'Credit'] }, value: desk.value, onChange: (d: { value: string }) => { desk.value = d.value; } }),
      Vue.h(DrishtiGrid, { layout: 'panel', density: 'compact', options: options.value, style: { height: '320px' },
                           onCellClicked: (d: { columnId: string }) => { picked.value = d.columnId; } }),
      Vue.h('p', { 'aria-live': 'polite' }, picked.value ? 'Picked ' + picked.value : 'Pick a cell'),
    ]);
  },
});
