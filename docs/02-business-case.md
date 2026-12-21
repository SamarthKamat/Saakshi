---
title: "Saakshi: the business case"
subtitle: "Why utilities and their vendors would pay for a witness on every field job"
doc_kicker: "EY Techathon 7.0 · Problem statement 2, AI for every worker: Field Task Reality Check"
---

# Summary

India is installing field equipment at a pace it has never attempted. 14.6 crore smart meters remain to be fitted under RDSS before March 2028, which works out to about 70 lakh a month. PM Surya Ghar has passed 50 lakh rooftop solar homes and is aiming for 1 crore. Every one of these jobs ends in a report that someone in an office approves without being able to see the site.

Saakshi makes that report checkable. Every value that matters needs two witnesses, such as the worker's voice and a photo read on the phone, before the job can close. Evidence is checked when it is captured, not days later. Conclusions the worker is not allowed to make go to the person who is.

The economics are simple. Saakshi costs **₹0.30 to ₹2.92 per job** to run, because parsing, rules, photo checks and photo reading happen on the phone. A single repeat visit costs a crew **at least ₹150** in wages and travel, and usually more. At its highest running cost, Saakshi pays for itself if it saves **one visit in 51 jobs**. We propose to charge per closed job and to prove the saving in a 20-crew pilot before any scale contract.

# The problem, and who pays for it

<!-- viz:tablecards icons=Truck,Buildings,SolarPanel,House cols=2 -->

| Who | What a bad field fact costs them |
| --- | --- |
| **Metering service providers (AMISPs) and installation vendors** | Repeat visits in wages and travel; rejected installations that delay milestone payments; penalties for missed service levels |
| **DISCOMs** | Back-office staff checking photos by eye; wrong final bills from misread old meters and the disputes that follow; theft accusations made without evidence; safety sign-offs given by people not authorised to give them |
| **Rooftop solar vendors and DISCOM inspectors** | Surveys redone because the roof area or the sanctioned load was wrong; promises of subsidy or a zero bill made to consumers by surveyors; structural claims nobody qualified has made |
| **Consumers** | Wrong bills, repeated appointments, and disputes they cannot win without evidence |

Today's tools do not close this gap. A digital form checks that a field is filled and in range, but it has one source per field, so it cannot see that the spoken 4521 contradicts the 4527 on the display. Photos are attached without checks, so a blurred, reused or old photo passes. And the form has no idea what the worker is allowed to conclude.

In our evaluation on 26 complete visits with one planted fault each, a well-built digital form with every validation rule of the task pack caught 12. Saakshi caught 26, with no false alarms on 5 clean visits.

<!-- viz:faults caption="One square per planted fault in the evaluation. The form catches what its rules can see in typed values; the rest need a second witness, a photo check or a sense of who may conclude what." -->

# The size of the opportunity

<!-- viz:progress caption="Where the two programmes stand, from the Ministry of Power and PIB figures in the table below." -->

| Programme | Figure | Status | Source |
| --- | --- | --- | --- |
| RDSS smart meters sanctioned | 20.33 crore | consumer, DT and feeder meters | Ministry of Power, Rajya Sabha, July 2026 |
| Installed by 30 June 2026 | 5.73 crore | about 28% | same |
| Still to install | **14.6 crore** | before the 31 March 2028 sunset | derived |
| Pace needed | **about 70 lakh a month** | 14.6 crore over 21 months | derived |
| PM Surya Ghar rooftop solar | 50.06 lakh homes | by 4 August 2026; 5.06 lakh in July alone | PIB, August 2026 |
| PM Surya Ghar target | 1 crore homes | | same |
| Field service first-time fix | 75 to 77% | about 1 job in 4 needs another visit; best in class 89 to 98% | IBM, PTC (vendor sources, directional) |

Each installed meter or rooftop system generates several field jobs over its life: the survey or replacement, inspections, fault visits, disconnections and reconnections, and periodic audits. Saakshi's task packs are data, so each new job type is a new pack, not a new product.

**Illustrative market, priced per closed job.** At a price of ₹5 per job, the remaining RDSS installations alone represent ₹73 crore (14.6 crore jobs). At ₹10 per job, the remaining 50 lakh PM Surya Ghar homes, each with a survey, an installation and an inspection, represent ₹15 crore. These are ceilings for the two programmes we built packs for, not forecasts; the larger and longer-lived market is the recurring operations and maintenance work on the installed base, and adjacent field audits (gas and water connections, telecom sites, insurance surveys) that use the same engine.

# What a bad fact costs

