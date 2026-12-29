<!--
  Drishti Elements

  Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>.
  All rights reserved.

  PROPRIETARY.

  This file is the proprietary property of Ashutosh Sinha.
  Copying, use, modification or distribution of this file, via any medium,
  is not permitted except with the express prior written permission of the
  copyright holder.

  See the LICENSE file in the root of this repository.
-->
<script>
  import { elementAction } from '@drishti/elements/kits';

  const trades = [
    { desk: 'Rates', book: 'Swaps', pnl: 1250000 },
    { desk: 'Rates', book: 'Bonds', pnl: -310000 },
    { desk: 'Credit', book: 'Indices', pnl: 420000 },
  ];
  const columns = [{ field: 'desk', header: 'Desk' }, { field: 'book', header: 'Book' }, { field: 'pnl', header: 'P&L', type: 'number', format: 'amount0' }];
  let desk = 'Rates';
  let picked = '';
  $: options = { columns, rows: trades.filter((t) => t.desk === desk) };
</script>

<drishti-select label="Desk" use:elementAction={{ options: { options: ['Rates', 'Credit'] }, value: desk, onChange: (d) => (desk = d.value) }}></drishti-select>
<drishti-grid layout="panel" density="compact" style="display: block; height: 320px"
              use:elementAction={{ options, onCellClicked: (d) => (picked = d.columnId) }}></drishti-grid>
<p aria-live="polite">{picked ? 'Picked ' + picked : 'Pick a cell'}</p>
