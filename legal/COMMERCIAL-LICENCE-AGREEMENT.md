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
# Drishti Elements commercial licence agreement

> **DRAFT — for review by counsel before use.** This text is a working draft prepared for legal review. It is not legal advice, it is not an
> offer, and it grants nothing until counsel has reviewed it and it is signed by both parties. Square brackets mark terms still to be decided.

This agreement is made between **[LICENSOR LEGAL NAME]**, of [ADDRESS] ("Licensor"), and the company named in the Order Form ("Customer"), as of the
effective date in the Order Form.

## 1. Definitions

- **Software**: the Drishti Elements libraries, style sheets, themes, tools, type declarations, documentation and gallery, in the versions released
  by Licensor during the Term, in source and object form, excluding Third-Party Components.
- **Third-Party Components**: the software and data listed in `vendor/VENDOR.md` and `THIRD-PARTY-NOTICES.txt` of a release, each under its own licence.
- **Customer Application**: an application developed by or for Customer that adds substantial functionality of its own to the Software and is used
  by Customer's personnel or offered by Customer to its own clients.
- **Developer**: an individual employee or contractor of Customer who writes, builds or tests code that uses the Software.
- **Order Form**: the document signed by both parties that names Customer, the number of Developers, the deployment scope, the fees and the Term.
- **Release**: a version of the Software published by Licensor with its own version number; a released version is never changed.

## 2. Licence

2.1 Subject to this agreement and payment of the fees, Licensor grants Customer, for the Term, a non-exclusive, non-transferable, non-sublicensable
licence to:

  (a) install and use the Software for developing, building, testing and running Customer Applications, by the number of Developers in the Order Form;

  (b) deploy the Software, in object or source form, as part of Customer Applications, on systems Customer operates or has operated for it, within
  the deployment scope in the Order Form;

  (c) make Customer Applications that contain the Software available to Customer's personnel and, where the Order Form allows, to Customer's own
  clients, who may use it only through the Customer Application;

  (d) modify the Software for use inside Customer Applications, and make a reasonable number of copies for backup and disaster recovery.

2.2 Contractors of Customer may exercise these rights on Customer's behalf; Customer is responsible for them.

## 3. Restrictions

Customer shall not, and shall not allow anyone to:

  (a) distribute, sell, lease or sublicense the Software on its own, or as a library, toolkit, component set or development product whose main value
  is the Software;

  (b) offer the Software to third parties for building their own applications;

  (c) remove or alter copyright, licence or notice texts, including `THIRD-PARTY-NOTICES.txt`;

  (d) use the Software beyond the number of Developers or the deployment scope in the Order Form;

  (e) use the Licensor's names or marks except to say truthfully that a Customer Application uses Drishti Elements.

That the source of the Software can be read in a public repository grants no right beyond this agreement.

## 4. Fees and payment

Customer pays the fees in the Order Form, [annually in advance], within [30] days of invoice. Fees exclude taxes, which Customer pays except taxes on
Licensor's income. [Late payment interest, price changes on renewal: to be decided.]

## 5. Releases, support and the upgrade promise

5.1 During the Term Customer may use every Release Licensor publishes. Licensor's versioning, deprecation and support rules are those of
`docs/POLICY.md` of the Release Customer uses (at the time of drafting: at most one major release a year, a deprecated name keeps working with a
warning for at least two minor releases, and the previous major receives fixes for twelve months after the next one).

5.2 Support: [channel, hours, response targets per severity]. Security problems are handled as `SECURITY.md` describes.

5.3 Licensor may change the Software in later Releases. Customer is not obliged to upgrade.

## 6. Third-Party Components

Third-Party Components are licensed to Customer by their own licences, not by this agreement. Nothing in this agreement limits any right those
licences grant. Each Release lists them, with their licences, in `vendor/VENDOR.md`, `THIRD-PARTY-NOTICES.txt` and the bill of materials
`drishti-elements.cdx.json`. A Customer Application that contains the Software ships `THIRD-PARTY-NOTICES.txt` with it.

## 7. Ownership and feedback

7.1 Licensor and its licensors own the Software and all rights in it. Customer owns Customer Applications, excluding the Software inside them.

7.2 Customer may give suggestions. Licensor may use them without obligation. Licensor does not accept code contributions under this agreement.

## 8. Confidentiality

