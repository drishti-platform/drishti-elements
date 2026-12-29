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
# Framework kits

Every Elements custom element works in any page as it is: an HTML tag with attributes, properties and `drishti:<name>` events
([the web components](WEB_COMPONENTS.md)). The kits of `drishti-kits` make them feel native in a framework: a typed component per
element in **React** and **Vue 3**, an action for **Svelte**, and one binding that an **Angular** directive and a **plain page** call.

- **No framework is shipped or imported.** The application passes its own copy (`reactKit(React)`, `vueKit(Vue)`), so React and Vue are
  peers of the package, never a dependency, and any version the application chose is the one in use (React 18 and later, Vue 3.3 and later).
- **One binding.** Every kit binds an element through `bindElement`, so the rules below hold everywhere.
- **Read from the code.** The list of elements, their attributes, properties and events (`KIT_ELEMENTS`) is generated with
  [WEB_COMPONENTS.md](WEB_COMPONENTS.md) from the code (`python3 tools/elements/custom_elements.py --write`); `--check` fails when either is stale.
- **A page pays for its framework's kit only.** The library's bundle holds the binding, the element table, the Svelte action and the grid-cell
  helpers; the React kit and the Vue kit are parts of it (`Drishti.elements.kits_react`, `kits_vue` in a classic page), loaded only by a page
  that uses them.
- **A kit binds; it does not define.** The custom elements come from their libraries: the packed file (`cli.py pack`), each library's bundle,
  or each library's `install(window)` in an ES module build. A kit component drawn before its element is defined waits for the definition
  before it sets a property.

## The binding rules

A kit component (or `bindElement(el, values)`) takes one flat set of values and sorts them by name:

