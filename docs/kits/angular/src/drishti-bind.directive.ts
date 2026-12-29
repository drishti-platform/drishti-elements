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
/* The directive an Angular application keeps for Elements: [drishtiBind]="{ options, layout: 'panel', onCellClicked: picked }" on any Elements tag.
   It binds through the kit's bindElement (the same rules as the React and Vue kits) and runs each handler in Angular's zone. */
import { Directive, ElementRef, Input, NgZone, OnChanges, OnDestroy } from '@angular/core';
import { bindElement } from '@drishti/elements/kits';

@Directive({ selector: '[drishtiBind]', standalone: true })
export class DrishtiBindDirective implements OnChanges, OnDestroy {
  @Input() drishtiBind: { [name: string]: unknown } = {};
  private binding: { set(values: object): void; release(): void } | null = null;

  constructor(private readonly host: ElementRef<HTMLElement>, private readonly zone: NgZone) {}

  ngOnChanges(): void {
    if (!this.binding) {
      this.binding = bindElement(this.host.nativeElement, this.drishtiBind, { run: (f: () => unknown) => this.zone.run(f) });
    } else {
      this.binding.set(this.drishtiBind);
    }
  }

  ngOnDestroy(): void {
    if (this.binding) { this.binding.release(); this.binding = null; }
  }
}
