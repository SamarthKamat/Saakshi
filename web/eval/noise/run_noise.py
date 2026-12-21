#!/usr/bin/env python3
"""Speech in street noise.

Hindi text-to-speech -> synthetic street noise at several signal-to-noise ratios -> a Hindi
speech recogniser. Writes eval/noise/transcripts.json; eval/noise/score_asr.ts then runs every
transcript through a real copilot session (with the recogniser's own confidence) and through the
generic voice form.

Models (downloaded from Hugging Face, run on CPU):
  facebook/mms-tts-hin          CC-BY-NC-4.0, used only to make test audio
  vasista22/whisper-hindi-small Apache-2.0, Whisper small fine-tuned on Hindi
Noise is synthetic and seeded: engine rumble, horns and babble made from other synthetic voices.
It is not a recording of a real street; that limit is stated in the report.
"""
import json
import os
import time

import numpy as np
import soundfile as sf
import torch
from transformers import AutoTokenizer, VitsModel, WhisperForConditionalGeneration, WhisperProcessor

HERE = os.path.dirname(os.path.abspath(__file__))
PUBLIC_AUDIO = os.path.join(HERE, '..', '..', 'public', 'audio')
SR = 16000
SEED = 20261220
TTS_MODEL = 'facebook/mms-tts-hin'
ASR_MODEL = os.environ.get('ASR_MODEL', 'vasista22/whisper-hindi-small')
CONDITIONS = [('clean', None), ('street_10db', 10), ('street_5db', 5), ('street_0db', 0)]
# Utterances saved as audio at every condition, for the results page. The noise comes from one seeded
# stream consumed in a fixed order, so SAMPLES_ONLY=1 rebuilds exactly the audio the recogniser heard
# without loading the recogniser or touching transcripts.json.
SAMPLE_IDS = os.environ.get('SAMPLE_IDS', 'n03').split(',')
SAMPLES_ONLY = os.environ.get('SAMPLES_ONLY') == '1'

torch.set_num_threads(4)
rng = np.random.default_rng(SEED)
spoken = json.load(open(os.path.join(HERE, 'spoken.json'), encoding='utf-8'))

# ---------------------------------------------------------------------------- text to speech
print('loading', TTS_MODEL, flush=True)
tok = AutoTokenizer.from_pretrained(TTS_MODEL)
tts = VitsModel.from_pretrained(TTS_MODEL).eval()
assert tts.config.sampling_rate == SR, tts.config.sampling_rate
if getattr(tok, 'is_uroman', False):
    raise SystemExit('this TTS model needs romanised input')


def speak(text: str, seed: int) -> np.ndarray:
    torch.manual_seed(seed)
    ids = tok(text, return_tensors='pt')
    with torch.no_grad():
        w = tts(**ids).waveform[0].numpy().astype(np.float64)
    pad = np.zeros(int(0.4 * SR))
    return np.concatenate([pad, w, pad])


voices = {u['id']: speak(u['say'], SEED + i) for i, u in enumerate(spoken)}
print('synthesised', len(voices), 'utterances', flush=True)

# ---------------------------------------------------------------------------- street noise


def band(x: np.ndarray, lo: float, hi: float) -> np.ndarray:
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    X[(f < lo) | (f > hi)] = 0
    return np.fft.irfft(X, len(x))


def unit(x: np.ndarray) -> np.ndarray:
    return x / (np.std(x) + 1e-12)


def traffic(n: int) -> np.ndarray:
    """Engine rumble: brown noise in 30-600 Hz, swelling as vehicles pass."""
    b = band(np.cumsum(rng.standard_normal(n)), 30, 600)
    t = np.arange(n) / SR
    return unit(b * (0.6 + 0.4 * np.sin(2 * np.pi * 0.15 * t + rng.uniform(0, 2 * np.pi))))


