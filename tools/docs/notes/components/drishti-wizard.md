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

Use it for a task with a real order, where one step must be right before the next: raising a new limit, booking a new trade. A step's `check` may answer later, after
asking a server. For a few fields with no order, use a form.

## Accessibility

The steps are an ordered list; the current one has `aria-current="step"` and each states in words whether it is done, current, not yet open or optional. Moving to a step puts
the focus on its heading and announces the step number. A refusal is raised as an alert under the step, and the reader stays where they are.
