#!/usr/bin/env bash
# One-time TTS setup: python venv + kokoro model weights (~310 MB download).
set -euo pipefail
cd "$(dirname "$0")/.."
command -v uv >/dev/null || { echo "install uv first: brew install uv" >&2; exit 1; }
[ -d .venv ] || uv venv --python 3.12 .venv
uv pip install --python .venv/bin/python kokoro-onnx soundfile
mkdir -p scripts/models
cd scripts/models
[ -f kokoro-v1.0.onnx ] || curl -L -o kokoro-v1.0.onnx https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
[ -f voices-v1.0.bin ] || curl -L -o voices-v1.0.bin https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin
echo "TTS ready. Test: npm run tts -- <(echo 'Hello from the digest.') /tmp/tts-test"
