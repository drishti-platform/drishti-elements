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
## When to use

Use it to collect or change a record described by a schema, with validation in words, fields that depend on others, steps and an optional second
person who approves (four eyes). For one or two controls, use the inputs directly.

## Accessibility

Every field has a real label, a problem is tied to its field with `aria-describedby` and `aria-invalid`, and on submit the first problem takes
focus below a summary at the top.
