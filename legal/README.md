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
# Licence terms: drafts and review notes

> **DRAFT — for review by counsel before use.** Nothing in this folder is legal advice, and nothing here is offered to anyone. Until counsel has
> reviewed and the copyright holder has approved these texts, the only terms that apply to this repository are those of [LICENSE](../LICENSE): no
> licence is granted except by a separate written agreement signed by the copyright holder.

## Questions for counsel (complete list)

These come from the engineering reviews made for Elements 5.0.0. Each is a question, not a conclusion.

1. **Shared API names.** About twenty-five option, method and event names of the grid are spelled the same as in other table libraries; they sit
   inside an interface of about 150 names with its own structure and its own text. Is keeping them acceptable in the jurisdictions of the first
   customers (the United States and Canada first, then the European Union), and where is the general line for API names?
2. **Earlier spellings.** Twenty-two grid names were renamed in 5.0.0; the earlier spellings keep working, with a warning, until 6.0.0 (the upgrade
   promise of `docs/POLICY.md`). Is that window acceptable, or should it be shorter?
3. **Outside wording check.** Should an independent person, who does not write Elements documentation, run a mechanical overlap test between the
   Elements documents and other products' public documents, reporting only Elements file and line? Do those sites' terms allow automated copying
   of their pages for that purpose?
4. **Public history.** Released tags, release zips and the public git history still carry a compatibility adapter that was removed in 5.0.0 and the
   other product's name it used. Leave them as they are, or make the repository private?
5. **Comparative documents elsewhere.** Documents in other Drishti repositories compare Drishti with named third-party products. Are comparative
   statements of that kind, and their trade-mark notices, acceptable, or should they be removed?
6. **Private internal use of the removed adapter.** If the copyright holder's own applications still need the removed adapter while they move to the
   grid's own options, may it be kept in a private repository that is never released or vendored?
7. **The commercial agreement** ([COMMERCIAL-LICENCE-AGREEMENT.md](COMMERCIAL-LICENCE-AGREEMENT.md)): the contracting party (an individual today; a
   company later?), governing law and venue, the warranty period, the liability cap, the IP indemnity and its limits, audit rights, the
   redistribution right for object code inside a customer's own application, and the treatment of source that is publicly visible but not licensed.
8. **The evaluation licence** ([EVALUATION-LICENCE.md](EVALUATION-LICENCE.md)): whether a click-through or signed form is needed, the length, the
   ban on production use, and how feedback is handled.
9. **Third-party components.** The release ships components under Apache-2.0, MIT, BSD-2-Clause and BSD-3-Clause and public-domain map data, with
   `THIRD-PARTY-NOTICES.txt` and a bill of materials (`drishti-elements.cdx.json`). Do the drafts pass those terms through correctly
   (section 6 of the agreement), and is the notice file enough for a customer that redistributes?
10. **Export control and sanctions.** Elements contains no cryptography of its own; is a general export clause enough?
11. **Personal data.** Elements runs in the customer's pages and sends nothing to the copyright holder. Is a statement to that effect enough, or is
    a data-processing schedule needed for support cases?

## What the drafts contain

| File | What it is |
|---|---|
| [COMMERCIAL-LICENCE-AGREEMENT.md](COMMERCIAL-LICENCE-AGREEMENT.md) | A per-company licence: use inside the company, development seats, deployment inside the company's own applications, support and updates by the upgrade promise, fees in an order form. No open-source licence, no key check, no right to contribute. |
| [EVALUATION-LICENCE.md](EVALUATION-LICENCE.md) | A short, free, time-limited licence to try Elements on non-production systems. |

The model behind them (recorded in the engineering review): a commercial licence per company plus a short evaluation licence; the source stays
visible; no open-core split; no licence-key check. Square brackets mark what the copyright holder and counsel must fill in or decide.

## Not in this folder

- The terms that apply today: [LICENSE](../LICENSE).
- How versions, deprecation and support work: [docs/POLICY.md](../docs/POLICY.md); how security problems are handled: [SECURITY.md](../SECURITY.md).
- The third-party components and their licences: [vendor/VENDOR.md](../vendor/VENDOR.md).

These drafts are not published on the docs site and are not part of the release tree.
