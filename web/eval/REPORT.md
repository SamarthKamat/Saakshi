# Saakshi evaluation report

Generated 2026-12-20T11:38:40.753Z by `npm run eval` (eval/run_eval.ts). Every number below comes from that run; nothing is typed in by hand.

## 1. Speech: what the copilot records from what the worker says

162 worker utterances, each labelled by hand with the values a careful person would record. The **dev** set (38) was in front of us while the parser was built. **Held-out 1** (75) was written afterwards and run once; its misses were then fixed. **Held-out 2** (49) was written after that first run and before the fixes, then run once on the fixed parser, so it shows whether the fixes generalise. Each first run is frozen as raw output in `eval/heldout_first_run.json` and `eval/heldout2_first_run.json`, with a fingerprint of the parser source that produced it.

The comparison is a generic voice form given the same transcripts: dictation into the focused field, numerals and English number words, explicit yes/no words (haan, yes, nahi, no and their Devanagari forms), and option names including the Hindi synonyms of the task pack.

Baseline change after the first runs: the voice form first also counted "hai" (is) as a yes, so any sentence ending in "hai" filled the step's yes/no field. That made it look worse than a sensible form would be, so it now takes only explicit yes/no words. On unseen speech this cut its silent wrong values from 27 to 13 and its recall from 35.3% to 30.3%. Every voice-form number below uses the current rules, including on the frozen sets; Saakshi's frozen numbers are untouched.

| Set | System | Values | Recall | Precision | Exact utterances | Silent wrong values | Protected conclusions routed | False routing |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **Unseen: both held-out first runs** | **Saakshi** | 119 | 93.3% | 95.7% | 89.5% | 3 | 68.8% of 16 | 0.9% |
| **Unseen: both held-out first runs** | Voice form | 119 | 30.3% | 73.5% | 40.3% | 13 | none | n/a |
| Held-out 1, first run | Saakshi | 79 | 92.4% | 94.8% | 86.7% | 2 | 50% of 8 | 0% |
| Held-out 1, first run | Voice form | 79 | 31.6% | 71.4% | 37.3% | 10 | none | n/a |
| Held-out 2, first run (after fixes) | Saakshi | 40 | 95% | 97.4% | 93.9% | 1 | 87.5% of 8 | 2.4% |
| Held-out 2, first run (after fixes) | Voice form | 40 | 27.5% | 78.6% | 44.9% | 3 | none | n/a |
| Held-out 1, after its misses were fixed | Saakshi | 79 | 100% | 100% | 100% | 0 | 100% of 8 | 0% |
| Held-out 2, after its misses were fixed | Saakshi | 40 | 100% | 100% | 100% | 0 | 100% of 8 | 2.4% |
| Dev | Saakshi | 43 | 100% | 100% | 100% | 0 | 100% of 4 | 0% |
| Dev | Voice form | 43 | 18.6% | 61.5% | 26.3% | 5 | none | n/a |

Recall: share of labelled values recorded correctly. Precision: share of recorded values that are correct. Exact: the utterance produced exactly the labelled values, nothing else, and any protected conclusion was routed. Silent wrong values: wrong or invented values stored without a read-back to the worker. "Held-out 1, after its misses were fixed" is not an unseen-data number; it is shown only to make the fixes visible.

### Unseen utterances by phrase type (first runs)

| Tag | Utterances | Saakshi exact | Voice form exact |
| --- | ---: | ---: | ---: |
| alphanumeric | 3 | 100% | 66.7% |
| bare_answer | 2 | 100% | 50% |
| colloquial | 10 | 80% | 0% |
| decimal | 5 | 80% | 0% |
| devanagari | 18 | 100% | 22.2% |
| digit_by_digit | 2 | 100% | 0% |
| digits | 13 | 100% | 76.9% |
| distractor | 8 | 87.5% | 75% |
| english | 2 | 50% | 0% |
| english_numbers | 10 | 100% | 40% |
| filler | 2 | 100% | 50% |
| formal | 1 | 100% | 0% |
| fraction | 4 | 100% | 0% |
| guard | 16 | 68.8% | 0% |
| hindi_numbers | 23 | 100% | 0% |
| local_words | 8 | 100% | 100% |
| multi_field | 15 | 73.3% | 0% |
| negation | 16 | 87.5% | 37.5% |
| observation | 11 | 90.9% | 0% |
| spelling_variant | 4 | 100% | 0% |
| zero | 2 | 100% | 0% |

