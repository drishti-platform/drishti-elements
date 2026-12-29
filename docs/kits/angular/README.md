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
# Angular starter

Angular uses an Elements custom element with `CUSTOM_ELEMENTS_SCHEMA`; the directive [drishti-bind.directive.ts](src/drishti-bind.directive.ts)
binds its properties and events through the kit's `bindElement`, running each handler in Angular's zone. Copy the directive into the
application; [app.component.ts](src/app.component.ts) is a standalone component that uses it.

1. `python3 tools/elements/cli.py pack --libs grid-view,inputs-core --out src/assets/drishti`, and load the two files in `index.html`
   (`<link rel="stylesheet" href="assets/drishti/drishti-elements.css">`, `<script src="assets/drishti/drishti-elements.js"></script>`).
2. `npm install ./drishti-elements-<version>.tgz`
3. Use `[drishtiBind]` on any Elements tag with the values of the binding rules ([KITS.md](../../KITS.md#the-binding-rules)).