| A value named | Becomes | When it is written |
|---|---|---|
| `on<Name>` holding a function | a listener of the DOM event `drishti:<kebab-name>` (`onCellClicked`: `drishti:cell-clicked`; the view's `onPainted`: `elements-view:painted`), called with `(detail, event)` | the listener stays; a new function replaces the old one without re-adding the listener |
| a property of the element (`options`, `data`, `rows`, `value`, `disabled` ...) | a property: `el.options = value` | only when it changed by identity: pass the same object and nothing is drawn again; give a new object to draw again |
| an attribute of the element (`layout`, `density`, `mode`, `label`, `asOf` or `as-of` ...) | an attribute; `true` as present, `false`, `null` or `undefined` as absent | when its text changed; an attribute the kit wrote goes when its value goes |
| `className` (Vue: `class`) | its classes added to the element; only those the kit added are taken off again, so the classes an element gives itself stay | when the page runs (not in server markup) |
| `style`, `id`, `data-*`, `aria-*`, `role`, `title`, `hidden`, `tabIndex`, `lang`, `dir`, `slot` | passed to the element as the framework passes them | by the framework |

Attributes are written into the markup when the component draws, so a page drawn on a server has them, and an attribute an element reads only
once (an input's `label`, `calendar`, `as-of`) is there when the element joins the page. Properties and listeners are bound after the first
draw; nothing touches a window before that, so every kit module imports on a server. The ref of a React component, and `element()` of a Vue
component, is the element itself: `ref.current.grid`, `.chart`, `.component` once `onReady` fired.

An `on<Name>` that is not one of the element's own events still listens to `drishti:<kebab-name>`: the grid's cell, selection and pivot
events, which its drawn parts send, are reached this way (`onCellClicked`, `onSelectionChanged`, `onPivotChanged`).

## React

```tsx
import * as React from 'react';
import { reactKit } from '@drishti/elements/kits/react';

const { DrishtiGrid, DrishtiSelect } = reactKit(React);      // once, at module level

export function Desk({ rows }: { rows: object[] }) {
  const [desk, setDesk] = React.useState('Rates');
  const options = React.useMemo(() => ({ columns: [{ field: 'desk', header: 'Desk' }, { field: 'pnl', header: 'P&L', type: 'number' }],
                                         rows: rows.filter((r: any) => r.desk === desk) }), [rows, desk]);
  return (
    <>
      <DrishtiSelect label="Desk" options={{ options: ['Rates', 'Credit'] }} value={desk} onChange={(d: { value: string }) => setDesk(d.value)} />
      <DrishtiGrid layout="panel" density="compact" options={options} onCellClicked={(d: { columnId: string }) => console.log(d.columnId)} />
    </>
  );
}
```

- Each element is a component by its name: the tag in PascalCase (`<drishti-date-range>`: `DrishtiDateRange`, `<elements-view>`:
  `ElementsView`). `kit.component('my-grid', 'drishti-grid')` gives one for a custom element registered under another name with `define({ tag })`.
- Types: `@drishti/elements/kits/react` declares each component's props (`DrishtiGridProps` ...) and its element type
  (`DrishtiGridElement`) with the application's own React types; `HTMLElementTagNameMap` knows every tag, so `querySelector('drishti-grid')`
  is typed. Property values have their library's own types (`options` of `DrishtiGrid` is `GridViewOptions` of
  `@drishti/elements/grid-view`, `value` of `DrishtiSelect` is `SelectOptions['value']`); a few whose library has no typedef are `unknown`
  (the list and the reasons are in `tools/elements/kits.py`, and a test keeps it from growing unseen).
- Keep `options` stable (`useMemo`, state): a new object on every render draws the element again.
- Server rendering: the element and its attributes are in the markup; properties arrive when the page runs.

## Vue 3

```ts
import * as Vue from 'vue';
import { vueKit } from '@drishti/elements/kits/vue';

const kit = vueKit(Vue);
const app = Vue.createApp(App);
app.component('DrishtiGrid', kit.DrishtiGrid);
app.component('DrishtiSelect', kit.DrishtiSelect);
```

```html
<DrishtiSelect label="Desk" :options="{ options: ['Rates', 'Credit'] }" :value="desk" @change="(d) => desk = d.value" />
<DrishtiGrid layout="panel" :options="options" @ready="(d) => grid = d.grid" @cell-clicked="(d) => picked = d.columnId" />
```

Props are the element's attributes (camelCase) and properties. Each event the element sends is emitted under its name without the prefix
(`drishti:change`: `@change`) with its detail; any other `@kebab-name` listens to `drishti:<kebab-name>`. `vueComponent(Vue, tag, { events })`
emits another list. The component exposes `element()`. Because the kit's components draw the tags themselves, no `isCustomElement` setting is
needed; it is needed only where a template writes `<drishti-grid>` directly.

## Grid cells and editors from a component

The grid draws a column's cells with its `cellRenderer` and edits them with a host editor of its `editors` option. The kits make both from a
React or Vue component, so there is no second way into the grid:

```tsx
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { reactCellRenderer, reactCellEditor, type KitCellProps, type KitEditorProps } from '@drishti/elements/kits/react';

const PnlCell = ({ value, text }: KitCellProps) => <span className={Number(value) < 0 ? 'loss' : 'gain'}>{text}</span>;
const BookEditor = ({ value, label, setValue, commit }: KitEditorProps) => (
  <select aria-label={label} defaultValue={String(value)} onChange={(e) => { setValue(e.target.value); commit(); }}>...</select>);

const options = {
  columns: [{ field: 'pnl', type: 'number', cellRenderer: reactCellRenderer(React, { createRoot }, PnlCell) },
            { field: 'book', editable: true, editor: 'book' }],
  editors: { book: reactCellEditor(React, { createRoot, flushSync }, BookEditor) },
};
```

- A cell component gets `{ value, text, row, pinned }`; each cell shown has its own, so keep it small. Its component is taken down once the
  cell has left the page (the grid recycles cells as it scrolls).
- An editor component gets `{ value, row, column, label, initial, commit, cancel, setValue }`: `setValue(v)` gives the value the grid saves,
  `commit()` saves and closes, `cancel()` closes. With `flushSync` the editor is drawn before the grid gives it focus.
- Vue: `vueCellRenderer(Vue, Component, { app })` and `vueCellEditor(Vue, Component, { app })`; with `app` the component shares that
  application's plugins and `provide`.
- A plain page or another framework: `componentCell(mount)` and `componentEditor(mount)` of the entry take any `mount(host, props)` that
  answers the function taking the component down.

## Svelte

Svelte (4 and 5) uses a custom element as it is; the action binds properties and events by the same rules:

```svelte
<script>
  import { elementAction } from '@drishti/elements/kits';
  export let options;
</script>
<drishti-grid layout="panel" use:elementAction={{ options, onCellClicked: (d) => console.log(d.columnId) }}></drishti-grid>
```

## Angular

Angular's decorators cannot be written without Angular, so the kit gives the binding and a directive of about twenty lines that the application
keeps ([drishti-bind.directive.ts](kits/angular/src/drishti-bind.directive.ts)). Add `CUSTOM_ELEMENTS_SCHEMA` to the component that uses it:

```html
<drishti-grid layout="panel" [drishtiBind]="{ options: options, onCellClicked: picked }"></drishti-grid>
```

The directive calls `bindElement(el, values, { run })` with `run` as `NgZone.run`, so a handler's changes are seen by Angular.

## A plain page

```html
<link rel="stylesheet" href="drishti/drishti-elements.css">
<script src="drishti/drishti-elements.js"></script>      <!-- python3 tools/elements/cli.py pack --libs grid-view,kits --out drishti -->
<drishti-grid id="g" layout="panel"></drishti-grid>
<script>
  const b = Drishti.elements.kits.bindElement(document.getElementById('g'), { options: { columns: [], rows: [] }, onReady: (d) => console.log(d) });
  // later: b.set({ ...next values }); at the end: b.release();
</script>
```

## Starter applications

| Folder | What it shows |
|---|---|
| [kits/react](kits/react/README.md) | a desk picker and a grid in React with TypeScript |
| [kits/vue](kits/vue/README.md) | the same page in Vue 3 with TypeScript |
| [kits/angular](kits/angular/README.md) | the directive and a standalone component |
| [kits/svelte](kits/svelte/README.md) | the action in a Svelte component |
| [kits/plain](kits/plain/index.html) | the binding in a page with no framework and no build |

Each starter loads the elements from the packed file (`cli.py pack`) and imports only the kit, so the page pays for exactly the libraries it
names. The release zip carries the package (`npm install ./drishti-elements-<version>.tgz`); the framework comes from the application's own
dependencies.

## The grid's first bindings

`reactGrid`, `vueGrid`, `angularGrid` and `bindGrid` of `drishti-grid-tools` are earlier spellings of the kits: they bind the grid through
`bindElement`, keep their own state shape (`{ options, layout, density, on: { cellClicked } }`), warn once each through the kernel's channel and
work until the next major release. Write `reactKit(React).DrishtiGrid`, `vueComponent(Vue, 'drishti-grid', { events })` (the custom element's tag) and `bindElement` instead.

## Planned

- Typed components per element for Angular and Svelte (today: the directive with `CUSTOM_ELEMENTS_SCHEMA`, and the action).
- A grid header drawn by a framework component, and the host's own menu items through the kits.

## Forms

The value inputs of drishti-inputs-core are form-associated ([WEB_COMPONENTS.md](WEB_COMPONENTS.md) lists them): with a `name`, a kit input
inside a `<form>` is submitted, reset and turned off with it. A kit reads the value in `onChange` either way.
