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

A sequence diagram from data: participants as lifelines and events as arrows between them.

## When to use

- Use it to show who called whom and in what order: a message flow, a settlement chain, an approval round.
- `axis: 'time'` keeps real gaps; `'ordinal'` spaces arrows equally, which reads better when times bunch.
- For durations rather than messages, use `drishti-spans`.

## Accessibility

- One Tab stop on the events. Up and Down, Home and End move; Left and Right go to the lifeline at that end of the arrow; Enter or space selects; C jumps to the next critical event; + and - zoom; T shows the same events as a table.

## Events from inside the diagram

`drishti:sequence-select`, `drishti:sequence-axis-changed`, `drishti:sequence-group-changed` and `drishti:sequence-window-changed`.
