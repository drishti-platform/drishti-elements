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
/* The Angular starter's page: a desk picker and a grid of trades, each an Elements tag with the Angular kit's typed directive. */
import { Component } from '@angular/core';
import { DrishtiGrid, DrishtiSelect } from '@drishti/elements/kits/angular';
import type { GridViewOptions } from '@drishti/elements/grid-view';

interface Trade { desk: string; book: string; pnl: number }

const TRADES: Trade[] = [
  { desk: 'Rates', book: 'Swaps', pnl: 1250000 },
  { desk: 'Rates', book: 'Bonds', pnl: -310000 },
  { desk: 'Credit', book: 'Indices', pnl: 420000 },
];

@Component({
  selector: 'app-desk',
  standalone: true,
  imports: [DrishtiGrid, DrishtiSelect],
  template: `
    <drishti-select label="Desk" [options]="deskChoices" [value]="desk" (drishtiChange)="pickDesk($event)"></drishti-select>
    <drishti-grid layout="panel" density="compact" style="display: block; height: 320px"
                  [options]="options" [handlers]="{ onCellClicked: pickCell }"></drishti-grid>
    <p aria-live="polite">{{ picked ? 'Picked ' + picked : 'Pick a cell' }}</p>`,
})
export class AppComponent {
  desk = 'Rates';
  picked = '';
  readonly deskChoices = { options: ['Rates', 'Credit'] };
  options = this.optionsFor(this.desk);

  readonly pickDesk = (d: unknown): void => { this.desk = String((d as { value: string }).value); this.options = this.optionsFor(this.desk); };
  readonly pickCell = (d: unknown): void => { this.picked = String((d as { columnId: string }).columnId); };

  private optionsFor(desk: string): GridViewOptions {
    return {
      columns: [{ field: 'desk', header: 'Desk' }, { field: 'book', header: 'Book' }, { field: 'pnl', header: 'P&L', type: 'number', format: 'amount0' }],
      rows: TRADES.filter((t) => t.desk === desk),
    };
  }
}
