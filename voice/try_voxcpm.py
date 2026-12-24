"""Make one Khmer and one English sample with VoxCPM2 and time them.

Run:  .venv-voice\\Scripts\\python.exe voice\\try_voxcpm.py
The samples are written to voice\\samples\\.
"""
import os
import time
from pathlib import Path

os.environ.setdefault("HF_HUB_OFFLINE", "1")  # the model is already downloaded

import soundfile as sf
import torch
from voxcpm import VoxCPM

STYLE = "(A cute little cartoon creature, high, soft and cheerful voice)"
SAMPLES = {
    "khmer": "សួស្តី! ខ្ញុំឈ្មោះ ម៉ូជី។ ថ្ងៃនេះអ្នកសុខសប្បាយទេ?",
    "english": "Hi! I'm Mochi. Did you drink some water today?",
}

out = Path(__file__).parent / "samples"
out.mkdir(exist_ok=True)

print("GPU:", torch.cuda.is_available(), flush=True)
start = time.time()
model = VoxCPM.from_pretrained("openbmb/VoxCPM2", load_denoiser=False, optimize=False)
print(f"load: {time.time() - start:.1f} s", flush=True)

for name, text in SAMPLES.items():
    start = time.time()
    torch.manual_seed(42)  # the same voice every run
    wav = model.generate(text=STYLE + text, cfg_value=2.0, inference_timesteps=10)
    seconds = time.time() - start
    rate = model.tts_model.sample_rate
    sf.write(out / f"{name}.wav", wav, rate)
    print(f"{name}: {seconds:.1f} s to make {len(wav) / rate:.1f} s of audio", flush=True)

if torch.cuda.is_available():
    print(f"peak graphics memory: {torch.cuda.max_memory_allocated() / 1024**3:.1f} GB")