Each party keeps confidential the other party's non-public information disclosed under this agreement, uses it only for this agreement and protects
it with reasonable care, for [three] years after disclosure. The terms of the Order Form are confidential. The Software's public source is not
confidential information of Licensor; non-public material Licensor provides (support answers, unreleased builds) is.

## 9. Data

The Software runs in Customer's systems and in its users' browsers. It sends no data to Licensor and contains no telemetry. Licensor receives
Customer data only if Customer sends it in a support case. [Data-processing terms, if needed: to be decided.]

## 10. Warranty

10.1 Licensor warrants for [90] days from delivery of each Release that it performs materially as its documentation describes. Customer's remedy for
a breach is that Licensor uses reasonable efforts to correct it or, failing that, refunds the fees paid for the period in which the breach was not
corrected, and either party may end this agreement.

10.2 EXCEPT AS SAID IN 10.1, THE SOFTWARE IS PROVIDED "AS IS". LICENSOR DISCLAIMS ALL OTHER WARRANTIES, EXPRESS OR IMPLIED, INCLUDING
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NON-INFRINGEMENT, TO THE EXTENT THE LAW ALLOWS. The Software draws figures supplied to it;
it does not compute, price or verify them, and Customer remains responsible for the figures its applications show.

## 11. Indemnity

11.1 Licensor will defend Customer against a third-party claim that the Software, as delivered by Licensor and used under this agreement, infringes
that party's copyright, trade mark or [patent] in [jurisdictions], and pay the damages finally awarded or agreed in settlement, if Customer tells
Licensor promptly, lets Licensor control the defence and helps reasonably.

11.2 Licensor has no obligation for claims arising from Third-Party Components, Customer's changes, combinations with things Licensor did not supply,
or use of a Release after Licensor offered a non-infringing one.

11.3 If a claim is made or likely, Licensor may obtain the right for Customer to continue, change the Software so it no longer infringes, or end the
licence of the affected part and refund the unused prepaid fees. This section states Licensor's entire liability for infringement.

## 12. Limitation of liability

NEITHER PARTY IS LIABLE FOR INDIRECT, INCIDENTAL, SPECIAL OR CONSEQUENTIAL DAMAGES, OR FOR LOST PROFITS, REVENUE OR DATA. EACH PARTY'S TOTAL
LIABILITY IS LIMITED TO THE FEES PAID OR PAYABLE IN THE [12] MONTHS BEFORE THE CLAIM. These limits do not apply to [breach of section 3, breach of
confidentiality, the indemnity in section 11, or liability that cannot be limited by law]. [Counsel to confirm the carve-outs.]

## 13. Term and termination

13.1 The Term is in the Order Form and renews for further periods of [one year] unless either party gives [60] days' notice.

13.2 Either party may end this agreement if the other materially breaches it and does not cure the breach within [30] days of notice.

13.3 When this agreement ends, Customer stops developing with the Software. [Customer may keep running the Customer Applications deployed before the
end, with the last Release it received, under sections 2.1(b) and (c): a perpetual right for deployed applications — to be decided.]

13.4 Sections 3, 6, 7, 8, 10.2, 12, 13.3, 13.4 and 15 survive.

## 14. Verification

Once a year, on [30] days' notice, Customer confirms in writing the number of Developers and the deployments. [An audit right beyond that: to be decided.]

## 15. General

- **Export**: each party complies with the export-control and sanctions laws that apply to it.
- **Assignment**: neither party may assign this agreement without the other's consent, except to a successor of its whole business.
- **Governing law and venue**: [JURISDICTION]; the courts of [PLACE].
- **Entire agreement**: this agreement and the Order Form are the whole agreement; changes must be in writing and signed by both. Customer's
  purchase-order terms do not apply.
- **Notices**: in writing to the addresses in the Order Form.
- **Force majeure, severability, waiver, independent contractors, counterparts**: [standard clauses to be added by counsel].

## Schedule: Order Form

| Item | Value |
|---|---|
| Customer | [legal name, address, notice address] |
| Effective date and Term | [date]; [one year] |
| Developers | [number] |
| Deployment scope | [internal use only / internal and Customer's clients; environments; regions] |
| Support | [level] |
| Fees | [amount, currency, invoicing] |
| Signatures | Licensor: [name, title, date] · Customer: [name, title, date] |
