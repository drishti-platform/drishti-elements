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
/* The React starter's page: a desk picker and a grid of trades, its P&L cells drawn by a React component and its book edited by one. Options are
   kept stable with useMemo, so the grid draws again only when the desk changes; the ref is the <drishti-grid> element (its .grid once onReady fired). */
import * as React from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { reactKit, reactCellRenderer, reactCellEditor, type KitCellProps, type KitEditorProps } from '@drishti/elements/kits/react';
import type { GridViewOptions } from '@drishti/elements/grid-view';

const { DrishtiGrid, DrishtiSelect } = reactKit(React);

/* A cell drawn by a React component (the column's cellRenderer) and a cell edited by one (the grid's editors option, named by the column). */
function PnlCell({ value, text }: KitCellProps): React.ReactElement {
  return <span className={Number(value) < 0 ? 'loss' : 'gain'}>{text}</span>;
}

function BookEditor({ value, label, setValue, commit }: KitEditorProps): React.ReactElement {
  return (
    <select aria-label={label} defaultValue={String(value)} onChange={(e) => { setValue(e.target.value); commit(); }}>
      {['Swaps', 'Bonds', 'Indices'].map((b) => <option key={b}>{b}</option>)}
    </select>
  );
}

interface Trade { desk: string; book: string; pnl: number }

const TRADES: Trade[] = [
  { desk: 'Rates', book: 'Swaps', pnl: 1250000 },
  { desk: 'Rates', book: 'Bonds', pnl: -310000 },
  { desk: 'Credit', book: 'Indices', pnl: 420000 },
];

const COLUMNS: GridViewOptions['columns'] = [
  { field: 'desk', header: 'Desk' },
  { field: 'book', header: 'Book', editable: true, editor: 'book' },
  { field: 'pnl', header: 'P&L', type: 'number', format: 'amount0', cellRenderer: reactCellRenderer(React, { createRoot }, PnlCell) },
];
const EDITORS = { book: reactCellEditor(React, { createRoot, flushSync }, BookEditor) };

export function App(): React.ReactElement {
  const [desk, setDesk] = React.useState('Rates');
  const [picked, setPicked] = React.useState('');
  const grid = React.useRef<HTMLElementTagNameMap['drishti-grid']>(null);
  const options = React.useMemo((): GridViewOptions => ({ columns: COLUMNS, editors: EDITORS, rows: TRADES.filter((t) => t.desk === desk),
                                                          getRowId: (r) => String(r.desk) + '/' + String(r.book) }), [desk]);
  return (
    <main className="desk">
      <DrishtiSelect label="Desk" options={{ options: ['Rates', 'Credit'] }} value={desk} onChange={(d: { value: string }) => setDesk(d.value)} />
      <DrishtiGrid ref={grid} layout="panel" density="compact" options={options} style={{ height: 320 }}
                   onReady={() => setPicked('')} onCellClicked={(d: { columnId: string }) => setPicked(d.columnId)} />
      <p aria-live="polite">{picked ? 'Picked ' + picked : 'Pick a cell'}</p>
    </main>
  );
}
