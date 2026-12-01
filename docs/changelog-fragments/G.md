### drishti-graph, drishti-chart, drishti-data (lane G)

- graph: edge types and status words (`edgeTypes`: label, tone, line, end, flow) drawn with dash and end glyph, listed in the legend with counts, in the tables, the CSV and the SVG; a flowing dash only while the view animates and fewer than 500 such edges are drawn.
- graph: a caption under the canvas with the host's count of edges it did not send (`caption`, `setCaption`), `expandAround` (button, Shift+E, the terminal's `expand`) that applies the host's answer and carries its `hidden`.
- graph: `diff` / `clearDiff` / `diffNow` / `setChangesOnly`: added, removed (ghosted) and changed marks with a glyph and a tone, a Changes legend block and table; `clearDiff` restores the data exactly.
- graph: layout in a module worker from 3,000 nodes plus edges (`layoutWorker`, needs `worker-src 'self'`); the same functions, the same picture; a failing worker falls back to the page once.
- chart: interval marks (`series[].interval {low, high, label}`): a stem and a cap at the bounds the row gives, one-sided without a guess, never summed, worded in the tooltip, the labels and the data table; `notes` on a built chart; `notices` and `setNotices` on the card.
- data: `rdpSource.sample`, `.distinct` and `rdpGraph` (a graph over the Data Protocol: the heaviest edges, their nodes, expand around a node), `hidden` and `more` read from JSON and Arrow pages; the plain read is `GET rows`; `rdpSource({events})` follows a table on a drishti-events hub (duck-typed), a reduced fidelity as a notice.
- grid: `notices` and `grid.setNotices` on the card chrome.
