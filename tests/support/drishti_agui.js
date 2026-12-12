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
/* The AG-UI turn harness: window.__harness = {ready, reducer, view, step(n), sse}. The recorded frames are applied n at a time; the view is flushed after each call. ?theme=. */
(function () {
  'use strict';
  var q = new URLSearchParams(location.search), h = window.__harness = { ready: false };
  var theme = q.get('theme'); if (theme) { document.documentElement.setAttribute('data-theme', theme); }
  var A = window.Drishti.elements.libs['drishti-events-agui'];
  var frames = [{ type: 'RUN_STARTED', threadId: 't1', runId: 'r1' }, { type: 'STEP_STARTED', stepName: 'plan' }, { type: 'TEXT_MESSAGE_START', messageId: 'm1', role: 'assistant' },
    { type: 'TEXT_MESSAGE_CONTENT', messageId: 'm1', delta: 'Let me ' }, { type: 'TEXT_MESSAGE_CONTENT', messageId: 'm1', delta: '<b onclick=alert(1)>check</b> the desk.' }, { type: 'TEXT_MESSAGE_END', messageId: 'm1' },
    { type: 'TOOL_CALL_START', toolCallId: 'c1', toolCallName: 'get_pnl', parentMessageId: 'm1' }, { type: 'TOOL_CALL_ARGS', toolCallId: 'c1', delta: '{"desk":"FX"}' }, { type: 'TOOL_CALL_END', toolCallId: 'c1' },
    { type: 'TOOL_CALL_RESULT', toolCallId: 'c1', content: '42' }, { type: 'STATE_SNAPSHOT', snapshot: { pnl: 42, checked: ['limits'] } }, { type: 'TEXT_MESSAGE_START', messageId: 'm2', role: 'assistant' },
    { type: 'TEXT_MESSAGE_CONTENT', messageId: 'm2', delta: 'FX is at 42.' }, { type: 'TEXT_MESSAGE_END', messageId: 'm2' }, { type: 'STEP_FINISHED', stepName: 'plan' }, { type: 'RUN_FINISHED', threadId: 't1', runId: 'r1' }];
  h.frames = frames; h.at = 0;
  h.reducer = new A.TurnReducer();
  var host = document.getElementById('stage');
  h.view = new A.TurnView(host, { reducer: h.reducer, label: 'Agent turn' });
  h.step = function (n) { for (var i = 0; i < n && h.at < frames.length; i++) { h.reducer.apply(frames[h.at++]); } h.view.flush(); return h.at; };
  h.ready = true;
})();
