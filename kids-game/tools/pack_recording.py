"""Cuts one long recording into the game's sentences and packs them for the game.

    pip install numpy        (also needs ffmpeg)
    python tools/pack_recording.py ar recording.wav tools/ar_cuts.json

The cuts file maps each sentence to its [start, end] in seconds within the recording (mono, 16-bit WAV).
Only that language is replaced in public/voice/ and public/js/voice.js.
"""
import json, subprocess, sys, wave
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
lang, recording, cuts = sys.argv[1], sys.argv[2], json.loads(Path(sys.argv[3]).read_text(encoding="utf8"))
with wave.open(recording) as w:
    assert (w.getnchannels(), w.getsampwidth()) == (1, 2), "need a mono 16-bit WAV"
    rate = w.getframerate()
    sound = np.frombuffer(w.readframes(w.getnframes()), "<i2").astype("f4") / 32768


def level(x):
    """Loudness of the voiced part, in dB."""
    n = rate // 50
    e = np.sort([np.square(x[i:i + n]).mean() for i in range(0, len(x) - n, n)])
    return 10 * np.log10(e[len(e) // 2:].mean() + 1e-9)


pieces = {t: sound[max(0, int((a - 0.08) * rate)):int((b + 0.12) * rate)].copy() for t, (a, b) in cuts.items()}
levels = {t: level(x) for t, x in pieces.items()}
print("level spread before: %.1f to %.1f dB" % (min(levels.values()), max(levels.values())))


def encode(text):
    x = pieces[text]
    x *= 10 ** (np.clip(-17 - levels[text], -8, 14) / 20)
    x *= min(1, 0.95 / np.abs(x).max())
    edge = rate // 100
    x[:edge] *= np.linspace(0, 1, edge)
    x[-edge:] *= np.linspace(1, 0, edge)
    x = np.concatenate([x, np.zeros(rate // 10, "f4")])
    return subprocess.run(["ffmpeg", "-loglevel", "error", "-f", "f32le", "-ar", str(rate), "-ac", "1", "-i", "-", "-b:a", "64k",
                           "-write_xing", "0", "-id3v2_version", "0", "-map_metadata", "-1", "-f", "mp3", "-"],
                          input=x.astype("<f4").tobytes(), stdout=subprocess.PIPE, check=True).stdout


with ThreadPoolExecutor(4) as pool:
    clips = list(pool.map(encode, pieces))
js = ROOT / "public/js/voice.js"
head, body = js.read_text(encoding="utf8").split("export const VOICE = ")
index = json.loads(body.rstrip().rstrip(";"))
index[lang], at = {}, 0
for text, data in zip(pieces, clips):
    index[lang][text] = [at, len(data)]
    at += len(data)
(ROOT / f"public/voice/{lang}.mp3").write_bytes(b"".join(clips))
js.write_text("// Made by the scripts in tools/: sentence → [first byte, length] in voice/<lang>.mp3\nexport const VOICE = "
              + json.dumps(index, ensure_ascii=False, separators=(",", ":")).replace("],", "],\n") + ";\n", encoding="utf8")
print(lang, len(clips), "sentences", at // 1024, "KB")