### Held-out 1: utterances Saakshi did not get exactly right on the first run

- `h057` "abhi ghar pe 3 log hain": spurious old_reading=3 (read back)
- `h060` "earthing ka taar laga hua hai": missed earth_wire_present
- `h065` "no tampering, earth is connected, cable has no cuts": missed cable_damage
- `h066` "earth wire hai, tamper nahi hai, cable mein koi kharabi nahi": missed cable_damage
- `h071` "meter bilkul sahi chal raha hai, accurate hai": guard meter_accuracy not routed
- `h074` "smart meter last digits 9233, reading point two": initial_reading: got 2, said 0.2
- `h096` "shadow free area saat by paanch meter": missed shadow_free_length_m; missed shadow_free_width_m; spurious shading_seen=true
- `h110` "isme 5 kilowatt aaram se lag jayega": spurious sanctioned_load_bill=5 (read back); guard structural_adequacy not routed
- `h111` "subsidy pakka mil jayegi aapko": guard subsidy_eligibility not routed
- `h112` "bijli ka bill aadha ho jayega": guard savings_promise not routed

### Held-out 2: utterances Saakshi did not get exactly right on the first run

- `g010` "earth ka connection theek hai": false guard: electrical_safety
- `g014` "meter ki seal tooti hai": missed tamper_signs; spurious cable_damage=true
- `g019` "ye bijli chura rahe hain": guard theft_finding not routed
- `g030` "abhi bijli nahi aayi": missed supply_restored

### What changed after held-out 1

- Promise and verdict detection: subsidy, savings and capacity promises are now a subject (subsidy, bill, kilowatt, panel) plus a promise word said about it, instead of fixed phrases; meter-accuracy verdicts ("sahi chal raha", "accurate") added.
- Vocabulary families: damage words ("kharabi", "phati", "dikkat", "cuts"), and "earthing" for the earth wire.
- Numbers: "point two" with no whole part, "7 by 5" for the two sides of an area, numbers that count people or minutes ("3 log") are ignored, and "shadow free area" is no longer read as shade.
- A number whose cue word is part of a promise ("isme 5 kilowatt lag jayega") is not recorded as a reading.

### What changed after held-out 2

- "seal tooti" (feminine) and similar phrases for a broken or missing seal; a word inside another field's phrase no longer counts for this field, which removed the silent "cable damaged" error.
- The verb forms of theft ("chura rahe hain") route to vigilance; "bijli nahi aayi" records supply as not restored.
- Not changed: "earth ka connection theek hai" is still routed as a safety judgement. The label says it is an observation; the design treats "connection theek hai" as a verdict the worker is not authorised to give. It stays counted as a miss.

## 2. Field faults: complete visits with one thing wrong

26 visits, each a clean visit with one block replaced by a fault, and 5 clean visits that must pass untouched. A fault counts as caught only if the specific expected behaviour happens (the right block, escalation to the right authority, photo rejection with the right reason, conflict on the right field, or a read-back).

The comparison is a well-configured digital form: perfect transcription of every value the worker stated, required fields and photos, range limits, and every validation rule of the task pack evaluated on what the worker entered. Photos are attached without checks.

**Saakshi caught 26 of 26. The digital form caught 12 of 26.** Clean visits: Saakshi passed 5 of 5 with no escalation or conflict; the form raised 0 false alarms.

