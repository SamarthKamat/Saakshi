# Synthesise each narration cue with Kokoro-82M (ONNX, Apache-2.0). Usage: python tts.py cues.json outdir modeldir
import json, sys, os
import soundfile as sf
from kokoro_onnx import Kokoro
cfg = json.load(open(sys.argv[1])); out = sys.argv[2]; md = sys.argv[3]
k = Kokoro(os.path.join(md, 'kokoro-v1.0.onnx'), os.path.join(md, 'voices-v1.0.bin'))
durs = {}
for cid, text in cfg['cues'].items():
    ph = k.tokenizer.phonemize(text, 'en-us')
    for a, b in cfg['phoneme_fixes']:
        ph = ph.replace(a, b)
    samples, sr = k.create(ph, voice=cfg['voice'], speed=cfg['speed'], is_phonemes=True)
    sf.write(os.path.join(out, cid + '.wav'), samples, sr)
    durs[cid] = round(len(samples) / sr, 3)
    print(cid, durs[cid])
json.dump(durs, open(os.path.join(out, 'durations.json'), 'w'), indent=1)
print('total', round(sum(durs.values()), 1))
