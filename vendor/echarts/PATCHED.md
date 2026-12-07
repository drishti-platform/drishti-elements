<!--
  Drishti Elements
  Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>. All rights reserved. PROPRIETARY.
  See the LICENSE file in the root of this repository.
-->
# Apache ECharts 6.1.0: one local change

`echarts.min.js` is Apache ECharts 6.1.0 (Apache-2.0, see LICENSE) with its five empty-string `innerHTML=""` assignments and its one `innerHTML=null`
(the canvas painter's constructor, the canvas and SVG painters' `dispose`, the tooltip's clearing of its content, the SVG painter's clear) replaced by
`replaceChildren()`. Assigning even an empty string to `innerHTML` is a Trusted Types sink and is reported as a violation under a
policy that requires them (report-only mode too); `replaceChildren()` empties the node the same way and is not a sink. The one
remaining `innerHTML` assignment, the tooltip's markup for a `formatter` that returns HTML, runs only when a page configures such a
tooltip. The library paints through canvas and SVG otherwise.
