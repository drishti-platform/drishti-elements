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

One run of an agent, streamed: what it said, which tools it called, and how the state changed. Feed it protocol events through its `reducer`.

## When to use

- Use it beside a chat or a task panel that shows an agent working.
- Text that is still streaming is marked provisional; committed text is what your journal holds.
- It displays events; it does not run the agent.

## Accessibility

- One Tab stop: arrows, Home and End walk the items.
- A streaming word is never put in a live region; the commit of a step, the end of the run and an error are announced.
