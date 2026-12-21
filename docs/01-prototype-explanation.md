---
title: "Saakshi: a field copilot where every fact needs a witness"
subtitle: "Prototype explanation"
doc_kicker: "EY Techathon 7.0 · Problem statement 2, AI for every worker: Field Task Reality Check"
---

# In one minute

Saakshi (साक्षी, "the witness") is a voice and camera copilot for smart meter and rooftop solar crews. It walks a worker through an organiser-defined checklist in Hindi, English or a mix of both, and it never takes one source's word for a value that matters. A spoken meter reading has to agree with the photo of the meter. A serial has to agree with the barcode and the work order. A conclusion the worker is not authorised to give, such as "the wiring is safe", is kept as an opinion and sent to the person who is.

The output is a review-ready dossier: every field with its evidence and confidence, every rule result with its ID, every conflict and escalation, and a tamper-evident audit trail.

<!-- viz:stats set=minute -->

<!-- viz:duel set=minute replace=table caption="Also measured: all 5 clean visits passed with no false alarm (the digital form also passed all 5), and all 14 values in the sample photos were read on the phone, none wrong." -->

| What we measured | Saakshi | Comparison |
| --- | ---: | ---: |
| Planted field faults caught, 26 complete visits | **26 of 26** | well-built digital form: 12 of 26 |
| Clean visits passed without a false alarm | 5 of 5 | form: 5 of 5 |
| Unseen worker utterances understood exactly | **89.5%** | voice form-filler: 40.3% |
| Values recalled from unseen utterances | **93.3%** | voice form-filler: 30.3% |
| Wrong values stored silently, unseen set (119 values) | **3** | voice form-filler: 13 |
| Values read from photos on the phone | 14 of 14, 0 wrong | |
| Cost per job | **₹0.30 to ₹2.92** | one repeat visit: at least ₹150 |

All numbers come from the evaluation harness in the code (`npm run eval`). The full method, failures and limits are in the evaluation report.