We count only what we can defend, and we label assumptions.

<!-- viz:iconlist icons=Truck,MagnifyingGlass,Receipt,Copy,Scales -->

1. **Repeat visits.** We use **₹150** per repeat visit for a two-person crew's time and travel. This is deliberately conservative; in the US, PTC puts a truck roll at US$200 to 300. Industry benchmarks say about 1 job in 4 is not finished on the first visit. Not every revisit is caused by bad evidence, but missing photos, unreadable displays, the wrong meter and a missing acknowledgement are exactly the causes Saakshi's exit gate blocks before the crew leaves.
2. **Back-office review.** A QA reviewer today opens every job's photos and compares them with the typed values. Saakshi's dossier arrives with values already checked against photos, and with conflicts, rejected evidence and escalations listed first. Review becomes exception handling.
3. **Billing disputes.** A misread final reading on the old meter becomes a wrong final bill, a complaint, a field verification and a correction. In the stress test the misread is caught on site, against the photo, in seconds.
4. **Leakage and fraud.** Reused photos, photos from earlier jobs and photos taken away from the site are the cheapest ways to claim work that was not done. Saakshi rejects the first two at capture and flags the third.
5. **Liability.** "Installation is safe" from a meter installer, "roof can carry the panels" from a surveyor, or "your bill will be zero" said to a consumer are statements the utility may have to answer for. Saakshi never records them as facts and routes them to the authority named in the task pack.

# What Saakshi costs to run

Parsing, rules, the quality gate and photo reading run on the phone at no marginal cost. The optional cloud pieces are priced at list rates (₹88 per US$):

<!-- viz:cost caption="The two ends of the range. With Claude Haiku 5.5 as the vision fallback instead of Claude Opus 5.5, the highest-cost setup falls to ₹1.34 a job." -->

| Item | ₹ per job | Basis |
| --- | ---: | --- |
| On-device engine | 0 | runs in the browser on the worker's phone |
| Cloud speech-to-text (optional) | 1.00 | ₹30 per audio hour, 2 minutes of speech per job |
| Cloud vision fallback (optional), Claude Opus 5.5 | 1.62 | for the 36% of photos the phone left unread in the robustness sweep; 6 photos per job |
| or Claude Haiku 5.5 | 0.04 | same volume |
| Photo storage for 7 years | 0.30 | |
| **Total** | **0.30 to 2.92** | lowest: on-device only; highest: cloud speech and Opus on every job |

Hosting the site and the fingerprint store is a small fixed cost that does not grow with photo volume, because photos are not uploaded to it.

# Value and break-even

**Break-even on revisits alone.** At ₹2.92 per job and ₹150 per revisit, Saakshi pays for itself if it prevents one repeat visit in 51 jobs, which is a 2 percentage point fall in the revisit rate. At the on-device cost of ₹0.30, one visit in 500 jobs is enough.

<!-- viz:iso -->

<!-- viz:breakeven caption="Saving per 1 lakh jobs at ₹150 a repeat visit. Where a bar passes a dashed line, the revisits avoided pay for that running cost; the ₹300 column of the table doubles every bar." -->

| Revisit rate falls by | Visits saved per 1 lakh jobs | Saving at ₹150 a visit | Saving at ₹300 a visit | Saakshi running cost per 1 lakh jobs |
| ---: | ---: | ---: | ---: | ---: |
| 1 point | 1,000 | ₹1.5 lakh | ₹3 lakh | ₹0.3 to ₹2.92 lakh |
| 2 points | 2,000 | ₹3 lakh | ₹6 lakh | ₹0.3 to ₹2.92 lakh |
| 5 points | 5,000 | ₹7.5 lakh | ₹15 lakh | ₹0.3 to ₹2.92 lakh |
| 10 points | 10,000 | ₹15 lakh | ₹30 lakh | ₹0.3 to ₹2.92 lakh |

The revisit saving is the easiest to measure, so it is the contract metric. Review time, avoided billing disputes and rejected fraud come on top and are measured in the pilot, but are not needed to justify it.

# Business model and pricing

<!-- viz:cards icons=HandCoins,Flask,ChartLineUp,Package,Cloud cols=3 -->

