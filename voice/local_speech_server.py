"""Local speech for the pet: Whisper hears (a Khmer-trained one for Khmer), MMS speaks Khmer. Nothing leaves this computer.

Started by the app. Prints "READY <port>", answers POST /transcribe (16 kHz mono WAV)
and POST /speak {"text": ...}, and exits when the app goes away.
"""
import io
import json
import os
import sys
import threading
import time
import wave
from http.server import BaseHTTPRequestHandler, HTTPServer

# Models are downloaded at setup. After that, never go online.
os.environ["HF_HUB_OFFLINE"] = "1"

import mlx_whisper
import numpy as np

HEAR = "mlx-community/whisper-large-v3-turbo"
HEAR_KHMER = "Thareah/Tha-ASR"
KHMER = "facebook/mms-tts-khm"
TOKEN = os.environ.get("PET_SPEECH_TOKEN", "")
voice = None  # loaded on the first Khmer reply
khmer_ears = None


def hear_khmer(samples):
    global khmer_ears
    import torch
    from transformers import pipeline

    if khmer_ears is None:
        device = "mps" if torch.backends.mps.is_available() else "cpu"
        khmer_ears = pipeline("automatic-speech-recognition", model=HEAR_KHMER, device=device)
    result = khmer_ears({"raw": samples, "sampling_rate": 16000}, generate_kwargs={"language": "km", "task": "transcribe", "num_beams": 1, "max_new_tokens": 256})
    return result["text"].strip()


def hear(samples, language):
    if language == "km":
        return hear_khmer(samples)
    result = mlx_whisper.transcribe(samples, path_or_hf_repo=HEAR, language=language or None)
    # On auto-detect, redo Khmer with the model trained for it.
    if result.get("language") == "km":
        return hear_khmer(samples)
    return result["text"].strip()


def transcribe(data, language, wake=False):
    with wave.open(io.BytesIO(data)) as clip:
        samples = np.frombuffer(clip.readframes(clip.getnframes()), np.int16).astype(np.float32) / 32768
    if wake:
        if len(samples) < 1600 or np.sqrt(np.mean(samples ** 2)) < 0.003:
            return ""
        result = mlx_whisper.transcribe(samples, path_or_hf_repo=HEAR, language="en",
            temperature=0.0, condition_on_previous_text=False, sample_len=16)
        return result["text"].strip()
    return hear(samples, language)


def speak(text, speed=1.0):
    global voice
    import torch
    from transformers import AutoTokenizer, VitsModel

    if voice is None:
        voice = (AutoTokenizer.from_pretrained(KHMER), VitsModel.from_pretrained(KHMER))
    tokenizer, model = voice
    model.speaking_rate = min(2.0, max(0.5, speed))
    inputs = tokenizer(text[:600], return_tensors="pt")
    with torch.no_grad():
        wav = model(**inputs).waveform[0].numpy()
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(model.config.sampling_rate)
        out.writeframes((np.clip(wav, -1, 1) * 32767).astype(np.int16).tobytes())
    return buffer.getvalue()


class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        if not TOKEN or self.headers.get("X-Token") != TOKEN:
            self.send_error(403)
            return
        started = time.perf_counter()
        try:
            body = self.rfile.read(int(self.headers["Content-Length"]))
            path, _, language = self.path.partition("?language=")
            if path == "/warm":
                # One second of silence loads the model while the user is still talking.
                hear(np.zeros(16000, np.float32), language)
                kind, reply = "application/json", b"{}"
            elif path in ("/transcribe", "/wake"):
                kind, reply = "application/json", json.dumps({"text": transcribe(body, language, wake=path == "/wake")}).encode()
            else:
                request = json.loads(body)
                kind, reply = "audio/wav", speak(str(request["text"]), float(request.get("speed", 1)))
        except Exception as error:
            print(f"speech failed: {error!r}", file=sys.stderr, flush=True)
            self.send_error(500)
            return
        if path in ("/transcribe", "/speak", "/wake", "/warm"):
            print(f"speech {path} succeeded in {time.perf_counter()-started:.2f}s", file=sys.stderr, flush=True)
        self.send_response(200)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(reply)))
        self.end_headers()
        self.wfile.write(reply)

    def log_message(self, *args):
        pass


def main():
    server = HTTPServer(("127.0.0.1", 0), Handler)

    # The app holds our stdin open; when it closes, stop and free the memory.
    def watch_parent():
        sys.stdin.read()
        os._exit(0)

    threading.Thread(target=watch_parent, daemon=True).start()
    print(f"READY {server.server_port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
