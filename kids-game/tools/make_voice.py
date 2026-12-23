"""Records every sentence of the game with Piper and packs them into public/voice/<lang>.mp3 + public/js/voice.js.

    pip install piper-tts        (also needs node and ffmpeg)
    python tools/make_voice.py ar=ar_JO-kareem-medium.onnx en=en_US-amy-medium.onnx

Run it again after changing any spoken text in public/js/data.js.
"""
import json, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from piper_tts import PiperVoice, SynthesisConfig

ROOT = Path(__file__).resolve().parent.parent
# pitch raises the voice to suit a small bird; speed is the final pace (1 = as Piper made it)
STYLE = {"ar": dict(pitch=1.28, speed=0.98), "en": dict(pitch=1.12, speed=0.95)}


# A word spoken alone comes out mumbled, so it is spoken at the end of this sentence and cut out.
CARRIER = {"ar": "هَذِهِ كَلِمَةٌ جَدِيدَه، ", "en": "Here is a brand new word, "}
FATHA, SHADDA = "\u064e", "\u0651"


def spoken(text, lang):
    if lang == "ar":
        # The phonemizer wants shadda before the vowel, and doubles sun letters after "al" by itself.
        text = re.sub(f"([\u064b-\u0650]){SHADDA}", rf"{SHADDA}\1", text)
        text = re.sub(rf"(^|\s)(ال\w){SHADDA}", r"\1\2", text)
        # At a pause, Arabic says "ah", not "at".
        text = re.sub(rf"(?<![{FATHA}ا])ة(?=$|[!؟.،])", FATHA + "ه", text)
        text = re.sub(r"ة(?=$|[!؟.،])", "ه", text)
    return text if text[-1] in "!?؟." else text + "."


def synth(voice, text, noise=0.5, noise_w=0.8, pace=1.15):
    cfg = SynthesisConfig(length_scale=pace, noise_scale=noise, noise_w_scale=noise_w)
    return np.concatenate([np.frombuffer(c.audio_int16_bytes, "<i2") for c in voice.synthesize(text, cfg)])


def quietest(x, lo, hi, rate):
    """Middle of the quietest 60 ms between lo and hi (seconds)."""
    n, step = int(rate * 0.06), rate // 200
    at = range(int(max(0, lo) * rate), int(min(hi, len(x) / rate - 0.1) * rate) - n, step)
    return min(at, key=lambda i: np.square(x[i:i + n].astype(float)).mean()) + n // 2


def clip(voice, lang, text, pause_at):
    rate, s = voice.config.sample_rate, STYLE[lang]
    if " " in text:
        pcm = synth(voice, spoken(text, lang))
    else:
        x = synth(voice, CARRIER[lang] + spoken(text, lang), 0.4, 0, 1.3)
        pcm = x[quietest(x, pause_at - 0.15, pause_at + 0.15, rate):]
    trim = "silenceremove=start_periods=1:start_threshold=-50dB"
    fx = (f"asetrate={rate * s['pitch']:.0f},aresample=24000,atempo={s['speed'] / s['pitch']:.3f},"
          f"{trim},areverse,{trim},areverse,adelay=60,apad=pad_dur=0.2,loudnorm=I=-16:TP=-1.5,aresample=24000")
    return subprocess.run(["ffmpeg", "-loglevel", "error", "-f", "s16le", "-ar", str(rate), "-ac", "1", "-i", "-", "-af", fx,
                           "-b:a", "40k", "-write_xing", "0", "-id3v2_version", "0", "-map_metadata", "-1", "-f", "mp3", "-"],
                          input=pcm.tobytes(), stdout=subprocess.PIPE, check=True).stdout


index = {}
for lang, model in (a.split("=", 1) for a in sys.argv[1:]):
    js = f"import('{(ROOT / 'public/js/data.js').as_uri()}').then(m=>console.log(JSON.stringify(m.allLines('{lang}'))))"
    lines = json.loads(subprocess.run(["node", "-e", js], capture_output=True, check=True, text=True).stdout)
    voice = PiperVoice.load(model)
    voice.use_tashkeel = False  # our text already carries its vowels
    # The pause after the carrier falls at nearly the same moment for every word: find it once, over many words.
    words = [t for t in lines if " " not in t][:24]
    takes = [synth(voice, CARRIER[lang] + spoken(t, lang), 0.4, 0, 1.3) for t in words]
    rate = voice.config.sample_rate
    short = min(map(len, takes)) / rate
    pause_at = float(np.median([quietest(x, short * 0.6, len(x) / rate - 0.3, rate) / rate for x in takes]))
    print(lang, "pause at", round(pause_at, 2), "s of", [round(len(x) / rate, 2) for x in takes[:6]])
    with ThreadPoolExecutor(4) as pool:
        clips = list(pool.map(lambda t: clip(voice, lang, t, pause_at), lines))
    at, index[lang] = 0, {}
    for text, data in zip(lines, clips):
        index[lang][text] = [at, len(data)]
        at += len(data)
    (ROOT / f"public/voice/{lang}.mp3").write_bytes(b"".join(clips))
    print(lang, len(lines), "sentences", at // 1024, "KB")
(ROOT / "public/js/voice.js").write_text(
    "// Made by tools/make_voice.py: sentence → [first byte, length] in voice/<lang>.mp3\nexport const VOICE = "
    + json.dumps(index, ensure_ascii=False, separators=(",", ":")).replace("],", "],\n") + ";\n", encoding="utf8")