def horns(n: int) -> np.ndarray:
    """Two-tone horns, about one every two seconds."""
    y = np.zeros(n)
    for _ in range(max(1, n // (2 * SR))):
        dur = int(SR * rng.uniform(0.25, 0.7))
        start = int(rng.integers(0, max(1, n - dur)))
        f0 = rng.uniform(380, 520)
        s = np.arange(dur) / SR
        tone = sum(np.sin(2 * np.pi * f0 * k * s) / k for k in range(1, 6)) + 0.6 * np.sin(2 * np.pi * f0 * 1.26 * s)
        env = np.clip(np.minimum(s / 0.02, (dur / SR - s) / 0.05), 0, 1)
        seg = (tone * env)[: n - start]
        y[start:start + len(seg)] += seg
    return unit(y)


def babble(n: int, exclude: str) -> np.ndarray:
    """Three other voices talking over each other, as at a meter board in a lane."""
    others = [k for k in voices if k != exclude]
    y = np.zeros(n)
    for k in rng.choice(others, size=3, replace=False):
        w = unit(voices[k])
        off = int(rng.integers(0, max(1, n // 2)))
        seg = w[: n - off]
        y[off:off + len(seg)] += seg
    return unit(y)


def mix(speech: np.ndarray, noise: np.ndarray, snr_db: float) -> np.ndarray:
    ps = np.mean(speech ** 2)
    pn = np.mean(noise ** 2)
    y = speech + noise * np.sqrt(ps / (pn * 10 ** (snr_db / 10)))
    return (0.9 * y / max(1e-9, np.max(np.abs(y)))).astype(np.float32)


# ---------------------------------------------------------------------------- recogniser
if not SAMPLES_ONLY:
    print('loading', ASR_MODEL, flush=True)
    proc = WhisperProcessor.from_pretrained(ASR_MODEL)
    asr = WhisperForConditionalGeneration.from_pretrained(ASR_MODEL).eval()


def transcribe(audio: np.ndarray):
    feats = proc(audio, sampling_rate=SR, return_tensors='pt').input_features
    t0 = time.perf_counter()
    with torch.no_grad():
        try:
            out = asr.generate(feats, language='hi', task='transcribe', return_dict_in_generate=True, output_scores=True, max_new_tokens=96)
        except Exception:  # older generation configs: force the prompt instead
            asr.generation_config.forced_decoder_ids = proc.get_decoder_prompt_ids(language='hi', task='transcribe')
            out = asr.generate(feats, return_dict_in_generate=True, output_scores=True, max_new_tokens=96)
    ms = (time.perf_counter() - t0) * 1000
    text = proc.batch_decode(out.sequences, skip_special_tokens=True)[0].strip()
    ts = asr.compute_transition_scores(out.sequences, out.scores, normalize_logits=True)[0].numpy()
    ts = ts[np.isfinite(ts)]
    conf = float(np.exp(ts.mean())) if len(ts) else 0.0
    return text, conf, ms


os.makedirs(PUBLIC_AUDIO, exist_ok=True)
rows = []
for cond, snr in CONDITIONS:
    for u in spoken:
        speech = voices[u['id']]
        n = len(speech)
        audio = speech.astype(np.float32) if snr is None else mix(speech, unit(traffic(n) + 0.5 * horns(n) + 0.7 * babble(n, u['id'])), snr)
        if u['id'] in SAMPLE_IDS:
            sf.write(os.path.join(PUBLIC_AUDIO, f"{u['id']}-{cond}.wav"), audio, SR, subtype='PCM_16')
        if SAMPLES_ONLY:
            continue
        text, conf, ms = transcribe(audio)
        rows.append({'id': u['id'], 'condition': cond, 'snr_db': snr, 'reference': u['say'], 'transcript': text, 'confidence': round(conf, 4), 'asr_ms': round(ms, 1), 'seconds': round(n / SR, 2)})
        print(f"{cond:12} {u['id']} conf {conf:.2f} {ms:6.0f} ms | {u['say']} -> {text}", flush=True)

if SAMPLES_ONLY:
    raise SystemExit(f'wrote audio for {SAMPLE_IDS}')

json.dump({
    'generatedAt': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
    'tts': TTS_MODEL, 'asr': ASR_MODEL, 'seed': SEED, 'sampleRate': SR,
    'noise': 'synthetic street: engine rumble (brown noise 30-600 Hz, swelling), two-tone horns about every 2 s at half weight, babble of three other synthetic voices at 0.7 weight; mixed at the stated signal-to-noise ratio',
    'conditions': [{'id': c, 'snr_db': s} for c, s in CONDITIONS],
    'rows': rows,
}, open(os.path.join(HERE, 'transcripts.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('wrote transcripts.json with', len(rows), 'rows')
