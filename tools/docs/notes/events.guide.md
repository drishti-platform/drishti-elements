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

## AG-UI: an agent turn

[`drishti-events-agui`](../api/drishti-events-agui.md) (a lazy part of the events family, since 4.0.0) reads the AG-UI protocol an agent speaks and shows one turn, token by token.

- **The codec.** `decodeEvent`, `encodeEvent` and `AguiDecoder` read and write AG-UI's events (run, step, text message, tool call, state snapshot and delta, messages snapshot, custom, raw) as JSON or as a server-sent-events stream cut anywhere; any other type is kept as `unknown` and counted, not an error. `toMessage` and `fromMessage` put an event on the topic `agui.<thread>` with no sequence and no stream, so nothing is replayed.
- **The turn.** `TurnReducer` keeps one turn: text per message, tool calls (arguments as they stream, then the result), steps, the run's status and one state object that a state snapshot replaces and a state delta patches with JSON Patch. A patch through `__proto__`, `constructor` or `prototype` is refused, and a failed patch changes nothing.
- **Provisional until committed.** What the stream says is a draft until the host calls `commit(stepRef)` when the journal step lands. After a reconnect, `resume(committed)` shows the last committed step first, drops the drafts and ignores events for what is committed.
- **`<drishti-turn>`** draws the turn as text only: *Draft* until committed, a draft never in a live region, an error as an alert, one Tab stop with the arrows. `bindThreads` feeds it from the threads component and `feedReducer` from drishti-events.

Recorded frames replay to identical turns whatever the transport's chunking; the gallery's *AG-UI: an agent turn* runs one.
