<p align="center">
  <img src="docs/readme-banner.jpg" alt="Saakshi: a field copilot where every fact needs a witness. The landing page on a laptop and the copilot on a phone." width="100%">
</p>

<p align="center">
  <a href="https://saakshi-witness.higgsfield.app"><b>Try the live prototype</b></a> ·
  <a href="https://drive.google.com/drive/folders/12DfYPsdivEpa9eRpH2iOAVoT7TmA8ESs"><b>Submission folder</b></a> ·
  <a href="docs/01-prototype-explanation.md">How it works</a> ·
  <a href="docs/02-business-case.md">Business case</a> ·
  <a href="web/eval/REPORT.md">Evaluation report</a> ·
  <a href="docs/sample-dossier">Sample dossier</a>
</p>

# Saakshi (साक्षी, "the witness")

Saakshi is a voice and camera copilot for smart meter and rooftop solar crews, built for **EY Techathon 7.0, problem statement 2: AI for every worker, Field Task Reality Check**.

It walks a worker through an organiser-defined checklist in Hindi, English or a mix of both, and it never takes one source's word for a value that matters. A spoken meter reading has to agree with the photo of the meter. A serial has to agree with the barcode and the work order. A conclusion the worker is not authorised to give, such as "the wiring is safe", is kept as an opinion and sent to the engineer who is.

The office gets a review-ready dossier: every field with its evidence and confidence, every rule result with its ID, every conflict and escalation, and a SHA-256 hash-chained audit trail, as JSON, HTML and PDF.

## What it caught

| What we measured | Saakshi | Comparison |
| --- | ---: | ---: |
| Planted field faults caught, 26 complete visits | **26 of 26** | well-built digital form: 12 of 26 |
| Clean visits passed without a false alarm | 5 of 5 | form: 5 of 5 |
| Unseen worker utterances understood exactly | **89.5%** | voice form-filler: 40.3% |
| Values recalled from unseen utterances | **93.3%** | voice form-filler: 30.3% |
| Wrong values stored silently, unseen set (119 values) | **3** | voice form-filler: 13 |
| Values read from photos on the phone | 14 of 14, 0 wrong | |
| Cost per job | **₹0.30 to ₹2.92** | one repeat visit: at least ₹150 |

Every number comes from one run of `npm run eval`; the method, the misses and the limits are in the [evaluation report](web/eval/REPORT.md). The first run on each held-out speech set is frozen as recorded, before any fix.

## Try it in two minutes

1. Open **[saakshi-witness.higgsfield.app](https://saakshi-witness.higgsfield.app)** in Chrome on Android or on a desktop.
2. Press **Run the stress test** to watch a full visit with nine stress conditions: Hindi and English in one sentence, traffic noise, a misread digit, a blurred photo, a contradiction, a reused photo, a request to certify safety, a switch of language and an attempt to leave early.
3. Press **Start a visit** to run one yourself, by voice, keypad, camera or the sample photos.
4. Open the **dossier** at the end and download it as JSON or HTML.

## How it works

<p align="center"><img src="docs/architecture.png" alt="Architecture: the phone captures speech, photos and documents; a deterministic engine on the phone parses, checks rules and guards authority; every event is hash-chained; the server keeps checkpoints only." width="100%"></p>

Four things can happen to a fact: two witnesses agree and it is recorded with both attached; one shaky witness and Saakshi reads it back before recording it; witnesses disagree and the job cannot close until the worker looks again or a supervisor decides; the fact needs authority the worker does not have and it goes to the person who has it. Everything that decides runs on the phone as plain, deterministic TypeScript; the cloud is optional.

## Run it yourself

Node.js 22. From `web/`:

```bash
npm ci
```

```bash
npm run dev
```

```bash
npm test
```

```bash
npm run eval
```

`npm run dev` starts the app at `localhost:5173`, `npm test` runs the 191 tests and `npm run eval` rewrites `eval/results.json` and `eval/REPORT.md`.

### Deploy your own copy

The web app builds to a static site with no server, so it can run on any static host. `render.yaml` describes it for Render: build `npm ci && npm run build` in `web/`, publish `web/dist`, Node 22.

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/SamarthKamat/Saakshi)

## How the code is organised

| Folder | What is in it |
| --- | --- |
| [`web/src/engine`](web/src/engine) | The deterministic engine: event log and audit chain, speech parser, rules and calculations, cross-source checks, photo quality checks, the Observation Guard and the dossier |
| [`web/src/taskpacks`](web/src/taskpacks) | The smart meter swap and rooftop solar survey task packs, as data an organiser can edit without code |
| [`web/src/vision`](web/src/vision) | On-device reading of seven-segment meter displays and barcodes; nothing is guessed when a read is unsure |
| [`web/src/ui`](web/src/ui), [`web/src/demo`](web/src/demo) | The worker, reviewer and studio screens, and the scripted stress-test visits |
| [`web/test`](web/test), [`web/eval`](web/eval) | The tests, and the evaluation harness with its speech sets, planted-fault visits and street-noise run |
| [`site/app`](site/app) | The hosted version: the same app and engine, server-rendered on a Cloudflare Worker, with a D1 database that keeps each visit's audit checkpoints |
| [`docs`](docs) | The submission documents' sources and the scripts that build the PDFs, the deck, the architecture diagram and the demo video |
| [`tools/make_fixtures.py`](tools/make_fixtures.py) | Draws the synthetic photos, labels and documents used by the app, the tests and the evaluation |

## Models and data

No model was trained or fine-tuned for Saakshi and no scraped data was used. Job data, names and photos are synthetic. Speech in the prototype uses the browser's own speech recognition and synthesis. An open Hindi text-to-speech model and an open Hindi speech recogniser were used only for the street-noise evaluation, and an open text-to-speech model voiced the demo video. The full list, with licences, is in the [models and data disclosure](docs/03-model-and-data-disclosure.md).

Saakshi records evidence and flags problems. It never certifies that an installation is safe: that decision stays with a qualified person.
