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
## Lane E1 (drishti-core), for 3.4.0

- **One key registry** (drishti-core): `Keys` / `createKeys(options)`: `register({id, keys, scope, area, group, description, when, run, typing, capture})`
  returns the unregister function; chords ("Mod+K") and sequences ("G P") with a time-out; the most specific active scope wins (dialog, panel,
  screen, global; `enter(scope)` or `data-keys-scope`); an area is `data-keys-area`; a second claim of a chord in one scope and area throws and
  names both ids; keys typed into a text field stay the field's unless `typing`; `list()` feeds a keys sheet and the palette; `install(target)`,
  `dispose()`. The palette skips sequences when it lists keys.
- **ApiClient `errorFrom(body, status)`**: an engine or module that answers errors in its own shape returns `{code, detail, issues?}` (or words);
  null leaves the answer to the two shapes `errorWords` knows. `asOf` may now give an as-of value and `asOfHeaders(value)` names the headers.
- **Command line, application shell and route state**: `CommandLine` (mnemonic registry `{word, arg, title, go}`, host `suggest` and `fallback`,
  history, the GO key, an ARIA combobox), `AppShell` (skip link, bar with brand, command line, as-of slot and an icon row with counts, sub-bar of
  facts and actions, link tabs, footer, notifications; `setBar`, `setCount`, `setSubBar`, `setTabs`, `setFooter`, `notify`, `setState`, typed events
  tab, bar, action, state), `routeState` (`serializeRoute`, `restoreRoute`, `RouteState`: one query parameter, a damaged link restores to null).
  `buttonEl` is core's own plain button. Stylesheet `css/drishti_shell.css`.
- **One as-of value and its control** (ELM-007): the value is `"live"` or `{date?, instant?, position?}` (`normalizeAsOf`, `isHistorical`,
  `asOfEquals`, `asOfLabel`, `asOfHeaders`); `AsOf` / `asOfControl` is the Live toggle, field, slider with markers, step buttons and keys
  (`bindKeys` on the registry), Play; every change is one `asof.changed` bus event `{value, previous, live, historical, actionsDisabled, source}`;
  `mark(root)` sets `data-asof-historical`. Stylesheet `css/drishti_asof.css`.
- **Figure tile**: `figure(doc, {label, value, unit, delta, spark, meter, visual, notices, href})`; a delta is an arrow and words as well as a tone
  (`deltaTone`); a restricted value is the chip. Stylesheet `css/drishti_figure.css`.
- L12: `css/drishti_toast.css` styles the default toast tray and toast (`toast()` gives a toast the class `drishti-toast` when none is named).
  L13: `CommandPalette` option `groupOrder` orders the groups of the empty query.
- Budgets: drishti-core 240,000 bytes. Gallery pages: "Application shell, command line and keys", "As-of control", "Figure tile".
