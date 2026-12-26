# Po · ប៉ូ
A Khmer-first animated desktop panda and smart assistant for macOS, with English support. Po stays on the desktop, looks after its own energy and moods, and helps with daily reminders and local computer questions.

## Run and install
- Development: Node.js 24, then `npm ci`, `npm start`.
- Type and regression checks: `npm run typecheck`, `npm test`.
- Production package: `npm run build`. On Apple Silicon, the output is `dist/Po-1.0.9-mac-arm64.zip` and a signed local `Po.app` under the new build folder. The signature is ad-hoc (not notarized).
- Copy the app to Applications; quit the previous version before running it. Keep the existing Application Support folder for upgrades. Do not bundle .env or API keys.
- Start at Login is selectable in the tray menu. macOS asks for microphone, system audio and Calendar permissions only when the associated feature is used. Calendar sync is opt-in.
- Windows build scripts remain available; the current release and live checks are on macOS, not Windows.

## Daily use
- Say **Po**, **Hey Po** or **Hi Po**, or double-click the panda. Po acknowledges with a short locally stored Khmer greeting; then it listens for the question.
- Chat controls and Khmer messages use ប៉ូ. English replies remain available.
- Configure break, hydration, meals, eye rest, Mac status and personal reminders; choose Khmer/English/both for spoken reminders.
- Configure night sleep hours (default **22:00–06:00**). At night Po remains asleep unless explicitly addressed or clicked; daytime automatic rests last 5–15 seconds.
- Morning, afternoon, evening and weekend prompts rotate using local date and hour. Public fixed-date celebrations are announced once per day. To read personal events, use Daily → Connect / sync Mac Calendar and approve macOS Calendar access. Subscribed calendars are supported through the user's Mac Calendar; no separate internet holiday feed is required.
- Po reacts to its own playlist or permitted mic/Mac audio. Mood detection estimates happy/energetic, calm and sad; it does not identify every song accurately. It keeps no music recording.

## Offline-first chat
1. Answer simple questions from live local data (time/date, battery, brightness, CPU, RAM, active use), without a model.
2. Reuse a safe, matching stable informational answer from local memory; never reuse a stale machine reading or re-run an earlier action.
3. For a new harder question, Auto mode uses locally installed Ollama. On this Mac: Gemma 4 12B for Khmer, Qwen 3.5 4B for English where available.
4. A configured online AI can be a fallback if the local model fails and a connection is available. Local-only mode prohibits cloud use.
5. Explicitly remembered facts, recent conversation and action names remain on disk; raw microphone audio is not saved.

## Local voice
`voice/local_speech_server.py` is the active Python server: MLX Whisper for wake words and English, Khmer-trained Tha-ASR for Khmer dictation, MMS for Khmer speech. English can use the system voice. The speech environment and cached weights are separate from the packaged app; this Mac already has them.
Use `voice/check_local_speech.py` with the existing speech venv to verify dependencies without downloading anything. The previous unused VoxCPM scripts have been archived outside the active project.
Settings → Voice offers local speech, optional Gemini, wake word, voice cache enable/disable, open folder and clear generated cache. Frequently reused generated Khmer voice clips are stored locally, with a **12 MB** cache cap. The wake acknowledgment is bundled as a 36 KB clip. No recording of the user's microphone is retained.

## Local data and limits
- Po uses Electron's user-data folder under macOS Library/Application Support. An existing legacy folder is retained during upgrade so preferences and encrypted keys survive; the Open voice cache button reveals the exact folder. 
- `pet.json`: settings, care statistics, reminders, memory, answer cache (120 entries, 30-day TTL), recent text history (400 messages), daily aggregate habit history (60 days), Calendar cache (up to 300 events for 31 days). Data is atomically replaced to reduce interrupted-save corruption.
- Voice cache: generated WAVs only, up to 12 MB. Calendar can be disconnected and its stored event cache cleared from settings.
- Keep .env private; optional API keys are not distributed. The local AI weights are large and are not included in the app ZIP. Electron/Three.js 3D and local ML models cannot guarantee a 250 MB RAM ceiling.

## Project layout
`src/` production TypeScript, `src/renderer/` chat, animation, snow and music, `voice/` local Python speech, `models/` active Panda GLB, `scripts/` type compilation/package/animation export, `test/` regression tests, `prototype/` isolated experiments for future pets (not shipped), `docs/` design and testing notes.

See [Architecture and new flow](docs/virtual-pet-architecture.md), [Verification checklist](docs/verification.md), [Prototype review](prototype/README.md) and [Panda asset notes](models/README.md).
