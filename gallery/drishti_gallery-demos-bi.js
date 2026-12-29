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
/* The gallery's demo of the decomposition tree. A stand-in server answers each split with fixed figures, as a real pivot engine would: the box's
   own figure, the Σ of the parts, and the diversification (never worked out by the element). */
(function (root) {
  'use strict';
  const NS = (root.Drishti = root.Drishti || {});
  const GAL = (NS.gallery = NS.gallery || {});
  const demos = (GAL.demos = GAL.demos || []);

  const SPLITS = [{ field: 'desk', label: 'Desk' }, { field: 'region', label: 'Region' }, { field: 'risk', label: 'Risk class' }];
  function standIn() {
  const figures = {
    '': [29.6, { Rates: 13.4, Commodities: 8.9, Equities: 8.1, Credit: 7.6, FX: 7.2 }],
    Rates: [13.4, { Americas: 6.7, APAC: 6.2, EMEA: 6.0 }],
    Commodities: [8.9, { Americas: 5.0, APAC: 3.4, EMEA: 3.2 }]
  };
  return function load({ split, path }) {
    const key = path.map((p) => p.value).join('/');
    const node = figures[key] || figures[path[path.length - 1]?.value] || [1.5, { One: 1.0, Two: 0.8 }];
    const kids = split ? Object.entries(node[1]) : [];
    const sum = kids.reduce((a, k) => a + k[1], 0);
    return Promise.resolve({ node: { value: node[0] * 1e6 }, additive: false, unit: 'money', componentLabel: 'Component',
      children: kids.map(([label, v]) => ({ label, member: label, value: v * 1e6, component: v * 1e6 * node[0] / sum, others: false })),
      sumStandalone: kids.length ? sum * 1e6 : undefined, diversification: kids.length ? (sum - node[0]) * 1e6 : undefined });
  };
  }
  GAL.dataset('decomposition-load', { as: 'load', words: 'a stand-in for your server\'s figure of a slice: ({split, path}) => Promise', make: () => standIn() });
  GAL.dataset('decomposition-splits', { as: 'splits', words: 'the dimensions a reader may split by', make: () => SPLITS });

  demos.push({ id: 'decomposition', library: 'drishti-tree-decomposition', title: 'Decomposition tree', about: 'drishti_decomposition.js', types: ['DecompositionOptions'], events: [], keys: [],
    summary: 'One measure split level by level, the dimension chosen by the reader at each column head. Every box is the server\'s figure for that slice; a measure that does not add shows the sum of the parts less the diversification.',
    examples: [{ id: 'decomposition-var', title: '99% VaR, by desk then region', words: 'load answers each split; the tree never adds figures up.', height: 380, data: ['decomposition-load', 'decomposition-splits'], component: 'drishti-tree-decomposition#Decomposition',
      create: function (host, data) {
        const box = host.appendChild(document.createElement('div'));
        box.style.height = '360px';
        let made = null;
        let gone = false;
        const ready = Drishti.elements.load('drishti-tree-decomposition').then(() => {
          if (!gone) { made = new Drishti.elements.tree_decomposition.Decomposition(box, { title: '99% VaR', splits: data.splits, load: data.load }); }
        });
        return { ready, destroy: () => { gone = true; if (made) { made.dispose(); } box.remove(); } };
      } }] });
}(typeof window !== 'undefined' ? window : null));
