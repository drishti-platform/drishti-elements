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

The frame of an application: top bar, rail, command line, as-of date, notices and the main region.

## When to use

- Use it for a full page. One shell per page.
- Each action raises a `drishti:shell-<name>` event that you can cancel; the application decides where to go and what to load.
- To embed a single view in a page you already have, use `elements-view`.

## Accessibility

- The bar, the main region and the footer are landmarks (banner and contentinfo); the command line is a combobox.
- Offer the keyboard help button (`drishti:shell-keys`).
