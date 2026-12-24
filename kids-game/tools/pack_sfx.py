"""Packs animal sounds and effects into public/voice/sfx.mp3 + public/js/sfx.js.

    pip install numpy        (also needs ffmpeg)
    python tools/pack_sfx.py SOURCES_DIR tools/sfx.json

sfx.json maps each name to its source file(s) in SOURCES_DIR: {"file", "start", "length", "rate"}.
Leave out "start" to take the loudest stretch. Sources and licences are listed in public/voice/LICENSE.txt.
"""
import json, subprocess, sys
from pathlib import Path
import numpy as np

ROOT, RATE = Path(__file__).resolve().parent.parent, 32000
src, spec = Path(sys.argv[1]), json.loads(Path(sys.argv[2]).read_text(encoding="utf8"))


def load(p):
    speed = p.get("rate", 1)
    out = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(src / p["file"]), "-af", f"highpass=f={p.get('low', 60)}", "-f", "f32le",
                          "-ac", "1", "-ar", str(int(RATE / speed)), "-"], stdout=subprocess.PIPE, check=True).stdout
    x = np.frombuffer(out, "<f4").copy()
    n = int(p.get("length", 2.2) * RATE)
    if len(x) > n:
        if "start" in p:
            i = int(p["start"] * RATE)
        else:
            e = np.concatenate([[0], np.cumsum(np.square(x.astype("f8")))])
            i = int(np.argmax(e[n:] - e[:-n]))
        x = x[i:i + n]
    on = np.where(np.abs(x) > 0.03 * np.abs(x).max())[0]
    x = x[max(0, on[0] - RATE // 50):on[-1] + RATE // 20]
    fade = min(len(x) // 4, int(RATE * p.get("fade", 0.12)))
    x[:RATE // 200] *= np.linspace(0, 1, RATE // 200)
    x[-fade:] *= np.linspace(1, 0, fade)
    return np.concatenate([x, np.zeros(int(RATE * p.get("gap", 0)), "f4")])


index, data = {}, b""
for name, parts in spec.items():
    x = np.concatenate([load(p) for p in (parts if isinstance(parts, list) else [parts])])
    rms = np.sqrt(np.square(x[np.abs(x) > 0.02 * np.abs(x).max()]).mean())
    x *= min(0.16 / rms, 0.95 / np.abs(x).max())
    mp3 = subprocess.run(["ffmpeg", "-loglevel", "error", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-", "-b:a", "64k", "-write_xing", "0",
                          "-id3v2_version", "0", "-map_metadata", "-1", "-f", "mp3", "-"], input=x.astype("<f4").tobytes(), stdout=subprocess.PIPE, check=True).stdout
    index[name] = [len(data), len(mp3)]
    data += mp3
    print(f"{name:9} {len(x) / RATE:.2f}s")
(ROOT / "public/voice/sfx.mp3").write_bytes(data)
(ROOT / "public/js/sfx.js").write_text("// Made by tools/pack_sfx.py: name → [first byte, length] in voice/sfx.mp3\nexport const SFX = " + json.dumps(index) + ";\n")
