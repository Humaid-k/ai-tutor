"""Records every sentence of the game with Piper and packs them into public/voice/<lang>.mp3 + public/js/voice.js.

    pip install piper-tts sherpa-onnx        (also needs node and ffmpeg)
    python tools/make_voice.py WHISPER_DIR ar=ar_JO-SA_dii-high.onnx en=en_US-amy-medium.onnx

Voices and the Whisper "small" folder come from the k2-fsa/sherpa-onnx releases (tts-models, asr-models).
Each sentence is spoken several times. Whisper listens to every take: the clearest one is kept, and for
cheers ("!") the one with the liveliest melody among the clear ones.
Run it again after changing any spoken text in public/js/data.js.
"""
import difflib, json, re, subprocess, sys, threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
import sherpa_onnx
from piper_tts import PiperVoice, SynthesisConfig

ROOT = Path(__file__).resolve().parent.parent
TAKES = 5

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


def plain(t):
    t = re.sub("[أإآٱ]", "ا", re.sub(r"[\u064b-\u0652]|[\W_]", "", t)).replace("ة", "ه").replace("ى", "ي").lower()
    return t


def clarity(ears, x, rate, text, word):
    """How much of the text Whisper hears, 0..1."""
    st = ears.create_stream()
    st.accept_waveform(rate, np.concatenate([x.astype("f4") / 32768, np.zeros(rate // 2, "f4")]))
    ears.decode_stream(st)
    heard, want = plain(st.result.text), plain(text)
    if word:
        heard = heard[-len(want) - 1:]  # only what follows the carrier
    return difflib.SequenceMatcher(None, want, heard).ratio()


def melody(x, rate):
    """Spread of the voice pitch in semitones: flat speech is low, lively speech is high."""
    n, f0 = int(rate * 0.04), []
    for i in range(0, len(x) - n, n // 2):
        w = x[i:i + n].astype(float)
        if np.abs(w).max() < 1500:
            continue
        ac = np.correlate(w, w, "full")[n - 1:]
        lo, hi = rate // 400, rate // 90
        k = lo + int(ac[lo:hi].argmax())
        if ac[k] > 0.5 * ac[0]:
            f0.append(12 * np.log2(rate / k))
    return float(np.subtract(*np.percentile(f0, [90, 10]))) if len(f0) > 4 else 0.0


local = threading.local()


def best_take(voice, lang, text, pause_at, whisper):
    if not hasattr(local, lang):
        setattr(local, lang, sherpa_onnx.OfflineRecognizer.from_whisper(
            f"{whisper}/small-encoder.int8.onnx", f"{whisper}/small-decoder.int8.onnx", f"{whisper}/small-tokens.txt",
            language=lang, num_threads=1))
    ears, rate, word, cheer = getattr(local, lang), voice.config.sample_rate, " " not in text, "!" in text
    takes = []
    for k in range(TAKES):
        if word:
            x = synth(voice, CARRIER[lang] + spoken(text, lang), 0.2 + 0.12 * k, 0, 1.25)
        else:
            x = synth(voice, spoken(text, lang), *((0.6 + 0.08 * k, 0.9, 1.05) if cheer else (0.35 + 0.1 * k, 0.7, 1.12)))
        c = clarity(ears, x, rate, text, word)
        if word:
            x = x[quietest(x, pause_at - 0.15, pause_at + 0.15, rate):]
        takes.append((c, melody(x, rate) if cheer else 0, x))
        if c > 0.97 and not cheer:
            break
    top = max(t[0] for t in takes)
    c, m, x = max((t for t in takes if t[0] >= top - 0.05), key=lambda t: (t[1], t[0]))
    return c, x


def encode(pcm, rate):
    trim = "silenceremove=start_periods=1:start_threshold=-50dB"
    fx = f"{trim},areverse,{trim},areverse,adelay=60,apad=pad_dur=0.2,loudnorm=I=-16:TP=-1.5,aresample=24000"
    return subprocess.run(["ffmpeg", "-loglevel", "error", "-f", "s16le", "-ar", str(rate), "-ac", "1", "-i", "-", "-af", fx,
                           "-b:a", "48k", "-write_xing", "0", "-id3v2_version", "0", "-map_metadata", "-1", "-f", "mp3", "-"],
                          input=pcm.tobytes(), stdout=subprocess.PIPE, check=True).stdout


index = {}
for lang, model in (a.split("=", 1) for a in sys.argv[2:]):
    js = f"import('{(ROOT / 'public/js/data.js').as_uri()}').then(m=>console.log(JSON.stringify(m.allLines('{lang}'))))"
    lines = json.loads(subprocess.run(["node", "-e", js], capture_output=True, check=True, text=True).stdout)
    voice = PiperVoice.load(model)
    voice.use_tashkeel = False  # our text already carries its vowels
    # The pause after the carrier falls at nearly the same moment for every word: find it once, over many words.
    words = [t for t in lines if " " not in t][:24]
    takes = [synth(voice, CARRIER[lang] + spoken(t, lang), 0.2, 0, 1.25) for t in words]
    rate = voice.config.sample_rate
    short = min(map(len, takes)) / rate
    pause_at = float(np.median([quietest(x, short * 0.6, len(x) / rate - 0.3, rate) / rate for x in takes]))
    print(lang, "pause at", round(pause_at, 2), "s of", [round(len(x) / rate, 2) for x in takes[:6]])
    with ThreadPoolExecutor(4) as pool:
        takes = list(pool.map(lambda t: best_take(voice, lang, t, pause_at, sys.argv[1]), lines))
    clips = [encode(x, rate) for _, x in takes]
    print(lang, "clarity", round(float(np.mean([c for c, _ in takes])), 2), "| listen to:",
          ", ".join(f"{t} {c:.2f}" for t, (c, _) in zip(lines, takes) if c < 0.7))
    at, index[lang] = 0, {}
    for text, data in zip(lines, clips):
        index[lang][text] = [at, len(data)]
        at += len(data)
    (ROOT / f"public/voice/{lang}.mp3").write_bytes(b"".join(clips))
    print(lang, len(lines), "sentences", at // 1024, "KB")
(ROOT / "public/js/voice.js").write_text(
    "// Made by tools/make_voice.py: sentence → [first byte, length] in voice/<lang>.mp3\nexport const VOICE = "
    + json.dumps(index, ensure_ascii=False, separators=(",", ":")).replace("],", "],\n") + ";\n", encoding="utf8")