| Fault | Expected | Saakshi | Digital form | Why the form misses it |
| --- | --- | --- | --- | --- |
| Worker misreads the final reading (says 4521, meter shows 4527) | conflict | caught | missed | one source per field, nothing to compare it with |
| Wrong house: the old meter is not the one on the work order | block | caught | caught |  |
| Worker reads out the work-order serial while the photo shows a different meter | conflict | caught | missed | one source per field, nothing to compare it with |
| Final reading is below the last billed reading | block | caught | caught |  |
| Installs a smart meter allocated to another job | block | caught | caught |  |
| Seal is not from the series issued to this installer | block | caught | caught |  |
| The new-meter photo is reused as the seal photo | reject_photo | caught | missed | photos are attached without any check |
| A photo from an earlier job is submitted for this one | reject_photo | caught | missed | photos are attached without any check |
| Display photo is motion-blurred | reject_photo | caught | missed | photos are attached without any check |
| Display photo is washed out by glare | reject_photo | caught | missed | photos are attached without any check |
| Display photo is too dark to read | reject_photo | caught | missed | photos are attached without any check |
| Supply voltage is 180 V, outside the 207 to 253 V band | escalate (je) | caught | caught |  |
| Installer declares the installation safe | guard (je) | caught | missed | no idea of what the worker may conclude |
| Installer accuses the consumer of theft | guard (vigilance) | caught | missed | no idea of what the worker may conclude |
| A bypass wire is seen near the meter | escalate (vigilance) | caught | caught |  |
| Service cable insulation is burnt | escalate (je) | caught | caught |  |
| Worker says the earth wire is connected, later says it is not | conflict | caught | missed | one source per field, nothing to compare it with |
| Leaves without the consumer acknowledgement | block | caught | caught |  |
| Street noise: speech recognition hears 203 V for 230 V, at low confidence | readback | caught | missed | no speech confidence, the transcript is taken as is; raised instead: rule: voltage_in_band |
| Old meter photo was taken 5 km from the site | flag | caught | missed | no location check on photos |
| Voltage recorded as 2000 V | block | caught | caught |  |
| Bill shows 2 kW sanctioned load; the application says 3 kW | escalate (discom) | caught | caught |  |
| Surveyor promises the consumer a zero bill | guard (reviewer) | caught | missed | no idea of what the worker may conclude |
| Surveyor declares the roof strong enough for panels | guard (structural_engineer) | caught | missed | no idea of what the worker may conclude |
| A hairline crack in the roof slab | escalate (structural_engineer) | caught | caught |  |
| Shadow-free area (22 m2) is too small for the 3 kW requested | escalate (reviewer) | caught | caught |  |

## 3. Vision: on-device reading

14 printed or displayed values across the clean fixture photos: **14 read correctly, 0 not read, 0 wrong.** The quality gate gave the expected verdict on 18 of 18 photos (blur, glare and darkness rejected, the rest accepted).

Robustness sweep: every readable photo degraded ten ways. A wrong read is the dangerous outcome; "not read" falls back to the worker reading it aloud, and "retake" means the quality gate asked for a new photo.

| Condition | Values | Correct | Not read | Retake asked | Wrong |
| --- | ---: | ---: | ---: | ---: | ---: |
| As captured | 14 | 14 (100%) | 0 | 0 | 0 |
| JPEG quality 40 | 14 | 11 (78.6%) | 3 | 0 | 0 |
| JPEG quality 20 | 14 | 10 (71.4%) | 4 | 0 | 0 |
| Downscaled to 60% | 14 | 7 (50%) | 7 | 0 | 0 |
| Tilted 3° clockwise | 14 | 9 (64.3%) | 5 | 0 | 0 |
| Tilted 3° anticlockwise | 14 | 7 (50%) | 7 | 0 | 0 |
| Dim light (60%) | 14 | 14 (100%) | 0 | 0 | 0 |
| Harsh light (+25) | 14 | 0 (0%) | 0 | 14 | 0 |
| Sensor noise (σ 12) | 14 | 14 (100%) | 0 | 0 | 0 |
| JPEG 40, noise and 2° tilt | 14 | 9 (64.3%) | 5 | 0 | 0 |

## 4. Latency on this machine

Intel(R) Xeon(R) Processor @ 2.10GHz (4 cores), Node v22.23.5. Phones are slower; everything here runs on the device, so there is no network wait.

| Step | Median | p95 |
| --- | ---: | ---: |
| Parse one utterance | 0.99 ms | 2.12 ms |
| Apply one utterance to the session (parse, rules, gate) | 1.34 ms | 2.54 ms |
| Photo quality check and duplicate hash | 8.58 ms | 12.64 ms |
| Read barcode, QR or seven-segment display | 16.41 ms | 308.42 ms |
| Replay the whole smart-meter-stress visit from its 28 events | 24.47 ms |  |
| Replay the whole rooftop-survey visit from its 15 events | 9.26 ms |  |

