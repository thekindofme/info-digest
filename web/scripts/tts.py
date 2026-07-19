#!/usr/bin/env python3
"""Generate the daily audio briefing with Kokoro (open-weights TTS, local).

Usage: tts.py <brief-text-file> <output-basename>
  e.g. tts.py /tmp/brief.txt data/audio/2026-07-11
Writes <basename>.mp3 if ffmpeg is available, else <basename>.wav.
Prints the written path on stdout.
"""
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MODEL = ROOT / "scripts" / "models" / "kokoro-v1.0.onnx"
VOICES = ROOT / "scripts" / "models" / "voices-v1.0.bin"
VOICE = "af_heart"  # warm US-English female; alternatives: am_michael, bf_emma
SPEED = 1.05


def main() -> None:
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    text = Path(sys.argv[1]).read_text().strip()
    if not text:
        sys.exit("brief text file is empty")
    out_base = Path(sys.argv[2])
    out_base.parent.mkdir(parents=True, exist_ok=True)
    if not MODEL.exists() or not VOICES.exists():
        sys.exit(f"kokoro model files missing under {MODEL.parent} — run scripts/setup-tts.sh")

    import soundfile as sf
    from kokoro_onnx import Kokoro

    kokoro = Kokoro(str(MODEL), str(VOICES))
    samples, sample_rate = kokoro.create(text, voice=VOICE, speed=SPEED, lang="en-us")

    wav_path = out_base.with_suffix(".wav")
    sf.write(wav_path, samples, sample_rate)

    ffmpeg = shutil.which("ffmpeg")
    if ffmpeg:
        mp3_path = out_base.with_suffix(".mp3")
        subprocess.run(
            [ffmpeg, "-y", "-loglevel", "error", "-i", str(wav_path),
             "-codec:a", "libmp3lame", "-qscale:a", "4", str(mp3_path)],
            check=True,
        )
        wav_path.unlink()
        print(mp3_path)
    else:
        print(wav_path)


if __name__ == "__main__":
    main()
