"""Offline self-check. Run with Po's installed speech virtual environment."""
import importlib.util
import os
import sys
from pathlib import Path
os.environ["HF_HUB_OFFLINE"] = "1"
required = ("mlx_whisper", "numpy", "torch", "transformers")
missing = [name for name in required if importlib.util.find_spec(name) is None]
print("Local speech:", "ready" if not missing else "missing " + ", ".join(missing))
if missing:
    sys.exit(1)
if "--sample" in sys.argv:
    import local_speech_server
    target = Path(sys.argv[sys.argv.index("--sample") + 1])
    target.write_bytes(local_speech_server.speak("បាទ ខ្ញុំស្តាប់។"))
    print("Wrote offline Khmer sample:", target)