- **Price per closed job.** We propose ₹5 to ₹10 per closed job, set per programme, so the customer pays only for work that reached a dossier. At ₹10 and the highest running cost, the gross margin is about 70%; on-device only, about 97%.
- **Pilot at no charge.** One subdivision, 20 crews, about three months, with the revisit rate measured before and during.
- **Outcome-linked scale contract.** The per-job price applies once the pilot shows measured savings per job (repeat visits avoided plus review time saved) at least equal to the price. If the measured saving is smaller, the price steps down with it.
- **Task pack services.** Writing and validating packs for new job types, priced per pack, and training for the customer's own pack authors in Studio.
- **Deployment options.** Hosted by us, or run inside the utility's cloud for data residency; the engine is the same.

# Go to market

<!-- viz:iconlist icons=Truck,Buildings,SolarPanel,Handshake,ChartBar -->

1. **First customers: metering service providers and installation vendors.** They carry the cost of repeat visits and payment delays directly, and they decide which app their crews use.
2. **Then DISCOM quality and billing teams.** They receive the dossiers, so the reviewer desk and the work-order integration sell the second step.
3. **Then rooftop solar vendors and DISCOM inspection teams** under PM Surya Ghar, with the survey pack that already exists.
4. **Channel.** Utility system integrators and advisory firms that already run smart metering programme management offices, where a per-job verification layer fits into existing governance.
5. **Proof that travels.** Every pilot reports the same four numbers: repeat-visit rate, report rejection rate, review time per job, and wrong values found in an independent audit sample.

# Competition and why Saakshi wins

<!-- viz:matrix replace=table -->

| Alternative | What it does | What it misses |
| --- | --- | --- |
| Paper or spreadsheet job cards | Values written after the fact | No evidence, no checks |
| Digital forms with photo attachments | Required fields, ranges, rules on typed values | One source per field; photos unchecked; no idea of authority |
| Voice form-fillers | Speech into the focused field | Same single source; on our unseen set they understood 40% of utterances exactly and stored 13 wrong values silently |
| Back-office photo audit, manual or AI after upload | Finds problems days later | The crew has already left; the fix is a revisit |

Saakshi's advantages compound:

<!-- viz:iconlist icons=Clock,Gavel,DeviceMobile,Hash,Stack -->

- **Verification at capture, not after.** The cheapest moment to fix a fact is while the worker is still standing at the meter.
- **Authority built in.** Protected conclusions per job type are part of each task pack, which is what a utility's legal and safety teams want to see.
- **Runs on the phone.** Low marginal cost, works on weak networks, and keeps consumer data off our servers.
- **Evidence an auditor can trust.** A hash-chained, replayable log; the same events always give the same dossier.
- **A growing pack library.** Each job type written for one customer is reusable by the next.

# Risks and how we handle them

| Risk | Mitigation |
| --- | --- |
| Speech recognition fails on real accents and noise | Saakshi already asks again below the noise floor and reads back below 0.75 confidence; values that matter need a photo too. The pilot picks the recogniser on field audio before scale. |
| Crews see it as surveillance | It speaks their language, saves them return trips, and lets them escalate instead of guessing. Pilot crews help write the prompts. |
| Phones too old or cameras too poor | The reader never guesses; unread photos fall back to reading aloud with a read-back. A cloud reader is an option per customer. |
| Integration with work-order and billing systems takes time | Dossiers are JSON with a stable schema; the pilot runs alongside existing systems before any integration. |
| Personal data of consumers | Processing on the device, fingerprints only on the server, retention set by the utility: designed around the data minimisation principle of the Digital Personal Data Protection Act, 2023. |

# Impact beyond the balance sheet

<!-- viz:impact replace=para -->

Fewer wrong bills for consumers. Fewer theft accusations without evidence. Safety and structural decisions made by the engineers who are accountable for them. And workers who can do the whole job in the language they speak, including those who are slower at typing.

# Sources

| Claim | Source |
| --- | --- |
| RDSS smart meters: 20.33 crore sanctioned, 5.73 crore installed by 30 June 2026, sunset 31 March 2028 | Ministry of Power, reply to Rajya Sabha unstarred question 943 (July 2026), powermin.gov.in |
| PM Surya Ghar: 50.06 lakh homes by 4 August 2026, 5.06 lakh in July, target 1 crore | Press Information Bureau release, 4 August 2026, pib.gov.in |
| First-time fix rate 75 to 77% (best in class 89 to 98%) | IBM, "What is first-time fix rate"; PTC, "What is first-time fix rate". Vendor sources: treat as directional. |
| US$200 to 300 per truck roll; 1.6 extra dispatches per unresolved call | PTC, same article |
| Saakshi's own numbers (faults caught, speech accuracy, cost per job) | Saakshi evaluation report, generated by `npm run eval` |
| ₹150 per repeat visit | Our conservative assumption for a two-person crew's time and local travel |
