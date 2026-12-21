---
title: "Saakshi: start here"
subtitle: "Start here"
---

# Saakshi in one minute

Saakshi (साक्षी, "the witness") is a voice and camera copilot for smart meter and rooftop solar crews. It guides a worker through the job in Hindi, English or a mix of both, and it never takes one source's word for a value that matters: a spoken meter reading has to agree with the photo of the meter, and a serial has to agree with the barcode and the work order. A conclusion the worker is not authorised to give, such as "the wiring is safe", is kept as an opinion and sent to the engineer who is.

At the end of every visit the office gets a review-ready dossier: every field with its evidence and confidence, every rule result with its ID, every conflict and escalation, and a tamper-evident audit trail.

<!-- viz:stats set=minute -->

# What is in this folder

<!-- viz:tablecards icons=Lightbulb,HandCoins,Path,Flask,ShieldCheck,FilmSlate,SealCheck,Code cols=2 -->

| File | What it is |
| --- | --- |
| 01 Prototype explanation | How Saakshi works, the nine required components, a walkthrough of the stress-test visit, reliability, Indian speech, privacy and known limits. |
| 02 Business case | Who pays for a bad field fact today, what Saakshi costs to run, break-even, pricing and how a 20-crew pilot proves the saving. |
| 03 Implementation strategy deck | 17 slides: the problem, the prototype, how it plugs into a utility's systems, the four-step rollout, the pilot, costs, risks and what we need to start. PowerPoint and PDF. |
| 04 Evaluation report | Every number, measured by the harness in the code: speech, planted field faults, photo reading, latency, cost per job and street noise. |
| 05 Models and data disclosure | Every model, library and dataset used to build, run and test Saakshi and to make the video. No scraped data, no trained models. |
| 06 Demo video | Three minutes 49 seconds: the stress-test visit from first word to dossier, each stress called out as it happens, then the results. English captions are in the SRT file. |
| 07 Sample dossier | The dossier from the stress-test visit as JSON, HTML and PDF, with its event log. The audit chain can be recomputed from the log. |
| 08 Source code | The full code as a zip, with the tests, the evaluation harness and the scripts that build these documents. |

# Try it in two minutes

<!-- viz:tryit -->

1. Open [saakshi-witness.higgsfield.app](https://saakshi-witness.higgsfield.app) in Chrome on Android or on a desktop.
2. Press **Run the stress test** to watch a full visit step by step, with captions in English and Hindi.
3. Press **Start a visit** to run one yourself. Speak in Hindi or English, type, or use the sample photos in the capture sheet.
4. Open the **dossier** at the end and download its JSON or HTML.
5. **Studio** shows the task pack as data, **Review** shows the supervisor's queue and **Results** has every number with how it was measured.

# Where each part of the brief is answered

| The brief asks for | Where to see it |
| --- | --- |
| A guided flow, not a form-filler | *Start a visit*: Saakshi asks for the next missing item in the worker's language, reads critical values back and asks for a photo when a value needs a second witness |
| A dossier with checklist status, fields linked to evidence, per-field confidence, rule results with IDs, missing, blurred or contradictory evidence, escalations and an audit trail | The sample dossier (07), and the dossier page at the end of every visit on the site |
| Output as JSON and PDF or HTML | 07 Sample dossier: all three, plus the event log the audit chain is computed from |
| At least two stress conditions, one of them language or noise | The stress test runs nine, including Hindi and English mixed in one sentence, traffic noise, a misheard number and a blurred photo; the evaluation report adds street noise at four levels |
| All nine components | 01 Prototype explanation, section "The nine required components", with where to check each one |
| No fabricated observations | A value with one weak witness is asked for again, never filled in; every stored value lists its witnesses |
| Never certifying safety | The Observation Guard keeps "the wiring is safe" as the worker's opinion and escalates it to an engineer |
| Disclosure of models and data | 05 Models and data disclosure |

<div style="break-before: page"></div>

# Run it yourself

The code needs Node.js 22. From the `web` folder of the source code:

| Command | What it does |
| --- | --- |
| `npm ci` | Installs the exact package versions the prototype was built with |
| `npm run dev` | Starts the app at `localhost:5173`; the engine runs entirely in the browser |
| `npm test` | Runs the 191 automated tests: parser, rules, Observation Guard, vision, audit chain and full scenarios |
| `npm run eval` | Re-runs the evaluation and rewrites `eval/results.json` and `eval/REPORT.md`, the source of every number in these documents |

# How the code is organised

| Folder | What is in it |
| --- | --- |
| `web/src/engine` | The deterministic engine: the event log and its SHA-256 audit chain, the speech parser, rules and calculations, cross-source checks, photo quality checks, the Observation Guard and the dossier |
| `web/src/taskpacks` | The two task packs, smart meter swap and rooftop solar survey, as data an organiser can edit without code |
| `web/src/vision` | On-device photo reading: seven-segment meter displays and barcodes, with nothing guessed when a read is unsure |
| `web/src/ui`, `web/src/demo` | The worker, reviewer and studio screens, and the scripted stress-test visits |
| `web/test`, `web/eval` | The 191 tests, and the evaluation harness with its speech sets, planted-fault visits and street-noise run |
| `site/app` | The hosted version: the same app and engine on a server-rendered Cloudflare Worker, with a small database that keeps each visit's audit checkpoints so a rewritten dossier is caught |
| `docs` | The sources of these documents and the scripts that build the PDFs, the deck, the architecture diagram and the video |
| `tools/make_fixtures.py` | Draws the synthetic photos, labels and documents used by the app, the tests and the evaluation |

<!-- viz:panel -->

Every measured number in these documents comes from one run of `npm run eval`. The first run on each held-out speech set is kept as it was recorded, before any fix, so the reported scores are not tuned to the test.