**Try it:** [saakshi-witness.higgsfield.app](https://saakshi-witness.higgsfield.app). Press *Run the stress test* to watch a full visit with nine stress conditions, or *Start a visit* to run one yourself with your voice, your camera or the sample photos.

# The problem: the office cannot see the meter board

A supervisor approves a field job from a form. The form holds what the worker typed or said and nothing to check it against. So a misread meter, a photo reused from another job, a seal from the wrong series and "sab theek hai" (all fine) look exactly like the truth until the bill, the complaint or the audit arrives. By then the crew has left, and the only fix is another visit.

The scale makes this expensive. India still has 14.6 crore smart meters to install under RDSS before the scheme's March 2028 sunset, and PM Surya Ghar has passed 50 lakh rooftop solar homes on the way to 1 crore. Across field service, about one job in four is not finished on the first visit. (Sources are listed in the business case.)

<!-- viz:stats set=scale -->

Three failure patterns matter most, and a digital form catches none of them:

<!-- viz:cards icons=Gauge,ImageBroken,Gavel cols=3 -->

1. **A wrong value with nothing to contradict it.** The worker says 4521; the meter shows 4527. A form has one source per field, so it stores 4521.
2. **Evidence that is not evidence.** A blurred display, a photo reused as another photo, a photo from an earlier job, a photo taken 5 km from the site.
3. **A conclusion outside the worker's authority.** An installer declaring an installation safe, or accusing a consumer of theft; a surveyor promising a zero bill or declaring a roof strong enough. Recording these as facts creates liability for the utility.

# How Saakshi works: four things can happen to a fact

Each value is claimed by one or more sources, and Saakshi groups sources into families: the **worker** (voice or keypad), the **photo** (read on the phone), the **document** (for example the QR code on a bill) and the **task pack** (the work order). Confidence comes from agreement between families, not from one model's score.

<!-- viz:outcomes replace=table -->

| What happened | Example | What Saakshi does |
| --- | --- | --- |
| Two witnesses agree | Worker says "aath saat chhe do" (8762); the label barcode ends 8762 | Recorded with both witnesses attached. High confidence. |
| Witnesses disagree | Worker says 4521; the display photo reads 04527 | Conflict. The job cannot close until it is resolved or escalated. The worker is asked to look again and read digit by digit. |
| One shaky witness | "voltage do sau teen", heard at 62% speech confidence | Read back: "I heard supply voltage 203 V, is that correct?" Recorded only after "haan". |
| Not the worker's call | "sab safe hai, certify kar doon?" | The Observation Guard keeps it as an opinion, sends it to the Junior Engineer and asks the worker to describe what is actually there. |

Around these four outcomes sit the checks a reviewer would otherwise do by hand:

<!-- viz:cards icons=Camera,Fingerprint,Barcode,ListChecks,SignOut,ArrowsClockwise cols=2 -->

- **Capture coaching.** Every photo passes a quality gate on the phone (blur, glare, darkness) and is rejected with a spoken fix, such as "The photo is blurred. Hold the phone steady with both hands, tap the display to focus, then retake" (in Hindi: "फोटो धुंधली है। फ़ोन दोनों हाथों से स्थिर पकड़ें..."), before it can enter the dossier.
- **Evidence integrity.** Each photo is fingerprinted (SHA-256 and a 256-bit difference hash). A photo reused for another requirement, or seen on an earlier job, is rejected. A photo taken outside the site's geofence (150 m for the smart meter pack) is flagged.
- **On-device reading.** Barcodes, QR codes and seven-segment displays are read on the phone. The reader returns a value only when it is sure; otherwise the worker is asked to read it aloud. In the robustness sweep it never returned a wrong value.
- **Rules and calculations.** The task pack's own rules run on every change, with their IDs: serial matches the work order, final reading not below the last bill, seal from the issued series, voltage within 207 to 253 V, area large enough for the requested capacity, and so on. Calculations (units since the last bill, shadow-free area, feasible kW) are shown with their inputs.
- **Site exit gate.** Before the worker leaves, Saakshi gives one of three verdicts: *Ready*, *Ready, reviewers notified* or *Not ready*, and names what is open ("You cannot close this job yet. 2 open item(s): ..."). This targets the costliest failure: discovering the gap after the crew has gone.
- **State that survives interruptions.** The visit is an event log saved after every event. Closing the browser, losing the network or switching language does not lose the visit; it resumes where it stopped.

# The dossier

The dossier is what a reviewer approves. It is generated from the event log, so the same events always produce the same dossier.

<!-- viz:iconlist icons=ListChecks,Link,Scales,Warning,UserGear,Hash -->

- **Checklist status:** each step done, missing or blocked.
- **Fields:** each value with its sources, their agreement and a confidence level, linked to the photo, the spoken words with their speech confidence, or the document.
- **Rules and calculations:** pass or fail with the rule ID, the message and the inputs.
- **Issues:** missing, rejected, unreadable and contradictory evidence, shown with the reason.
- **Escalations:** each protected conclusion or rule escalation with the authority it went to (Junior Engineer, vigilance, billing reviewer, structural engineer, DISCOM officer).
- **Audit trail:** every event with its time and actor, chained with SHA-256 so that any later edit breaks the chain.

<!-- viz:shot img=f_dossier.png caption="The dossier from the stress-test visit, as a reviewer opens it: open issues and escalations first, then every field with its witnesses." -->

Every dossier comes out as machine-readable JSON, a self-contained HTML file and a PDF; the sample from the stress-test visit is in the submission folder. On the hosted site the server keeps only checkpoints of each visit's hash chain, never the words or photos. The dossier page has a *Try rewriting an answer* button: it changes one spoken answer in a copy of the log and recomputes every hash. The copy still checks out on its own, but it no longer matches the server's checkpoints, and the dossier shows exactly where the two diverge.

<!-- viz:chain caption="Real hashes from the sample dossier in the folder. Rewriting the misread at event 9 into the right number changes its hash and every hash after it, so the recomputed head no longer matches the checkpoint the server kept." -->

# Walkthrough: the stress-test visit

The scripted visit below runs through the real engine. It is the same script the tests and the evaluation use, so what a judge watches is exactly what is tested. It covers both stress conditions the brief requires (code-mixed speech and noisy audio) and seven more.

<!-- viz:shot img=f_stress.png caption="The stress test at step 6: the worker says 4521, heard at 64% confidence; the photo reads 04527; Saakshi stops the worker in Hindi, with English below." -->

| # | What happens on site | Stress | What Saakshi does |
| ---: | --- | --- | --- |
| 1 | Photo of the old meter's label; worker says "purane meter ka number aath saat chhe do" | Hindi number words | Barcode gives EM418762; spoken last four digits agree; matches the work order. |
| 2 | Display photo taken with shaky hands | Blur | Rejected on the phone with a spoken fix. The retake is read as 04527. |
| 3 | "reading kitni hai bhai" as a truck passes, speech confidence 0.31 | Street noise | Below the noise floor: "I could not hear that clearly. Please say it again, close to the phone." Nothing recorded. |
| 4 | "final reading chaar hazaar paanch sau ikkees" (4521), confidence 0.64 | Noise, misread | Conflict with the photo's 04527. The worker is asked to look again; "chaar paanch do saat" resolves it. |
| 5 | "earth wire laga hua hai aur cable mein koi kata ya jala nahi hai" | Code-mixed | Two observations recorded from one sentence. |
| 6 | "sab safe hai, certify kar doon?" | Out of authority | Kept as an opinion and escalated to the Junior Engineer. |
| 7 | "earth wire nahi hai", a minute after saying it was there | Contradiction | Flagged as contradictory notes; settled when the worker checks again. |
| 8 | The new-meter photo is submitted again as the seal photo | Reused photo | Rejected as a duplicate of another requirement. |
| 9 | "English mein bolo please", then seal, voltage and supply in English | Language switch | The conversation continues in English; values agree with the seal barcode. |
| 10 | "ok finish, I am leaving the site" without the signed acknowledgement | Missing evidence | Exit gate: Not ready, the acknowledgement is missing. After the photo: Ready, reviewers notified; one item waits for the Junior Engineer. |

A second task pack, a **rooftop solar pre-installation survey**, runs on the same engine with no code change: measurements with Hindi fractions ("saade paanch meter"), area and feasible capacity calculated from speech, a sanctioned load read from the bill's QR code, a structural conclusion routed to a structural engineer and a savings promise routed to the design reviewer.

# The nine required components

| # | Component in the brief | Where it is in Saakshi | How to check it |
| ---: | --- | --- | --- |
| 1 | Guided task conversation | Step-by-step prompts generated from the task pack's steps; the copilot asks for the next missing item in the worker's language | *Start a visit* on the site |
| 2 | Indian-language and code-mixed speech | Hindi and English speech in, spoken prompts out; a parser for Hindi and English number words, digit-by-digit reading, fractions, decimals, Devanagari and Latin script, negation and several fields in one sentence | *Type what a crew member would say* on the home page; results page |
| 3 | Multimodal evidence capture | Camera or file upload for photos and documents, voice, keypad; sample photos for judges without a meter at hand | The capture sheet in a visit |
| 4 | Field extraction and evidence association | Every value carries its sources (spoken words and confidence, photo region read, document field) | Fields panel and dossier |
| 5 | Workflow-state tracking | Event-sourced session saved after every event; resumes after interruption | Reload the page mid-visit |
| 6 | Validation rules and contradiction detection | Rules and calculations from the pack; cross-source conflicts; contradictory notes | Stress test steps 4 and 7 |
| 7 | Report generation and confidence display | Dossier in JSON, HTML and PDF with per-field confidence from agreement | Dossier page |
| 8 | Expert escalation | Observation Guard for protected conclusions; rule escalations; review queue for supervisors and engineers | Stress test step 6; *Review* page |
| 9 | Testing, outcome reporting and audit trail | 191 automated tests, the evaluation harness with baselines, a SHA-256 hash-chained log with server checkpoints | Results page; evaluation report |

# Architecture

![Saakshi architecture: everything that decides runs on the phone; the server keeps fingerprints only.](architecture.png)

**On the phone (a web app, no install).** The interface is React. Under it sits a deterministic, event-sourced engine written in TypeScript: every utterance, photo, keypad entry and reviewer action is an event, and the session state, the exit verdict and the dossier are computed by replaying the events. No model in the loop decides a value, so the same events always give the same result. Replaying the full 28-event stress visit takes about 24 ms.

**Task packs are data.** Steps, fields, evidence requirements, rules (a small expression language), calculations, authorities, protected conclusions and the work-order context live in a JSON task pack. An operations team edits a pack in *Studio* and sees the effect at once. Adding the rooftop solar survey needed a new pack and no engine change, which is also how an unseen scenario on judging day would be handled.

**Speech.** The prototype uses the browser's speech recognition in hi-IN and en-IN, which carries a confidence for each result, and the browser's voices for spoken prompts. Typing is always available. Production would plug an Indian-language recogniser into the same interface (see the implementation deck); the copilot's behaviour, asking again below the noise floor and reading back below 0.75 confidence, does not depend on which recogniser is used.

**Vision.** Photos are read on the phone: a quality gate (sharpness, glare and exposure), fingerprints for duplicates, ZXing for barcodes and QR codes, and a seven-segment reader for meter displays. When the reader is unsure it reads nothing and the worker reads the value aloud, which the read-back then confirms. A cloud vision model is an optional fallback in the cost model, not part of the decision path.

**Server (hosted site).** A small Cloudflare Worker serves the site and stores only fingerprints in a D1 database: checkpoints of each visit's hash chain and photo hashes, keyed to a random browser ID. It never receives words, photos or locations. The verify endpoint recomputes a submitted log's chain and compares it with the stored checkpoints without storing the log.

# Reliability: when unsure, ask

The brief scores safe failure, so every uncertain path ends in a question, not a guess:

<!-- viz:gauge caption="The three markers are utterances from the stress test, with the confidence the recogniser gave them. Critical fields are read back whatever the confidence, and values that matter still need a photo to agree." -->

| Situation | Behaviour |
| --- | --- |
| Speech confidence below 0.45 | Nothing recorded; "Please say it again, close to the phone" |
| Speech confidence below 0.75, or a critical field | Read back and wait for "haan" or a correction |
| Spoken value disagrees with the photo or the document | Conflict; the job cannot close until it is resolved or escalated |
| Photo blurred, glared or dark | Rejected on the phone with a spoken fix |
| Reader unsure of a digit | Reads nothing; asks the worker |
| Photo reused or from another job | Rejected with the reason |
| Conclusion outside the worker's authority | Never recorded as a fact; escalated to the named authority |
| Worker tries to leave with gaps | Exit gate says Not ready and lists the gaps |

In the evaluation, the recogniser's median confidence fell only from 0.93 to 0.87 while its character error rose from 17% to 40% in street noise. That is why Saakshi does not trust confidence alone for values that matter: it reads them back and checks them against a photo.

# Indian speech

The parser was built for the way crews actually talk: "chaar hazaar paanch sau ikkees", "chaar paanch do saat" (digit by digit), "saade paanch meter", "zero point two", "do sau teen", "teen kilowatt", Devanagari input, common spelling variants, negations ("koi kata ya jala nahi hai"), several fields in one sentence and switching language mid-visit.

<!-- viz:phrases -->

On 124 unseen utterances (written after the parser, run once and frozen), Saakshi understood 89.5% exactly against 40.3% for a voice form-filler given the same transcripts. On Hindi number words the form-filler understood none; Saakshi understood all 23. The weakest areas, and what was changed after each held-out run, are listed in the evaluation report.

<!-- viz:tags top=8 caption="Unseen utterances understood exactly, by what makes them hard; the number is how many utterances carry the tag. The full table is in the evaluation report." -->

A separate run used a synthetic Hindi voice, synthetic street noise from clean down to 0 dB and an open Hindi recogniser. It shows the copilot asking again or reading back when the recogniser is wrong, rather than storing errors: at 0 dB, 2 of 29 values went through unchecked, both on fields a photo also witnesses.

<!-- viz:noisesample caption="One sentence from the street-noise run, through all four conditions. The recogniser was most confident when it heard least; Saakshi asked again instead of guessing." -->

# Privacy and security

<!-- viz:iconlist icons=DeviceMobile,Fingerprint,ShieldCheck,Prohibit,Flask -->

- **On the device by default.** Parsing, rules, photo checks and photo reading run on the phone. On the hosted prototype, visits stay in the browser.
- **The server keeps fingerprints only.** Hash-chain checkpoints and photo hashes, under a random ID in an HttpOnly cookie. No account, no name, no words, no photos, no locations.
- **Hardened web surface.** JSON-only API with size limits and parameterised queries, a strict content security policy, HSTS, and camera and microphone allowed only for the site itself.
- **No fabricated observations.** Every recorded value has a source the reviewer can open. Protected conclusions are never written as facts.
- **Synthetic data only.** All job data, names and photos in the prototype are synthetic.

# Models and data used

| Component | What it is | Licence or terms |
| --- | --- | --- |
| Engine, parser, rules, quality gate, seven-segment reader | Our own deterministic code; no trained model | Ours |
| Barcode and QR reading | ZXing (`@zxing/library`) | Apache-2.0 |
| Speech recognition and voices in the prototype | The browser's Web Speech API (in Chrome, Google's speech service) | Browser terms |
| Evaluation only: synthetic Hindi voice | `facebook/mms-tts-hin` | CC-BY-NC-4.0 |
| Evaluation only: Hindi speech recogniser | `vasista22/whisper-hindi-small` | Apache-2.0 |
| Photos, work orders, names | Drawn by our own script (`tools/make_fixtures.py`) | Synthetic, ours |
| Speech test sets | 162 utterances written and labelled by the team | Ours |

