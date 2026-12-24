"""Local VoxCPM2 speech server for Mochi.

Started by the app. Prints "READY <port>" once the model is loaded, answers
POST /speak {"text": ...} with a WAV file, and exits when the app goes away.
"""
import io
import json
import os
import sys
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

os.environ.setdefault("HF_HUB_OFFLINE", "1")

import soundfile as sf
import torch
from voxcpm import VoxCPM

STYLE = "(A cute little cartoon creature, high, soft and cheerful voice)"
# The first clip designs the voice; later ones copy it, so Mochi always sounds the same.
REFERENCE = Path(__file__).parent / "mochi_voice.wav"
REFERENCE_TEXT = "Hi there! I am Mochi, your little friend. Let's have a lovely day together."
MAX_CHARS = 600
TOKEN = os.environ.get("MOCHI_VOICE_TOKEN", "")


def generate(model, text, **extra):
    torch.manual_seed(42)  # keeps the delivery steady from one line to the next
    return model.generate(text=text, cfg_value=2.0, inference_timesteps=10, **extra)


def main():
    model = VoxCPM.from_pretrained("openbmb/VoxCPM2", load_denoiser=False, optimize=False)
    rate = model.tts_model.sample_rate
    if not REFERENCE.exists():
        sf.write(REFERENCE, generate(model, STYLE + REFERENCE_TEXT), rate)

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            if self.path != "/speak" or not TOKEN or self.headers.get("X-Token") != TOKEN:
                self.send_error(403)
                return
            try:
                body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                wav = generate(model, str(body["text"])[:MAX_CHARS], reference_wav_path=str(REFERENCE))
                buffer = io.BytesIO()
                sf.write(buffer, wav, rate, format="WAV", subtype="PCM_16")
            except Exception as error:
                print(f"speak failed: {error!r}", file=sys.stderr, flush=True)
                self.send_error(500)
                return
            self.send_response(200)
            self.send_header("Content-Type", "audio/wav")
            self.send_header("Content-Length", str(buffer.tell()))
            self.end_headers()
            self.wfile.write(buffer.getvalue())

        def log_message(self, *args):
            pass

    server = HTTPServer(("127.0.0.1", 0), Handler)

    # The app holds our stdin open; when it closes, stop and free the graphics memory.
    def watch_parent():
        sys.stdin.read()
        os._exit(0)

    threading.Thread(target=watch_parent, daemon=True).start()
    print(f"READY {server.server_port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
