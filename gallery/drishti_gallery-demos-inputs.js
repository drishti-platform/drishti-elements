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
/* The gallery's demos of drishti-inputs (every input: the date and range pickers, the tree picker, the multi-select, the combobox, the
   form from a schema with four eyes, the filter bar with a grid following it, the code editor and the diff) and of drishti-data (a
   memory source paged into a grid, a JSON frame as grid columns). The gallery
   shows a demo only when its library is in the manifest, so these appear with the libraries (drishti-inputs and drishti-data). */
(function (root) {
  'use strict';
  const NS = (root.Drishti = root.Drishti || {});
  const GAL = (NS.gallery = NS.gallery || {});
  const demos = (GAL.demos = GAL.demos || []);
  const dataset = (name, spec) => GAL.dataset && GAL.dataset(name, spec);
  const INPUT_EVENTS = ['change', 'open', 'close', 'search', 'invalid', 'proposed', 'submitted', 'lint', 'loadFailed', 'reset', 'completed'];
  const later = (v, ms) => new Promise((resolve) => setTimeout(() => resolve(v), ms === undefined ? 30 : ms));

  function typed(values, names) {
    const o = {};
    names.forEach((n) => { if (values[n] !== undefined && values[n] !== '') { o[n] = values[n]; } });
    return o;
  }

  /** An input element mounted: its options set as a page sets them, its value and events. */
  function mountInput(host, b) {
    const el = host.ownerDocument.createElement(b.tag);
    host.appendChild(el);
    el.options = b.options;
    const c = el.component;
    return { target: el, element: el, component: c, ready: c && c.ready ? Promise.resolve(c.ready).catch(() => {}) /* silent: a demo whose component failed still gets its frame; the component shows its own error */ : Promise.resolve(), destroy: () => { if (el.component && el.component.destroy) { el.component.destroy(); } el.remove(); } };
  }

  const DESKS = { Rates: ['Govt Bonds', 'Swaps', 'Inflation'], Credit: ['IG Corp', 'HY Corp'], FX: ['G10 Spot', 'EM Forwards'], Equities: ['Cash EQ', 'Index Options'] };
  const TRADERS = ['A. Rao', 'M. Chen', 'J. Smith', 'L. Duval'];
  const CCYS = ['USD', 'EUR', 'GBP', 'JPY', 'CHF', 'CAD', 'AUD', 'NZD', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'HUF', 'TRY', 'ZAR', 'MXN', 'BRL', 'CNY', 'HKD', 'SGD', 'KRW', 'INR', 'IDR'];
  const CPTYS = [];
  ['Acme', 'Borealis', 'Cobalt', 'Delta', 'Everest', 'Fjord', 'Granite', 'Harbor'].forEach((n) => ['Bank', 'Capital', 'Partners', 'Holdings'].forEach((k) => CPTYS.push({ value: 'C' + (CPTYS.length + 1), label: n + ' ' + k, detail: ['US', 'UK', 'DE', 'JP'][CPTYS.length % 4] })));

  function inputDemo(spec) {
    return Object.assign({
      library: 'drishti-inputs-core', kind: 'element', keys: [], domEvents: INPUT_EVENTS, sutra: () => null,
      mount: function (host, values, ctx) { return mountInput(host, this.build(values, ctx)); }
    }, spec);
  }
  /* the library that holds each class (the code, dates, forms and filters libraries beside the core of the inputs) */
  const HOME = { DatePicker: 'dates', DateRangePicker: 'dates', CodeEditor: 'code', CodeDiff: 'code', Form: 'forms', ColumnMap: 'forms', FilterBar: 'filters' };
  function build(tag, ctor, options, names) {
    return { tag: tag, ctor: ctor, library: 'drishti-inputs-' + (HOME[ctor] || 'core'), attrs: {}, options: options, names: names || new Map(), given: Array.from((names || new Map()).values()) };
  }

  demos.push({
    id: 'date-picker',
    library: 'drishti-inputs-core',
    title: 'Date picker',
    summary: 'A business date by a holiday calendar (US, UK, TARGET, CA, combined): T, T-1 and the previous month-end as shortcuts, typed dates read, weekends and holidays refused.',
    about: 'drishti_date-picker.js',
    keys: ['drishti_date-picker.js'],
    types: ['DatePickerOptions'],
    domEvents: ['change', 'open', 'close', 'search', 'invalid', 'proposed', 'submitted', 'lint', 'loadFailed', 'reset', 'completed'],
    examples: [
      {
        id: 'date-picker',
        title: 'US calendar',
        words: 'A business date by a holiday calendar (US, UK, TARGET, CA, combined): T, T-1 and the previous month-end as shortcuts, typed dates read, weekends and holidays refused.',
        element: {
          tag: 'drishti-date',
          props: { options: { value: '2026-11-05', calendar: 'US', asOf: '2026-11-06', label: 'Business date' } }
        }
      },
      {
        id: 'date-picker-target-any-day',
        title: 'TARGET, any day',
        words: '',
        element: {
          tag: 'drishti-date',
          props: {
            options: {
              value: '2026-11-05',
              calendar: 'TARGET',
              asOf: '2026-11-06',
              businessOnly: false,
              label: 'Business date'
            }
          }
        }
      }
    ]
  });

  demos.push({
    id: 'date-range',
    library: 'drishti-inputs-core',
    title: 'Date range',
    summary: 'A range with presets (month to date, last quarter, year to date …) counted from the business date, ends on business days when asked, a longest range.',
    about: 'drishti_date-range.js',
    keys: [],
    types: ['DateRangeOptions'],
    domEvents: ['change', 'open', 'close', 'search', 'invalid', 'proposed', 'submitted', 'lint', 'loadFailed', 'reset', 'completed'],
    examples: [
      {
        id: 'date-range',
        title: 'Month to date',
        words: 'A range with presets (month to date, last quarter, year to date …) counted from the business date, ends on business days when asked, a longest range.',
        element: {
          tag: 'drishti-date-range',
          props: { options: { value: { preset: 'mtd' }, calendar: 'US', asOf: '2026-11-06', label: 'Period' } }
        }
      }
    ]
  });

  GAL.dataset('tree-picker-nodes', { as: 'nodes', words: 'the example data, nodes, synthetic (your own)', make: (G) => ([
      {
        id: 'Rates',
        label: 'Rates',
        children: [
          { id: 'Rates/Govt Bonds', label: 'Govt Bonds', hasChildren: true },
          { id: 'Rates/Swaps', label: 'Swaps', hasChildren: true },
          { id: 'Rates/Inflation', label: 'Inflation', hasChildren: true }
        ]
      },
      {
        id: 'Credit',
        label: 'Credit',
        children: [
          { id: 'Credit/IG Corp', label: 'IG Corp', hasChildren: true },
          { id: 'Credit/HY Corp', label: 'HY Corp', hasChildren: true }
        ]
      },
      {
        id: 'FX',
        label: 'FX',
        children: [
          { id: 'FX/G10 Spot', label: 'G10 Spot', hasChildren: true },
          { id: 'FX/EM Forwards', label: 'EM Forwards', hasChildren: true }
        ]
      },
      {
        id: 'Equities',
        label: 'Equities',
        children: [
          { id: 'Equities/Cash EQ', label: 'Cash EQ', hasChildren: true },
          { id: 'Equities/Index Options', label: 'Index Options', hasChildren: true }
        ]
      }
    ]) });
  GAL.dataset('tree-picker-load-children', { as: 'loadChildren', words: 'a stand-in for your own loadChildren', make: (G) => (n) => later(TRADERS.map((t) => ({ id: n.id + '/' + t, label: t })), 120) });
  demos.push({
    id: 'tree-picker',
    library: 'drishti-inputs-core',
    title: 'Tree picker',
    summary: 'A hierarchy (desks, books, traders): search, partial selection, a node standing for everything under it, children asked of a server the first time a node opens.',
    about: 'drishti_tree-picker.js',
    keys: [],
    types: ['TreePickerOptions'],
    domEvents: ['change', 'open', 'close', 'search', 'invalid', 'proposed', 'submitted', 'lint', 'loadFailed', 'reset', 'completed'],
    examples: [
      {
        id: 'tree-picker',
        title: 'Desks, books and traders (traders from a stand-in server)',
        words: 'A hierarchy (desks, books, traders): search, partial selection, a node standing for everything under it, children asked of a server the first time a node opens.',
        element: {
          tag: 'drishti-tree-picker',
          props: {
            options: {
              nodes: { $data: 'tree-picker-nodes' },
              loadChildren: { $data: 'tree-picker-load-children' },
              inline: true,
              label: 'Books'
            }
          }
        }
      }
    ]
  });

  GAL.dataset('multiselect-options', { as: 'options', words: 'the example data, options, synthetic (your own)', make: (G) => ([
      { value: 'USD', label: 'USD', group: 'G10' },
      { value: 'EUR', label: 'EUR', group: 'G10' },
      { value: 'GBP', label: 'GBP', group: 'G10' },
      { value: 'JPY', label: 'JPY', group: 'G10' },
      { value: 'CHF', label: 'CHF', group: 'G10' },
      { value: 'CAD', label: 'CAD', group: 'G10' },
      { value: 'AUD', label: 'AUD', group: 'G10' },
      { value: 'NZD', label: 'NZD', group: 'G10' },
      { value: 'SEK', label: 'SEK', group: 'G10' },
      { value: 'NOK', label: 'NOK', group: 'Emerging' },
      { value: 'DKK', label: 'DKK', group: 'Emerging' },
      { value: 'PLN', label: 'PLN', group: 'Emerging' },
      { value: 'CZK', label: 'CZK', group: 'Emerging' },
      { value: 'HUF', label: 'HUF', group: 'Emerging' },
      { value: 'TRY', label: 'TRY', group: 'Emerging' },
      { value: 'ZAR', label: 'ZAR', group: 'Emerging' },
      { value: 'MXN', label: 'MXN', group: 'Emerging' },
      { value: 'BRL', label: 'BRL', group: 'Emerging' },
      { value: 'CNY', label: 'CNY', group: 'Emerging' },
      { value: 'HKD', label: 'HKD', group: 'Emerging' },
      { value: 'SGD', label: 'SGD', group: 'Emerging' },
      { value: 'KRW', label: 'KRW', group: 'Emerging' },
      { value: 'INR', label: 'INR', group: 'Emerging' },
      { value: 'IDR', label: 'IDR', group: 'Emerging' }
    ]) });
  demos.push({
    id: 'multiselect',
    library: 'drishti-inputs-core',
    title: 'Multi-select',
    summary: 'Many values with search, groups, chips with "+N", Select all and Clear, a most-picked limit; keyboard first.',
    about: 'drishti_multiselect.js',
    keys: [],
    types: ['MultiSelectOptions'],
    domEvents: ['change', 'open', 'close', 'search', 'invalid', 'proposed', 'submitted', 'lint', 'loadFailed', 'reset', 'completed'],
    examples: [
      {
        id: 'multiselect',
        title: 'Currencies, G10 and emerging',
        words: 'Many values with search, groups, chips with "+N", Select all and Clear, a most-picked limit; keyboard first.',
        element: {
          tag: 'drishti-multiselect',
          props: {
            options: {
              options: { $data: 'multiselect-options' },
              value: ['USD', 'EUR'],
              maxChips: 3,
              label: 'Currencies'
            }
          }
        }
      },
      {
        id: 'multiselect-at-most-three',
        title: 'At most three',
        words: '',
        element: {
          tag: 'drishti-multiselect',
          props: {
            options: {
              options: { $data: 'multiselect-options' },
              value: ['USD', 'EUR'],
              maxChips: 3,
              max: 3,
              label: 'Currencies'
            }
          }
        }
      }
    ]
  });

  GAL.dataset('combobox-search', { as: 'search', words: 'a stand-in for your own search', make: (G) => (text, signal) => later(null, 60).then(() => { if (signal && signal.aborted) { const e = new Error('aborted'); e.name = 'AbortError'; throw e; } return G.E.inputs_core.searchOptions(G.E.inputs_core.normalizeOptions(CPTYS), text).slice(0, 20); }) });
  demos.push({
    id: 'combobox',
    library: 'drishti-inputs-core',
    title: 'Combobox',
    summary: 'Type-ahead over a server search (debounced, cancelled when the text changes), or a list; free text when allowed.',
    about: 'drishti_combobox.js',
    keys: [],
    types: ['ComboboxOptions'],
    domEvents: ['change', 'open', 'close', 'search', 'invalid', 'proposed', 'submitted', 'lint', 'loadFailed', 'reset', 'completed'],
    examples: [
      {
        id: 'combobox',
        title: 'Counterparties from a stand-in search',
        words: 'Type-ahead over a server search (debounced, cancelled when the text changes), or a list; free text when allowed.',
        element: {
          tag: 'drishti-combobox',
          props: {
            options: {
              source: { $data: 'combobox-search' },
              debounceMs: 120,
              label: 'Counterparty',
              placeholder: 'Type a name'
            }
          }
        }
      }
    ]
  });

  GAL.dataset('select-options', { as: 'selectOptions', words: 'the example data, options, synthetic (your own)', make: (G) => ([
      { value: 'USD', label: 'USD', group: 'G10', disabled: false, detail: '' },
      { value: 'EUR', label: 'EUR', group: 'G10', disabled: false, detail: '' },
      { value: 'GBP', label: 'GBP', group: 'G10', disabled: false, detail: '' },
      { value: 'JPY', label: 'JPY', group: 'G10', disabled: false, detail: '' },
      { value: 'CHF', label: 'CHF', group: 'G10', disabled: false, detail: '' },
      { value: 'CAD', label: 'CAD', group: 'G10', disabled: false, detail: '' },
      { value: 'AUD', label: 'AUD', group: 'G10', disabled: false, detail: '' },
      { value: 'NZD', label: 'NZD', group: 'G10', disabled: false, detail: '' },
      { value: 'SEK', label: 'SEK', group: 'G10', disabled: false, detail: '' },
      { value: 'NOK', label: 'NOK', group: 'Emerging', disabled: false, detail: '' },
      { value: 'DKK', label: 'DKK', group: 'Emerging', disabled: false, detail: '' },
      { value: 'PLN', label: 'PLN', group: 'Emerging', disabled: false, detail: '' },
      { value: 'CZK', label: 'CZK', group: 'Emerging', disabled: false, detail: '' },
      { value: 'HUF', label: 'HUF', group: 'Emerging', disabled: false, detail: '' },
      { value: 'TRY', label: 'TRY', group: 'Emerging', disabled: false, detail: '' },
      { value: 'ZAR', label: 'ZAR', group: 'Emerging', disabled: false, detail: '' },
      { value: 'MXN', label: 'MXN', group: 'Emerging', disabled: false, detail: '' },
      { value: 'BRL', label: 'BRL', group: 'Emerging', disabled: false, detail: '' },
      { value: 'CNY', label: 'CNY', group: 'Emerging', disabled: false, detail: '' },
      { value: 'HKD', label: 'HKD', group: 'Emerging', disabled: false, detail: '' },
      { value: 'SGD', label: 'SGD', group: 'Emerging', disabled: false, detail: '' },
      { value: 'KRW', label: 'KRW', group: 'Emerging', disabled: false, detail: '' },
      { value: 'INR', label: 'INR', group: 'Emerging', disabled: false, detail: '' },
      { value: 'IDR', label: 'IDR', group: 'Emerging', disabled: false, detail: '' }
    ]) });
  demos.push({
    id: 'select',
    library: 'drishti-inputs-core',
    title: 'Select',
    summary: 'One value from a list (the ARIA select-only combobox): arrows, Home and End, Page keys, type-ahead, groups, disabled options; a search on top of a long list.',
    about: 'drishti_select.js',
    keys: [],
    types: ['SelectOptions'],
    domEvents: ['change', 'open', 'close', 'search', 'invalid', 'proposed', 'submitted', 'lint', 'loadFailed', 'reset', 'completed'],
    examples: [
      {
        id: 'select',
        title: 'Currencies, G10 and emerging (searchable)',
        words: 'One value from a list (the ARIA select-only combobox): arrows, Home and End, Page keys, type-ahead, groups, disabled options; a search on top of a long list.',
        element: {
          tag: 'drishti-select',
          props: {
            options: {
              options: { $data: 'select-options' },
              value: 'USD',
              label: 'Reporting currency',
              search: 'auto'
            }
          }
        }
      },
      {
        id: 'select-horizon-three-choices',
        title: 'Horizon, three choices',
        words: '',
        element: {
          tag: 'drishti-select',
          props: {
            options: {
              options: [
                { value: '1d', label: '1-day' },
                { value: '10d:sqrt10', label: '10-day (√10)' },
                { value: '10d:sum', label: '10-day (sum)' }
              ],
              value: '1d',
              label: 'Horizon',
              search: 'auto'
            }
          }
        }
      },
      {
        id: 'select-nothing-picked-yet',
        title: 'Nothing picked yet',
        words: '',
        element: {
          tag: 'drishti-select',
          props: {
            options: {
              options: { $data: 'select-options' },
              label: 'Reporting currency',
              placeholder: 'Pick a currency',
              search: 'auto'
            }
          }
        }
      }
    ]
  });

  demos.push({
    id: 'split-pane',
    library: 'drishti-inputs-core',
    title: 'Split pane',
    summary: 'Two or more panes with a draggable separator: minimum and maximum sizes, the arrows, Home, End and Enter on the separator, sizes kept as shares of the container and remembered when asked.',
    about: 'drishti_split-pane.js',
    keys: [],
    types: ['SplitPaneOptions'],
    domEvents: ['change', 'open', 'close', 'search', 'invalid', 'proposed', 'submitted', 'lint', 'loadFailed', 'reset', 'completed'],
    examples: [
      {
        id: 'split-pane',
        title: 'Side by side',
        words: 'Two or more panes with a draggable separator: minimum and maximum sizes, the arrows, Home, End and Enter on the separator, sizes kept as shares of the container and remembered when asked.',
        element: {
          tag: 'drishti-split',
          props: {
            options: {
              panes: [
                { id: 'editor', content: 'Editor (minimum 120 px)', size: 1, min: 120 },
                { id: 'preview', content: 'Preview', size: 2, min: 120 },
                { id: 'help', content: 'Help (at most 320 px)', size: 1, min: 80, max: 320 }
              ],
              direction: 'horizontal',
              label: 'Editor and preview'
            }
          }
        }
      },
      {
        id: 'split-pane-one-above-another',
        title: 'One above another',
        words: '',
        element: {
          tag: 'drishti-split',
          props: {
            options: {
              panes: [
                { id: 'editor', content: 'Editor (minimum 120 px)', size: 1, min: 120 },
                { id: 'preview', content: 'Preview', size: 2, min: 120 },
                { id: 'help', content: 'Help (at most 320 px)', size: 1, min: 80, max: 320 }
              ],
              direction: 'vertical',
              label: 'Editor and preview'
            }
          }
        }
      }
    ]
  });

  demos.push({
    id: 'tabs',
    library: 'drishti-inputs-core',
    title: 'Tabs',
    summary: 'A tablist over panels: arrows, Home and End, a disabled tab skipped, a badge, a closable tab, a panel made the first time it opens; horizontal or vertical.',
    about: 'drishti_tabs.js',
    keys: [],
    types: ['TabsOptions'],
    domEvents: ['change', 'open', 'close', 'search', 'invalid', 'proposed', 'submitted', 'lint', 'loadFailed', 'reset', 'completed'],
    examples: [
      {
        id: 'tabs',
        title: 'Horizontal',
        words: 'A tablist over panels: arrows, Home and End, a disabled tab skipped, a badge, a closable tab, a panel made the first time it opens; horizontal or vertical.',
        element: {
          tag: 'drishti-tabs',
          props: {
            options: {
              tabs: [
                { id: 'overview', label: 'Overview', content: 'The overview panel.' },
                { id: 'problems', label: 'Problems', badge: 3, content: 'Three problems.' },
                { id: 'later', label: 'Later', disabled: true, content: 'Not yet.' },
                { id: 'history', label: 'History', closable: true, content: 'The history panel.' }
              ],
              orientation: 'horizontal',
              label: 'Sections'
            }
          }
        }
      },
      {
        id: 'tabs-vertical-enter-or-space-opens',
        title: 'Vertical, Enter or Space opens',
        words: '',
        element: {
          tag: 'drishti-tabs',
          props: {
            options: {
              tabs: [
                { id: 'overview', label: 'Overview', content: 'The overview panel.' },
                { id: 'problems', label: 'Problems', badge: 3, content: 'Three problems.' },
                { id: 'later', label: 'Later', disabled: true, content: 'Not yet.' },
                { id: 'history', label: 'History', closable: true, content: 'The history panel.' }
              ],
              orientation: 'vertical',
              manual: true,
              label: 'Sections'
            }
          }
        }
      }
    ]
  });

  GAL.dataset('nav-list-items', { as: 'items', words: 'the example data, items, synthetic (your own)', make: (G) => ([
      { id: 'kv', label: 'Key values', detail: 'fields', group: 'Text' },
      { id: 'note', label: 'Note', group: 'Text' },
      { id: 'grid', label: 'Grid', detail: 'rows', group: 'Data' },
      {
        id: 'chart',
        label: 'Chart',
        group: 'Data',
        children: [{ id: 'bar', label: 'Bar' }, { id: 'line', label: 'Line' }]
      },
      { id: 'tree', label: 'Tree', group: 'Data', disabled: true }
    ]) });
  demos.push({
    id: 'nav-list',
    library: 'drishti-inputs-core',
    title: 'Navigator list',
    summary: 'A searchable list under headings that may nest into a tree: the search matches label, detail and group and keeps a match\'s parents; the arrows, Right and Left, Enter.',
    about: 'drishti_nav-list.js',
    keys: [],
    types: ['NavListOptions'],
    domEvents: ['change', 'open', 'close', 'search', 'invalid', 'proposed', 'submitted', 'lint', 'loadFailed', 'reset', 'completed'],
    examples: [
      {
        id: 'nav-list',
        title: 'Blocks by group',
        words: 'A searchable list under headings that may nest into a tree: the search matches label, detail and group and keeps a match\'s parents; the arrows, Right and Left, Enter.',
        element: {
          tag: 'drishti-nav-list',
          props: { options: { items: { $data: 'nav-list-items' }, label: 'Blocks', placeholder: 'Search blocks' } }
        }
      },
      {
        id: 'nav-list-branches-open',
        title: 'Branches open',
        words: '',
        element: {
          tag: 'drishti-nav-list',
          props: {
            options: {
              items: { $data: 'nav-list-items' },
              label: 'Blocks',
              placeholder: 'Search blocks',
              expanded: true
            }
          }
        }
      }
    ]
  });

  demos.push({
    id: 'column-map',
    library: 'drishti-inputs-core',
    title: 'Column mapping',
    summary: 'A table of a program\'s own columns, each with a select of your columns: the same names start mapped, a required column left out and a type that does not fit are said in words.',
    about: 'drishti_column-map.js',
    keys: [],
    types: ['ColumnMapOptions'],
    domEvents: ['change', 'open', 'close', 'search', 'invalid', 'proposed', 'submitted', 'lint', 'loadFailed', 'reset', 'completed'],
    examples: [
      {
        id: 'column-map',
        title: 'Trade columns (NOTIONAL is a string in your file)',
        words: 'A table of a program\'s own columns, each with a select of your columns: the same names start mapped, a required column left out and a type that does not fit are said in words.',
        element: {
          tag: 'drishti-column-map',
          props: {
            options: {
              targets: [
                { name: 'TRADE_ID', type: 'string', required: true },
                { name: 'NOTIONAL', type: 'number', required: true },
                { name: 'DESK', type: 'string' },
                { name: 'TRADE_DATE', type: 'date', required: true }
              ],
              columns: { $data: 'trade-columns' },
              label: 'Trade columns',
              unique: false
            }
          }
        }
      },
      {
        id: 'column-map-each-column-used-once',
        title: 'Each column used once',
        words: '',
        element: {
          tag: 'drishti-column-map',
          props: {
            options: {
              targets: [
                { name: 'TRADE_ID', type: 'string', required: true },
                { name: 'NOTIONAL', type: 'number', required: true },
                { name: 'DESK', type: 'string' },
                { name: 'TRADE_DATE', type: 'date', required: true }
              ],
              columns: { $data: 'trade-columns' },
              label: 'Trade columns',
              unique: true
            }
          }
        }
      }
    ]
  });

  demos.push({
    id: 'file-drop',
    library: 'drishti-inputs-core',
    title: 'File drop',
    summary: 'A file to send: dropped or chosen, its type said and checked, then its name, a progress bar and Cancel; send() streams it, nothing held in memory.',
    about: 'drishti_file-drop.js',
    keys: ['drishti_file-drop.js'],
    types: ['FileDropOptions'],
    domEvents: ['change', 'open', 'close', 'search', 'invalid', 'proposed', 'submitted', 'lint', 'loadFailed', 'reset', 'completed'],
    examples: [
      {
        id: 'file-drop',
        title: 'JSON Lines and archives',
        words: 'A file to send: dropped or chosen, its type said and checked, then its name, a progress bar and Cancel; send() streams it, nothing held in memory.',
        element: {
          tag: 'drishti-file-drop',
          props: {
            options: { accept: ['.jsonl', '.gz', '.zip', '.tar', '.tar.gz'], label: 'Drop a data file here' }
          }
        }
      }
    ]
  });

  GAL.dataset('form-schema', { as: 'schema', words: 'the example data, schema, synthetic (your own)', make: (G) => ({
      type: 'object',
      title: 'Amend a trade',
      required: ['book', 'side', 'notional', 'tradeDate'],
      order: ['book', 'side', 'product', 'notional', 'currency', 'tradeDate', 'strike', 'comment'],
      properties: {
        book: {
          type: 'string',
          title: 'Book code',
          pattern: '[A-Z]{2}-\\d{3}',
          patternMessage: 'a book code such as RT-123'
        },
        side: { type: 'string', enum: ['BUY', 'SELL'], enumLabels: ['Buy', 'Sell'] },
        product: { type: 'string', enum: ['SWAP', 'OPTION', 'BOND'], enumLabels: ['Swap', 'Option', 'Bond'] },
        notional: { type: 'number', minimum: 1000, maximum: 5000000000, description: 'Write 25m, 1,250,000 or 300k' },
        currency: { type: 'string', enum: ['USD', 'EUR', 'GBP', 'JPY', 'CHF', 'CAD'], default: 'USD' },
        tradeDate: {
          type: 'date',
          title: 'Trade date',
          options: { calendar: 'US', businessOnly: true, asOf: '2026-11-06' }
        },
        strike: { type: 'number', minimum: 0, when: { field: 'product', equals: 'OPTION' } },
        comment: { type: 'string', format: 'textarea', maxLength: 200 }
      }
    }) });
  GAL.dataset('form-submit', { as: 'submit', words: 'a stand-in for your server\'s proposal call: answers { id, status } after 40 ms (your own submit)', make: () => (p) => { console.log('proposal', p); return later({ id: 'P-501', status: 'proposed' }, 40); } });
  demos.push({
    id: 'form',
    library: 'drishti-inputs-core',
    title: 'Form',
    summary: 'A form from a schema: validation in words, conditional fields, arrays, dates by a calendar, the server\'s checks, a four-eyes submit to a second person.',
    about: 'drishti_form.js',
    keys: [],
    types: ['FormOptions'],
    domEvents: ['change', 'open', 'close', 'search', 'invalid', 'proposed', 'submitted', 'lint', 'loadFailed', 'reset', 'completed'],
    examples: [
      {
        id: 'form',
        title: 'Amend a trade (four eyes)',
        words: 'A form from a schema: validation in words, conditional fields, arrays, dates by a calendar, the server\'s checks, a four-eyes submit to a second person.',
        element: {
          tag: 'drishti-form',
          props: {
            options: {
              schema: { $data: 'form-schema' },
              value: {
                book: 'RT-101',
                side: 'BUY',
                product: 'SWAP',
                notional: 25000000,
                currency: 'USD',
                tradeDate: '2026-11-02'
              },
              fourEyes: {
                approvers: [{ value: 'M. Chen', label: 'M. Chen' }, { value: 'J. Smith', label: 'J. Smith' }],
                submit: { $data: 'form-submit' }
              },
              submitLabel: 'Propose',
              layout: 'columns'
            }
          }
        }
      },
      {
        id: 'form-read-only',
        title: 'Read-only',
        words: '',
        element: {
          tag: 'drishti-form',
          props: {
            options: {
              schema: { $data: 'form-schema' },
              value: {
                book: 'RT-101',
                side: 'BUY',
                product: 'SWAP',
                notional: 25000000,
                currency: 'USD',
                tradeDate: '2026-11-02'
              },
              fourEyes: {
                approvers: [{ value: 'M. Chen', label: 'M. Chen' }, { value: 'J. Smith', label: 'J. Smith' }],
                submit: { $data: 'form-submit' }
              },
              submitLabel: 'Propose',
              readOnly: true,
              layout: 'columns'
            }
          }
        }
      }
    ]
  });


  GAL.dataset('code-editor-catalogue', { as: 'catalogue', words: 'the example data, catalogue, synthetic (your own)', make: (G) => ([
      { name: 'sum', signature: 'sum(measure)', description: 'adds the members' },
      { name: 'var', signature: 'var(confidence, horizon)', description: 'value at risk, not additive' },
      { name: 'es', signature: 'es(confidence, horizon)' },
      { name: 'round', signature: 'round(x, digits)' },
      { name: 'if', signature: 'if(test, then, else)' }
    ]) });
  GAL.dataset('code-editor-lint', { as: 'lint', words: 'a stand-in for your own lint', make: (G) => (text) => later(text.split('\n').map((line, i) => { let depth = 0; for (const ch of line) { if (ch === '(') { depth++; } if (ch === ')') { depth--; } } return depth ? { line: i + 1, severity: 'error', message: depth > 0 ? 'a "(" is not closed' : 'a ")" has no "("' } : null; }).filter(Boolean), 5) });
  GAL.dataset('code-editor-json-schema', { as: 'jsonSchema', words: 'the example data, jsonSchema, synthetic (your own)', make: (G) => ({
      type: 'object',
      required: ['name'],
      additionalProperties: false,
      properties: {
        name: { type: 'string', description: 'What the limit is called' },
        mode: { enum: ['hard', 'soft'], description: 'Whether a breach blocks' },
        amount: { type: 'number', description: 'The limit, in the currency' },
        currency: { type: 'string' }
      }
    }) });
  demos.push({
    id: 'code-editor',
    library: 'drishti-inputs-core',
    title: 'Code editor',
    summary: 'The vendored CodeMirror with Rachana, YAML, JSON and Python modes, completion from the function catalogue (Ctrl+Space), lint in words, read-only. A JSON editor given a JSON Schema completes the property names valid at the cursor (and enum values after a colon) and lints type, required, enum and additionalProperties. A host\'s own language is added with registerMode.',
    about: 'drishti_code-editor.js',
    keys: [],
    types: ['CodeEditorOptions'],
    domEvents: ['change', 'open', 'close', 'search', 'invalid', 'proposed', 'submitted', 'lint', 'loadFailed', 'reset', 'completed'],
    examples: [
      {
        id: 'code-editor',
        title: 'A Rachana rule with lint',
        words: 'The vendored CodeMirror with Rachana, YAML, JSON and Python modes, completion from the function catalogue (Ctrl+Space), lint in words, read-only. A JSON editor given a JSON Schema completes the property names valid at the cursor (and enum values after a colon) and lints type, required, enum and additionalProperties. A host\'s own language is added with registerMode.',
        element: {
          tag: 'drishti-code',
          props: {
            options: {
              value: 'if(var(99, 1d) > 1.5m, "breach", "ok")\nround(sum(NOTIONAL) / 1e6, 2)',
              catalogue: { $data: 'code-editor-catalogue' },
              lint: { $data: 'code-editor-lint' },
              mode: 'rachana',
              height: 140,
              label: 'Limit rule'
            }
          }
        }
      },
      {
        id: 'code-editor-yaml-read-only',
        title: 'YAML, read-only',
        words: '',
        element: {
          tag: 'drishti-code',
          props: {
            options: {
              value: 'kind: view\ntitle: Desk risk\npanels:\n  - grid: $positions\n',
              catalogue: { $data: 'code-editor-catalogue' },
              lint: { $data: 'code-editor-lint' },
              mode: 'yaml',
              readOnly: true,
              height: 140,
              label: 'Limit rule'
            }
          }
        }
      },
      {
        id: 'code-editor-json-with-a-schema-completion',
        title: 'JSON with a schema: completion and lint',
        words: '',
        element: {
          tag: 'drishti-code',
          props: {
            options: {
              value: '{\n  "mode": "strict",\n  "amount": "big",\n  "extra": 1\n}',
              catalogue: [
                { name: 'sum', signature: 'sum(measure)', description: 'adds the members' },
                {
                  name: 'var',
                  signature: 'var(confidence, horizon)',
                  description: 'value at risk, not additive'
                },
                { name: 'es', signature: 'es(confidence, horizon)' },
                { name: 'round', signature: 'round(x, digits)' },
                { name: 'if', signature: 'if(test, then, else)' }
              ],
              jsonSchema: { $data: 'code-editor-json-schema' },
              mode: 'json',
              height: 140,
              label: 'Limit rule'
            }
          }
        }
      }
    ]
  });

  demos.push({
    id: 'code-diff',
    library: 'drishti-inputs-core',
    title: 'Code diff',
    summary: 'Two versions side by side, lines added and removed marked, the counts in words (a Sutra\'s published and draft versions).',
    about: 'drishti_code-editor.js',
    keys: [],
    domEvents: ['change', 'open', 'close', 'search', 'invalid', 'proposed', 'submitted', 'lint', 'loadFailed', 'reset', 'completed'],
    examples: [
      {
        id: 'code-diff',
        title: 'Published against draft',
        words: 'Two versions side by side, lines added and removed marked, the counts in words (a Sutra\'s published and draft versions).',
        element: {
          tag: 'drishti-code-diff',
          props: {
            options: {
              mode: 'yaml',
              labels: ['Published', 'Draft'],
              original: 'kind: view\ntitle: Desk risk\npanels:\n  - grid: $positions\n  - chart: $pnl\n',
              value: 'kind: view\ntitle: Desk risk and limits\npanels:\n  - grid: $positions\n  - chart: $pnl\n  - grid: $limits\n'
            }
          }
        }
      }
    ]
  });

  /* ---------------- drishti-data ---------------- */




  /** A synthetic change request: a limit raised on a desk, with the figure and the date to check. */

  dataset('filter-fields', { words: 'the fields a reader can filter by (your columns and their members)', make: () => [
    { id: 'DESK', label: 'Desk', type: 'set', options: ['Rates', 'Credit', 'FX', 'Equities'] }, { id: 'CCY', label: 'Currency', type: 'set', options: ['USD', 'EUR', 'GBP', 'JPY', 'CHF'] },
    { id: 'MTM', label: 'MTM', type: 'number' }, { id: 'BOOK', label: 'Book', type: 'text' }] });

  demos.push({ id: 'filter-bar', library: 'drishti-inputs-filters', title: 'Filter bar', about: 'drishti_filter-bar.js', types: ['FilterBarOptions'],
    summary: 'Filters as chips (sets, numbers, text, dates with presets) and a quick search; its filter model goes out on a bus, and a grid follows it.',
    examples: [{ id: 'filter-bar-grid', title: 'A grid following the bar', words: 'Give both the same bus: the bar emits, the grid follows.', height: 520,
      data: ['filter-fields', 'trades', 'trade-columns', 'row-id'], component: 'drishti-inputs-filters#FilterBar',
      create: function (host, data) {
        let made = null;
        const ready = Drishti.elements.load('drishti-grid-view').then(function () {
          made = (function () {
            const bus = Drishti.elements.kernel.createBus();
            const barHost = document.createElement('div');
            const gridHost = document.createElement('div');
            gridHost.style.height = '420px';
            host.appendChild(barHost);
            host.appendChild(gridHost);
            const bar = new Drishti.elements.inputs_filters.FilterBar(barHost, { label: 'Filters', fields: data.filterFields, bus: bus, asOf: '2026-11-06', calendar: 'US' });
            const grid = new Drishti.elements.grid_view.Grid(gridHost, { rows: data.trades, columns: data.columns, getRowId: data.getRowId, title: 'Trades, following the filters' });
            const off = grid.followFilters(bus);
            return { destroy: function () { off(); grid.destroy(); bar.destroy(); barHost.remove(); gridHost.remove(); } };
          }());
        });
        return { ready: ready, destroy: function () { if (made) { made.destroy(); } } };
      } }] });

  demos.push({ id: 'data-source', library: 'drishti-data-core', title: 'Data sources', about: 'drishti_sources.js', types: [],
    summary: 'One data-source contract the grid and the chart share: rows in memory, REST pages, server-side rows, Arrow and live; here a memory source paged into a grid as a server would.',
    examples: [{ id: 'source-memory', title: '20,000 rows paged from a source', words: 'memorySource stands in for restSource(url), serverSideSource(url) or arrowSource(url).', height: 440,
      data: ['trades-20000', 'trade-columns', 'row-id'], component: 'drishti-data-core#memorySource',
      create: function (host, data) {
        let made = null;
        const ready = Drishti.elements.load('drishti-grid-view').then(function () {
          made = (function () {
            const source = Drishti.elements.data_core.memorySource(data.trades20000, { delay: 30 });
            const grid = new Drishti.elements.grid_view.Grid(host, { columns: data.columns, datasource: source, getRowId: data.getRowId, title: 'Trades (memorySource)', blockSize: 100 });
            return { destroy: function () { grid.destroy(); } };
          }());
        });
        return { ready: ready, destroy: function () { if (made) { made.destroy(); } } };
      } }] });

  demos.push({ id: 'frames', library: 'drishti-data-core', title: 'Frames (Arrow and JSON)', about: 'drishti_arrow.js', types: [],
    summary: 'A frame: typed columns (numbers as Float64Array), rows as views over them, from Arrow (Flight over HTTP where offered) or JSON; toGrid() gives a grid its columns and rows.',
    examples: [{ id: 'frame-to-grid', title: 'A JSON answer as a frame and a grid', words: 'fromJson takes your server\'s columns and rows; ArrowClient reads Arrow the same way.', height: 440, component: 'drishti-data-core#fromJson',
      create: function (host) {
        let made = null;
        const ready = Drishti.elements.load('drishti-grid-view').then(function () {
          made = (function () {
            const rows = [];
            for (let i = 0; i < 40; i++) { rows.push(['T' + (i + 1), ['Rates', 'Credit', 'FX'][i % 3], (i - 18) * 125000, '2026-10-' + String(1 + (i % 28)).padStart(2, '0')]); }
            const frame = Drishti.elements.data_core.fromJson({ columns: ['ID', 'DESK', 'MTM', 'TRADE_DATE'], rows: rows });
            const table = frame.toGrid({ id: 'ID', formats: { MTM: 'amount0' } });
            const grid = new Drishti.elements.grid_view.Grid(host, { columns: table.columns, rows: table.rows, getRowId: table.getRowId, title: 'From a frame' });
            return { destroy: function () { grid.destroy(); } };
          }());
        });
        return { ready: ready, destroy: function () { if (made) { made.destroy(); } } };
      } }] });

  demos.push({ id: 'guarded-action', library: 'drishti-inputs-forms', title: 'Guarded action', about: 'drishti_guarded-action.js', types: ['GuardedActionOptions', 'PreviewItem'],
    events: [], keys: [],
    summary: 'The careful way to change something that matters: a dialog shows what will happen and what each change blocks, takes the fields the action needs, asks for a reason, can ask for a typed word, expires, and hands you one answer with the hash you gave.',
    examples: [['guard-reason', 'A reason, then apply', {}], ['guard-typed', 'Type APPLY to confirm', { typedConfirm: 'APPLY' }]].map((x) => ({
      id: x[0], title: x[1], words: 'run receives the action, the reason and your hash; your server applies it.', height: 560, component: 'drishti-inputs-forms#guardedAction',
      options: x[2],
      create: function (host, data, options) {
        const out = document.createElement('p');
        const open = Drishti.elements.inputs_core.button(document, { label: 'Review 2 changes…', onClick: function () {
          Drishti.elements.inputs_forms.guardedAction(Object.assign({
            title: 'Switch off 2 engines', intro: 'Each stops running everywhere at the next minute.',
            preview: [{ id: 'cva', text: 'Switch off the CVA engine', blocks: ['the nightly CVA run', 'the credit dashboard'], tone: 'warn' }, { id: 'esg', text: 'Switch off the ESG engine' }],
            form: { type: 'object', properties: { notify: { type: 'boolean', title: 'Tell the desk heads', default: true } } },
            reason: 'required', hash: 'sha256:9f2c', actions: [{ id: 'apply', label: 'Apply' }, { id: 'reject', label: 'Reject', tone: 'bad' }],
            run: function (a) { console.log(a.action, a.reason, a.hash, a.values); }
          }, options)).then(function (r) { out.textContent = r.ok ? 'Answered: ' + r.action : 'Walked away: ' + r.why; });
        } });
        host.appendChild(open);
        host.appendChild(out);
        return { destroy: function () { open.remove(); out.remove(); } };
      } })) });

  dataset('limit-change', { words: 'a proposed limit change with its earlier approvals, as your server would give it (invented)', make: () => ({
    subject: 'Raise the limit of the Rates desk', hash: 'sha256:9f2c61d0a47be83c5a1f0d2e7b94c6a83e51d7f0b2a4c96e8d13f57a0c2b9e44',
    payload: { desk: 'Rates', limit: { amount: 5000000, currency: 'USD' }, effective: '2026-12-02', owner: 'A. Rao', note: 'Seasonal increase' },
    schema: { type: 'object', properties: { desk: { type: 'string', title: 'Desk' }, limit: { type: 'object', title: 'Limit', properties: { amount: { type: 'money', title: 'Amount' }, currency: { type: 'string', title: 'Currency' } } },
      effective: { type: 'string', title: 'Effective' }, owner: { type: 'string', title: 'Owner' }, note: { type: 'string', title: 'Note' } } },
    risky: ['limit.amount', 'effective'], context: [{ label: 'Current limit', text: '3,500,000 USD' }, { label: 'Used today', text: '82%', tone: 'warn' }],
    approvals: [{ who: 'M. Chen', at: '2026-11-05T14:00:00Z', state: 'approved', reason: 'within appetite' }, { who: 'J. Smith', at: '2026-11-05T16:30:00Z', state: 'void', reason: 'the amount changed' }] }) });

  demos.push({ id: 'approval', library: 'drishti-inputs-approval', title: 'Approval panel', about: 'drishti_approval.js', types: ['ApprovalOptions', 'ApprovalRequest', 'ApprovalEntry'], events: ['APPROVAL_EVENTS'], keys: [],
    summary: 'What a person reads before deciding a proposed change: the fields to check first, the whole request, the hash with Copy, earlier approvals, a reason and the decisions. The hash sent back is the hash shown; an edit is re-hashed by your server and needs another approver.',
    examples: [['approval-decide', 'Read and decide', 'optional'], ['approval-reason', 'A reason is required', 'required']].map((x) => ({
      id: x[0], title: x[1], words: 'decide receives the decision and the hash; check lets the reader edit and re-hash.', height: 640, component: 'drishti-inputs-approval#ApprovalPanel',
      data: ['limit-change'], options: { reason: x[2] },
      create: function (host, data, options) {
        const box = document.createElement('div');
        host.appendChild(box);
        const panel = new Drishti.elements.inputs_approval.ApprovalPanel(box, { request: data.limitChange, reason: options.reason, keys: true,
          decide: function (d) { console.log(d.decision, d.hash, d.reason); return Promise.resolve(); },
          check: function (amended) { return Promise.resolve({ hash: 'sha256:amended-' + JSON.stringify(amended).length }); } });
        return { destroy: function () { panel.destroy(); box.remove(); } };
      } })) });

}(typeof window !== 'undefined' ? window : globalThis));
