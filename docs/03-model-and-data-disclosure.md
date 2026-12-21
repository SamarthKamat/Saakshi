---
title: "Saakshi: models and data disclosure"
subtitle: "Every model, library and dataset used to build, run and test the prototype"
doc_kicker: "EY Techathon 7.0 · Problem statement 2, AI for every worker: Field Task Reality Check"
---

# Summary

<!-- viz:stats set=disclosure -->

- **No model was trained or fine-tuned** for Saakshi, and **no scraped data** was used anywhere.
- At run time, every decision (what a value is, whether sources agree, whether a rule passes, whether the job can close) is made by our own deterministic code. The external models in the running prototype are the browser's own speech recognition and voices and, where the optional Claude service is set up, **Claude through the Anthropic API**. Claude proposes and explains; it never records a fact or makes a decision on its own (see the Models table).
- Two open models from Hugging Face were used **only in the evaluation**, to make and transcribe test audio. They are not part of the app.
- All job data, names, work orders and photos are **synthetic**, made by our own script. The prototype collects no personal data.
- The demo video's narration was spoken by an open text-to-speech model, **Kokoro-82M**, run on our own machine. Its music and sound effects were **synthesised by our own code**: no samples, stock audio or stock footage.

# Models

| Model or service | Where it is used | Role | Licence or terms | Data it sees |
| --- | --- | --- | --- | --- |
| Browser speech recognition (Web Speech API, hi-IN and en-IN) | Prototype, worker's phone | Turns the worker's speech into text with a confidence score. In Chrome this is Google's speech service. Typing is always available instead. | Browser vendor's terms | The worker's speech during a visit, sent by the browser to its vendor |
| Browser speech synthesis | Prototype, worker's phone | Speaks the copilot's prompts | Browser or operating system voices | The prompt text |
| `facebook/mms-tts-hin` | Evaluation only | Synthesises Hindi speech for the street-noise test and for the audio samples on the results page | CC-BY-NC-4.0 (non-commercial; used here for a non-commercial prototype evaluation) | Our 32 test sentences |
| `vasista22/whisper-hindi-small` | Evaluation only | Hindi speech recogniser used to transcribe the noisy test audio | Apache-2.0 | The synthetic test audio |
| Claude, through the Anthropic API (the optional service in `ai/`) | The Render deployment of the prototype, when its service has an API key | Finds values in words the parser could not read, which the worker must then confirm; reads photos the phone could not fully read and answers the pack's yes/no photo checks, with the on-device reading kept when there is one; answers a reviewer's questions from a visit's dossier, with citations checked against the record; drafts task packs from an SOP for a person to check | Anthropic's commercial terms | Only what each feature needs: the unread words and the list of fields they might hold; that photo; the visit's dossier without photos; the SOP text. Nothing is sent when the service is not set up |
| Cloud speech-to-text | Not in the prototype; priced in the cost model as an optional production component | Speech for harder audio | Provider's commercial terms, chosen by the customer | Only audio the customer sends |

# Our own components (no learned weights)

| Component | What it does |
| --- | --- |
| Utterance parser | Hindi and English number words, digit-by-digit reading, fractions, decimals, Devanagari and Latin script, negation, several fields in one sentence |
| Observation Guard | Matches protected conclusions listed in each task pack and routes them to the named authority |
| Rules and calculations | A small expression language evaluated over fields and work-order context |
| Photo quality gate | Sharpness, glare and exposure measures |
| Photo fingerprints | SHA-256 for exact copies; a 256-bit difference hash for near copies |
| Seven-segment reader | Reads meter displays segment by segment; returns nothing when unsure |
| Audit chain | SHA-256 hash chain over the event log |

# Libraries

| Library | Use | Licence |
| --- | --- | --- |
| `@zxing/library` | Barcode and QR code reading on the phone | Apache-2.0 |
| React, React DOM | Interface | MIT |
| Vite, TanStack Start and Router, TanStack Query | Build and server rendering | MIT |
| `@noble/hashes` | SHA-256 in the browser | MIT |
| `@phosphor-icons/react` | Icons | MIT |
| Outfit, Noto Sans Devanagari, IBM Plex Mono (via Fontsource) | Typefaces | SIL Open Font License 1.1 |
| Pillow, python-barcode, qrcode, NumPy (fixture script) | Drawing the synthetic photos | Open-source licences (HPND, MIT, BSD) |
| PyTorch, Transformers, soundfile (evaluation script) | Running the two evaluation models | BSD, Apache-2.0, BSD |

# Data

| Data | How it was made | Size |
| --- | --- | --- |
| Sample photos (meter labels, displays, seal, meter board, acknowledgement, roof, bill) and their stress variants (blur, glare, dark, wrong series, wrong meter) | Drawn from scratch by `tools/make_fixtures.py`: barcodes, QR codes and seven-segment digits rendered with open fonts | 18 photos |
| Work orders, consumers, crews, organisations | Invented; "Demo Vidyut Vitran Nigam" and "Demo Solar Installers" are fictional | 2 task packs |
| Speech test sets | Written and labelled by hand by the team: a development set and two held-out sets written before the parser saw them | 162 utterances |
| Planted field faults | 26 complete visits with one fault each, plus 5 clean visits, written as scripts | 31 visits |
| Noisy audio | Our sentences spoken by the synthetic voice above, mixed with seeded synthetic street noise (engine rumble, horns, babble of other synthetic voices) | 32 sentences, 4 conditions |
| Market figures in the business case | Public sources cited in that document | |

# The demo video and these documents

| Item | How it was made | Licence or terms |
| --- | --- | --- |
| Narration in the demo video | Kokoro-82M text-to-speech, voice `af_heart`, run locally through the `kokoro-onnx` package; pronunciation via `phonemizer` and eSpeak NG. It reads our own script; no voice was cloned | Model weights Apache-2.0; `kokoro-onnx` MIT; `phonemizer` and eSpeak NG GPL-3.0 (used as tools, not shipped) |
| Music bed and sound effects | Synthesised from scratch by our own Python script with NumPy: chords, a plucked arpeggio, bass, soft percussion, a click, a whoosh, a chime and an alert tone | Ours |
| Screen recordings and screenshots | Captured from our own prototype in a headless Chromium driven by Playwright, then composited with ffmpeg and Pillow | Ours; Playwright Apache-2.0; ffmpeg LGPL/GPL (used as a tool) |
| Subtitles | Written from the narration script | Ours |
| Documents and deck | Our own text, screenshots and charts; Markdown through pandoc, printed by Chromium; the deck built with pptxgenjs | Ours; pandoc GPL-2.0 (tool); pptxgenjs MIT |
| Figures in the documents | Drawn from the evaluation results file and the sample dossier by our own script, not by hand | Ours |

# Personal data

The prototype collects none. On the hosted site, visits stay in the visitor's browser. The server stores only fingerprints: checkpoints of each visit's hash chain and SHA-256 and difference hashes of photos, under a random identifier in a cookie. It never receives spoken words, photos, names or locations.