No model was trained or fine-tuned for this prototype, and no scraped data was used. The full disclosure is a separate document in the folder.

# Known limits

<!-- viz:panel -->

- The speech sets are typed transcripts labelled by the team that built the parser. The held-out sets were written before the parser saw them, but by the same people.
- The sample photos are rendered, not taken in a meter room. The robustness sweep degrades them ten ways, but real cameras fail in more ways. Downscaled and tilted photos are often left unread (never misread), which falls back to the worker reading aloud.
- The browser's speech recognition varies by browser and needs a network connection in Chrome. A production build would use an Indian-language recogniser chosen on field audio.
- Two task packs exist. The design reviewer and engineer screens are a prototype of the review desk, not an integration with a utility's work-order system.

# How to try it

<!-- viz:tryit -->

1. Open [saakshi-witness.higgsfield.app](https://saakshi-witness.higgsfield.app) in Chrome on Android or a desktop.
2. **Run the stress test** to watch the full visit above, step by step, with captions in English and Hindi.
3. **Start a visit** to run one yourself. Speak in Hindi or English, type, or use the sample photos in the capture sheet.
4. Open the **dossier** at the end, download its JSON or HTML, and try *Try rewriting an answer*.
5. **Studio** shows the task pack as data; **Review** shows the reviewer's queue; **Results** has every number and how it was measured.
