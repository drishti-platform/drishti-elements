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
   form from a schema with four eyes, the filter bar with a grid following it, the code editor and the diff; the number input, slider, masked
   text, tags input, accordion and wizard of drishti-inputs-more) and of drishti-data (a
   memory source paged into a grid, a JSON frame as grid columns). The gallery
   shows a demo only when its library is in the manifest, so these appear with the libraries (drishti-inputs and drishti-data). */
(function (root) {
  'use strict';
  const NS = (root.Drishti = root.Drishti || {});
  const GAL = (NS.gallery = NS.gallery || {});
  const demos = (GAL.demos = GAL.demos || []);
  const INPUT_EVENTS = ['change', 'open', 'close', 'search', 'invalid', 'proposed', 'submitted', 'lint', 'loadFailed', 'reset', 'completed', 'input', 'step', 'refused', 'finish', 'cancel'];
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
  const HOME = { DatePicker: 'dates', DateRangePicker: 'dates', CodeEditor: 'code', CodeDiff: 'code', Form: 'forms', ColumnMap: 'forms', FilterBar: 'filters',
    NumberInput: 'more', Slider: 'more', MaskedInput: 'more', TagsInput: 'more', Accordion: 'more', Wizard: 'more' };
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

  /* ---- drishti-inputs-more: number, slider, masked text, tags, accordion, wizard ---------------------------------------------------- */
  demos.push(inputDemo({
    id: 'number-input', library: 'drishti-inputs-more', title: 'Number input', about: 'drishti_number-input.js', keys: ['drishti_number-input.js'], types: ['NumberInputOptions'],
    summary: 'A figure typed or stepped (the spin button pattern): Up and Down a step, Page keys a big step, Home and End the bounds; 1.5m, 300k and (2,000) read as typed; kept on its step and within its bounds; submitted by a surrounding form.',
    values: { label: 'Notional', value: 2500000, min: 0, step: 100000, decimals: 0, prefix: '$' },
    examples: [{ title: 'A notional in steps of 100,000', values: {} }, { title: 'A shock in basis points, −200 to +200', values: { label: 'Parallel shock', value: 25, min: -200, max: 200, step: 5, prefix: '', suffix: ' bp' } },
      { title: 'A rate with two decimals, required', values: { label: 'Rate', value: 4.25, min: 0, max: 20, step: 0.05, decimals: 2, prefix: '', suffix: '%', required: true } }],
    build: (values) => build('drishti-number', 'NumberInput', typed(values, ['label', 'value', 'min', 'max', 'step', 'bigStep', 'decimals', 'prefix', 'suffix', 'placeholder', 'help', 'required', 'disabled', 'readOnly', 'buttons']))
  }));

  demos.push(inputDemo({
    id: 'slider', library: 'drishti-inputs-more', title: 'Slider', about: 'drishti_slider.js', keys: ['drishti_slider.js'], types: ['SliderOptions'],
    summary: 'One value or a range on a track (the slider and multi-thumb slider patterns): arrows a step, Page keys a big step, Home and End the bounds, a press or a drag on the track; ticks with their words; the thumbs of a range never cross.',
    values: { label: 'Confidence level', min: 90, max: 99.9, step: 0.1, value: 99, suffix: '%' },
    examples: [{ title: 'A confidence level', values: {} }, { title: 'A range of tenors, in years, with ticks', values: { label: 'Tenor', min: 0, max: 30, step: 1, value: [2, 10], range: true, suffix: 'y', ticks: true } }],
    build: (values) => build('drishti-slider', 'Slider', Object.assign(values.ticks ? { ticks: [0, 2, 5, 10, 20, 30].map((v) => ({ value: v, label: v + 'y' })) } : {},
      typed(values, ['label', 'min', 'max', 'step', 'bigStep', 'value', 'range', 'decimals', 'prefix', 'suffix', 'showValue', 'help', 'disabled', 'readOnly'])))
  }));

  demos.push(inputDemo({
    id: 'masked-input', library: 'drishti-inputs-more', title: 'Masked input', about: 'drishti_masked-input.js', keys: ['drishti_masked-input.js'], types: ['MaskedInputOptions'],
    summary: 'A fixed shape (9 a digit, A a letter, * either): the marks are put in as a person types or pastes, the caret stays after the same character, Backspace over a mark removes the character before it, an incomplete value is named in words.',
    values: { label: 'Account', mask: 'AA-999999', upper: true },
    examples: [{ title: 'An account code, letters in capitals', values: {} }, { title: 'A phone number', values: { label: 'Desk phone', mask: '(999) 999-9999', upper: false } },
      { title: 'A date as digits, the characters alone as the value', values: { label: 'Settlement date', mask: '9999-99-99', valueAs: 'raw', upper: false } }],
    build: (values) => build('drishti-masked', 'MaskedInput', typed(values, ['label', 'mask', 'value', 'valueAs', 'upper', 'placeholder', 'help', 'required', 'disabled', 'readOnly']))
  }));

  demos.push(inputDemo({
    id: 'tags-input', library: 'drishti-inputs-more', title: 'Tags input', about: 'drishti_tags-input.js', keys: ['drishti_tags-input.js'], types: ['TagsInputOptions'],
    summary: 'Free words kept as tags: Enter or a comma adds, a paste of several adds each, a duplicate or a tag past the most is said and refused; Backspace and the arrows move through the tags, Delete removes one; suggestions as a listbox.',
    values: { label: 'Desks', value: ['Rates', 'FX'], max: 6 },
    examples: [{ title: 'Desks, with suggestions, at most six', values: {} }, { title: 'Ticket ids that must match a pattern', values: { label: 'Tickets', value: [], pattern: '[A-Z]{2,5}-[0-9]+', placeholder: 'ABC-123', plain: true } }],
    build: function (values, ctx) {
      const suggestions = values.plain ? undefined : ctx.memo('tag-desks', () => Object.keys(DESKS).concat(['Commodities', 'Treasury', 'Repo', 'Munis']));
      return build('drishti-tags', 'TagsInput', Object.assign(suggestions ? { suggestions: suggestions } : {}, typed(values, ['label', 'value', 'max', 'pattern', 'only', 'placeholder', 'help', 'required', 'disabled', 'readOnly'])),
        suggestions ? new Map([[suggestions, 'suggestions']]) : undefined);
    }
  }));

  demos.push(inputDemo({
    id: 'accordion', library: 'drishti-inputs-more', title: 'Accordion', about: 'drishti_accordion.js', keys: ['drishti_accordion.js'], types: ['AccordionOptions', 'AccordionSection'],
    summary: 'Sections under headings (the accordion pattern): Enter or Space opens and closes, Down and Up move between headings, Home and End; several open or one at a time; a panel made the first time it opens.',
    values: { label: 'Trade details', value: ['economics'] },
    examples: [{ title: 'Several open', values: {} }, { title: 'One at a time, never none', values: { single: true, collapsible: false } }],
    build: (values) => build('drishti-accordion', 'Accordion', Object.assign({ sections: [
      { id: 'economics', label: 'Economics', detail: '4 fields', content: 'Notional 25,000,000 USD · fixed 4.25% · 5y · semi-annual.' },
      { id: 'parties', label: 'Parties', content: 'Counterparty Acme Bank · book Rates / Swaps · trader A. Rao.' },
      { id: 'audit', label: 'Audit', detail: 'read-only', disabled: true, content: 'Not shown.' },
      { id: 'notes', label: 'Notes', content: 'Booked after the 15:00 cut-off; confirmed by phone.' }] }, typed(values, ['label', 'value', 'single', 'collapsible', 'level'])))
  }));

  demos.push(inputDemo({
    id: 'wizard', library: 'drishti-inputs-more', title: 'Wizard', about: 'drishti_wizard.js', keys: ['drishti_wizard.js'], types: ['WizardOptions', 'WizardStep'],
    summary: 'Steps in order, one at a time: each step checked before Next (it may answer later), a refusal said under the step, done steps gone back to, the focus on the new step\'s heading; Finish waits for every step that is not optional.',
    values: { label: 'New limit', linear: true },
    examples: [{ title: 'Linear: a later step opens when the ones before are done', values: {} }, { title: 'Any step in any order', values: { linear: false } }],
    build: function (values, ctx) {
      const steps = ctx.memo('wiz-steps', () => {
        const field = (label, id) => { const doc = root.document, l = doc.createElement('label'); l.textContent = label + ' '; const i = doc.createElement('input'); i.id = id; i.type = 'text'; l.appendChild(i); return l; };   // made when the step opens, in a page
        let desk = null;
        return [{ id: 'desk', label: 'Desk', content: () => (desk = field('Desk', 'gx-wiz-desk')), check: () => (desk && desk.querySelector('input').value.trim() ? null : 'Name the desk') },
          { id: 'amount', label: 'Amount', content: 'The limit: 50,000,000 USD (fixed for the example).', check: () => later(null, 150) },
          { id: 'note', label: 'Note', optional: true, content: 'Anything the approver should read.' },
          { id: 'review', label: 'Review', content: 'Finish sends the limit for approval.' }];
      });
      return build('drishti-wizard', 'Wizard', Object.assign({ steps: steps, cancel: true }, typed(values, ['label', 'linear', 'level'])), new Map([[steps, 'steps']]));
    }
  }));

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

  demos.push(inputDemo({
    id: 'filter-bar', title: 'Filter bar', about: 'drishti_filter-bar.js', types: ['FilterBarOptions'],
    summary: 'Filters as chips (sets, numbers, text, dates with presets) and a quick search; its filter model goes out on a bus, and a grid follows it.',
    values: { label: 'Filters', asOf: '2026-11-06', calendar: 'US' },
    examples: [{ title: 'A grid following the bar', values: {} }],
    build: function (values, ctx) {
      const fields = ctx.memo('fbar-fields', () => [{ id: 'DESK', label: 'Desk', type: 'set', options: Object.keys(DESKS) }, { id: 'CCY', label: 'Currency', type: 'set', options: CCYS.slice(0, 6) },
        { id: 'MTM', label: 'MTM', type: 'number' }, { id: 'BOOK', label: 'Book', type: 'text' }]);
      const bus = ctx.memo('fbar-bus', () => ctx.E.kernel.createBus());
      return build('drishti-filter-bar', 'FilterBar', Object.assign({ fields: fields, bus: bus }, typed(values, ['quick', 'asOf', 'calendar', 'label', 'channel'])), new Map([[fields, 'fields'], [bus, 'bus']]));
    },
    mount: function (host, values, ctx) {
      const b = this.build(values, ctx), m = mountInput(host, b);
      const g = host.ownerDocument.createElement('drishti-grid');
      g.setAttribute('density', 'compact');
      host.appendChild(g);
      g.options = { columns: ctx.data.COLUMNS, rows: ctx.memo('trades:231', () => ctx.data.trades(231)), getRowId: ctx.getRowId, title: 'Trades, following the filters', checkboxes: false };
      const off = g.grid.followFilters ? g.grid.followFilters(b.options.bus) : null;
      const destroy = m.destroy;
      m.destroy = () => { if (typeof off === 'function') { off(); } g.grid.destroy(); g.remove(); destroy(); };
      return m;
    },
    code: function (values, ctx) { const c = ctx.code.elementCode(this.build(values, ctx)); c.js += '\n\ngrid.followFilters(bus);   // a drishti-grid on the same bus follows the bar'; return c; }
  }));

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
  function dataDemo(spec) { return Object.assign({ library: 'drishti-data-core', kind: 'function', keys: [], events: [], sutra: () => null }, spec); }

  demos.push(dataDemo({
    id: 'data-source', title: 'Data sources', about: 'drishti_sources.js', types: [],
    summary: 'One data-source contract the grid and the chart share: rows in memory, REST pages, server-side rows, Arrow and live; here a memory source paged into a grid as a server would.',
    extra: [{ name: 'delay', control: { kind: 'select', values: ['30', '300'] }, desc: 'The source\'s answer time (ms), as a server\'s.' }],
    values: { delay: '30' }, examples: [{ title: '20,000 rows from a memory source', values: {} }],
    mount: function (host, values, ctx) {
      const D = ctx.E.data_core, rows = ctx.memo('trades:20000', () => ctx.data.trades(20000));
      const src = D.memorySource(rows, { delay: +values.delay });
      const g = host.ownerDocument.createElement('drishti-grid');
      host.appendChild(g);
      g.options = { columns: ctx.data.COLUMNS, datasource: src, getRowId: ctx.getRowId, title: 'Trades (memorySource)', blockSize: 100 };
      return { target: g, element: g, ready: Promise.resolve(), destroy: () => { g.grid.destroy(); g.remove(); } };
    },
    code: (values) => ({ js: "import { memorySource } from '/elements/drishti-data-core/src/drishti_index.js';\nimport { Grid } from '/elements/drishti-grid-view/src/drishti_index.js';\n\nconst datasource = memorySource(rows, { delay: " + values.delay + " });   // or restSource(url), serverSideSource(url), arrowSource(url)\nnew Grid(document.getElementById('grid'), { columns, datasource, getRowId, blockSize: 100 });" })
  }));

  demos.push(dataDemo({
    id: 'frames', title: 'Frames (Arrow and JSON)', about: 'drishti_arrow.js', types: [],
    summary: 'A frame: typed columns (numbers as Float64Array), rows as views over them, from Arrow (Flight over HTTP where offered) or JSON; toGrid() gives a grid its columns and rows.',
    values: {}, examples: [{ title: 'A JSON answer as a frame and a grid', values: {} }],
    mount: function (host, values, ctx) {
      const D = ctx.E.data_core, doc = host.ownerDocument;
      const json = { columns: ['ID', 'DESK', 'MTM', 'TRADE_DATE'], rows: ctx.data.trades(40).map((r, i) => [r.ID, r.DESK, r.MTM, '2026-10-' + String(1 + (i % 28)).padStart(2, '0')]) };
      const fr = D.fromJson(json), gg = fr.toGrid({ id: 'ID', formats: { MTM: 'amount0' } });
      const note = ctx.h(doc, 'p', { cls: 'gx-note', text: fr.length + ' rows, ' + fr.names.length + ' columns: ' + fr.fields().map((f) => f.name + ' ' + f.type).join(', ') });
      host.appendChild(note);
      const g = doc.createElement('drishti-grid');
      host.appendChild(g);
      g.options = { columns: gg.columns, rows: gg.rows, getRowId: gg.getRowId, title: 'From a frame', checkboxes: false };
      return { target: g, element: g, ready: Promise.resolve(), destroy: () => { g.grid.destroy(); g.remove(); note.remove(); } };
    },
    code: () => ({ js: "import { ArrowClient, fromJson } from '/elements/drishti-data-core/src/drishti_index.js';\n\nconst frame = await new ArrowClient({}).read({ url: '/api/v1/rows.arrow' });   // or fromJson(answer)\nconst { columns, rows, getRowId } = frame.toGrid({ id: 'ID' });" })
  }));

  demos.push({
    id: 'guarded-action', library: 'drishti-inputs-forms', kind: 'function', title: 'Guarded action', about: 'drishti_guarded-action.js', types: ['GuardedActionOptions', 'PreviewItem'],
    events: [], keys: [], sutra: () => null,
    summary: 'The careful way to change something that matters: a dialog shows what will happen and what each change blocks, takes the fields the action needs, asks for a reason, can ask for a typed word, expires, and hands the host one answer with the hash it gave. The host owns the words and the hook that applies it.',
    extra: [{ name: 'reason', control: { kind: 'select', values: ['required', 'optional', 'none'] }, desc: 'Whether a reason is asked.' },
      { name: 'typed', control: { kind: 'switch' }, desc: 'Ask the person to type APPLY before the main action.' },
      { name: 'expires', control: { kind: 'select', values: ['never', '5 minutes', 'already'] }, desc: 'When the preview stops being good.' },
      { name: 'secondary', control: { kind: 'switch' }, desc: 'A second named action (Reject).' }],
    values: { reason: 'required', typed: false, expires: 'never', secondary: true },
    examples: [{ title: 'A reason, then apply', values: {} }, { title: 'Typed word', values: { typed: true } }, { title: 'An expired preview', values: { expires: 'already' } }],
    mount: function (host, values, ctx) {
      const doc = host.ownerDocument, out = doc.createElement('p');
      const open = ctx.E.inputs_core.button(doc, { label: 'Review 2 changes…', onClick: () => {
        const at = values.expires === '5 minutes' ? Date.now() + 300000 : values.expires === 'already' ? Date.now() - 1000 : undefined;
        ctx.E.inputs_forms.guardedAction({
          title: 'Switch off 2 engines', intro: 'Each stops running everywhere at the next minute.',
          preview: [{ id: 'cva', text: 'Switch off the CVA engine', blocks: ['the nightly CVA run', 'the credit dashboard'], tone: 'warn' }, { id: 'esg', text: 'Switch off the ESG engine' }],
          form: { type: 'object', properties: { notify: { type: 'boolean', title: 'Tell the desk heads', default: true } } },
          reason: values.reason, typedConfirm: values.typed ? 'APPLY' : undefined, expiresAt: at, hash: 'sha256:9f2c…',
          actions: [{ id: 'apply', label: 'Apply' }].concat(values.secondary ? [{ id: 'reject', label: 'Reject', tone: 'bad' }] : []),
          run: (a) => { ctx.log('run', JSON.stringify({ action: a.action, reason: a.reason, hash: a.hash, values: a.values })); }
        }).then((r) => { out.textContent = r.ok ? 'Answered: ' + r.action + (r.reason ? ' (' + r.reason + ')' : '') : 'Walked away: ' + r.why; });
      } });
      host.append(open, out);
      return { target: host, element: open, ready: Promise.resolve(), destroy: () => { open.remove(); out.remove(); } };
    },
    code: () => ({ js: "const answer = await Drishti.elements.inputs_forms.guardedAction({\n  title: 'Switch off 2 engines',\n  preview: [{ id: 'cva', text: 'Switch off the CVA engine', blocks: ['the nightly CVA run'] }],\n  form: { type: 'object', properties: { notify: { type: 'boolean', title: 'Tell the desk heads' } } },\n  reason: 'required', typedConfirm: 'APPLY', expiresAt: preview.expiresAt, hash: preview.hash,\n  actions: [{ id: 'apply', label: 'Apply' }, { id: 'reject', label: 'Reject', tone: 'bad' }],\n  run: (a) => api.post('/switches', { ...a.values, reason: a.reason, hash: a.hash })   // the hash goes back unchanged\n});\nif (!answer.ok) { /* answer.why: 'cancelled' or 'expired' */ }", element: '<!-- any host element; the dialog is placed in the body -->' })
  });

  /** A synthetic change request: a limit raised on a desk, with the figure and the date to check. */
  function limitRequest(values) {
    const day = 86400000, at = values.deadline === 'passed' ? Date.now() - 3600000 : values.deadline === 'in 5 minutes' ? Date.now() + 300000 : undefined;
    return {
      subject: 'Raise the limit of the Rates desk', hash: 'sha256:9f2c61d0a47be83c5a1f0d2e7b94c6a83e51d7f0b2a4c96e8d13f57a0c2b9e44', deadline: at,
      payload: { desk: 'Rates', limit: { amount: 5000000, currency: 'USD' }, effective: '2026-12-02', owner: 'A. Rao', review: { cadence: 'monthly', next: '2027-01-02' }, note: 'Seasonal increase' },
      schema: { type: 'object', properties: { desk: { type: 'string', title: 'Desk' }, limit: { type: 'object', title: 'Limit', properties: { amount: { type: 'money', title: 'Amount' }, currency: { type: 'string', title: 'Currency' } } },
        effective: { type: 'string', title: 'Effective' }, owner: { type: 'string', title: 'Owner' }, note: { type: 'string', title: 'Note' } } },
      risky: ['limit.amount', 'effective', 'limit.hedge'],
      context: [{ label: 'Current limit', text: '3,500,000 USD' }, { label: 'Used today', text: '82%', tone: 'warn' }],
      approvals: [{ who: 'M. Chen', at: Date.now() - day, state: 'approved', reason: 'within appetite' }, { who: 'J. Smith', at: Date.now() - day / 2, state: 'void', reason: 'the amount changed' }]
    };
  }

  demos.push({
    id: 'approval', library: 'drishti-inputs-core', kind: 'function', title: 'Approval panel', about: 'drishti_approval.js', types: ['ApprovalOptions', 'ApprovalRequest', 'ApprovalEntry'], events: ['APPROVAL_EVENTS'], keys: [], sutra: () => null,
    summary: 'The page a person reads before deciding on a proposed change: the fields to check first (marked by the word, not only the colour), the whole request as a read-only tree, the hash in full with a Copy button, the earlier approvals (a void one struck through and said), a reason, and the decisions. The hash sent back is the hash shown. An edit is a form; the host re-hashes it, earlier approvals read void on screen, and another person must approve. A change under the person is caught (a stale answer asks for a reload). A part of drishti-inputs, loaded when a page draws it.',
    extra: [{ name: 'reason', control: { kind: 'select', values: ['required', 'optional', 'none'] }, desc: 'Whether a reason is asked.' },
      { name: 'deadline', control: { kind: 'select', values: ['none', 'in 5 minutes', 'passed'] }, desc: 'When the request stops being open.' },
      { name: 'stale', control: { kind: 'switch' }, desc: 'The host answers "this request changed" to the decision.' }],
    values: { reason: 'optional', deadline: 'none', stale: false },
    examples: [{ title: 'Optional reason', values: {} }, { title: 'A reason is required', values: { reason: 'required' } }, { title: 'Past its deadline', values: { deadline: 'passed' } }, { title: 'The request changed under the person', values: { stale: true } }],
    mount: function (host, values, ctx) {
      const doc = host.ownerDocument, el = doc.createElement('div');
      host.appendChild(el);
      let panel = null;
      const ready = ctx.E.kernel.load('drishti-inputs-approval').then((AP) => {
        panel = new AP.ApprovalPanel(el, { request: limitRequest(values), reason: values.reason, keys: true,
          decide: (d) => { ctx.log('decide', JSON.stringify({ decision: d.decision, hash: d.hash.slice(0, 14) + '…', reason: d.reason, amended: !!d.amended })); return values.stale ? Promise.reject(Object.assign(new Error('changed'), { stale: true })) : Promise.resolve(); },
          check: (amended) => Promise.resolve({ hash: 'sha256:' + Array.from(JSON.stringify(amended)).reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7).toString(16).padStart(8, '0') + '7d1e0c93b5a2468f' }) });
        return panel;
      });
      return { target: el, element: el, ready: ready.then(() => {}), destroy: () => { if (panel) { panel.destroy(); } el.remove(); } };
    },
    code: () => ({ js: "const AP = await Drishti.elements.kernel.load('drishti-inputs-approval');\nconst panel = new AP.ApprovalPanel(host, {\n  request: { subject, payload, schema, hash, risky: ['limit.amount'], approvals },\n  decide: ({ decision, hash, reason, amended }) => api.post('/decisions', { decision, hash, reason, amended }),   // the hash goes back unchanged\n  check: (amended) => api.post('/rehash', amended)                                                              // the server re-hashes an amendment\n});\npanel.on('decided', (d) => next());", element: '<!-- any host element; the panel fills it -->' })
  });
}(typeof window !== 'undefined' ? window : globalThis));