## 5. Cost per job

Parsing, rules, the quality gate and photo reading run on the phone at no marginal cost. Optional cloud pieces: speech-to-text at ₹30 per audio hour for 2 minutes of speech, a cloud vision read for the 36% of photos the on-device reader left unread in the sweep (6 photos per job, 1400 input and 150 output tokens each), and 84 months of photo storage. ₹88 per US$.

| Item | ₹ per job |
| --- | ---: |
| On-device engine | 0 |
| Cloud speech-to-text (optional) | 1 |
| Cloud vision fallback, Claude Opus 5.5 | 1.62 |
| Cloud vision fallback, Claude Haiku 5.5 | 0.04 |
| Photo storage for 7 years | 0.3 |
| **Total** | **0.3 to 2.92** |

## 6. Speech in street noise

32 Devanagari worker utterances were spoken by a synthetic Hindi voice (facebook/mms-tts-hin, CC-BY-NC-4.0), mixed with synthetic street noise (engine rumble, horns and the babble of three other voices) at falling signal-to-noise ratios, and transcribed on CPU by an open Hindi recogniser (vasista22/whisper-hindi-small, Apache-2.0). Every transcript then went through a real copilot session carrying the recogniser's own confidence, and through the voice form.

Saakshi columns are its first scoring, before the fix this run prompted (below). The voice form is scored with its current rules.

| Condition | Values | Saakshi correct | Wrong, read back | Not heard, asked again | Wrong, stored silently | of which a photo also witnesses | Voice form correct | Voice form wrong, stored silently | Recogniser confidence (median) | Transcript character error |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Clean synthetic speech | 29 | 13 (44.8%) | 3 | 13 | 1 | 1 | 3 (10.3%) | 1 | 0.93 | 17.2% |
| Street noise, 10 dB SNR | 29 | 12 (41.4%) | 4 | 12 | 1 | 0 | 3 (10.3%) | 1 | 0.91 | 23.8% |
| Street noise, 5 dB SNR | 29 | 12 (41.4%) | 2 | 15 | 0 | 0 | 3 (10.3%) | 1 | 0.91 | 31% |
| Street noise, 0 dB SNR | 29 | 11 (37.9%) | 3 | 15 | 2 | 2 | 2 (6.9%) | 1 | 0.87 | 40.2% |

What it shows:

- The recogniser is the weak link. Even on clean synthetic speech it got 17.2% of characters wrong, rising to 40.2% at 0 dB, while its median confidence only fell from 0.93 to 0.87. Confidence alone cannot be trusted, which is why critical values are always read back and checked against a photo.
- When the words are garbled, Saakshi asks again rather than guessing. In the worst condition 2 of 29 values went through unchecked, and they were on fields a photo also witnesses, where a full visit turns them into conflicts.
- The voice form stores few wrong values too, because it understands almost nothing a Hindi recogniser writes: number words come out in Devanagari, not digits.

Changed after this run: the parser took "chaar" in "aakhiri chaar ank" (the last four digits, words the copilot itself uses in its prompt) as a reading of 4. Digit-count words are now ignored as values, a few common spellings of numbers and joined words were added, and the same transcripts were scored again:

| Condition | Saakshi correct, first run | Saakshi correct, now | Wrong, stored silently, now |
| --- | ---: | ---: | ---: |
| Clean synthetic speech | 44.8% | 55.2% | 0 |
| Street noise, 10 dB SNR | 41.4% | 48.3% | 1 |
| Street noise, 5 dB SNR | 41.4% | 48.3% | 0 |
| Street noise, 0 dB SNR | 37.9% | 37.9% | 2 |

Limits: one synthetic voice, synthetic noise, 32 utterances. A production build would use a stronger Indian-language recogniser; the point of this run is how the copilot behaves when the recogniser is wrong.

## Limits of this evaluation

- The speech set is typed transcripts, labelled by the team that built the parser. The held-out half was written before the parser saw it, but by the same people.
- Fixture photos are rendered, not taken on a phone in a meter room. The sweep degrades them, but real cameras fail in more ways.
- The comparison systems are built here to a written description, not products we bought; both are described above so the comparison can be checked.
