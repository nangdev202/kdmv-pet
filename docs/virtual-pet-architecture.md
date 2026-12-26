# Po production architecture and workflow

## Design
Electron main process owns local state, permissions, lifecycle, timers, OS statistics, Calendar, and AI routing. The renderer is isolated behind preload IPC; it owns Three.js animation, the Khmer chat UI, gaze and sound playback. Po uses the approved Panda GLB with 34 skeletal clips; motion synchronizes horizontal travel with walk cadence and grounding. Other animals are not active in this release.

## Chat flow
Wake microphone -> local short English recognition -> match Po/Hey Po/Hi Po -> cached spoken greeting -> Khmer/English question recording -> local speech recognition -> local live replies -> stable-answer cache -> Ollama -> optional online AI fallback. A failed AI request after a tool action is not retried through another provider. Dynamic questions always read current state. Private credential-shaped exchanges are excluded from local text history. Raw audio is not persisted.

## Local memory and data flow
`answer-cache.ts` normalizes exact stable queries by language, expires them after 30 days, and limits storage to 120 answers. Recent chat history holds 400 text messages; action names are retained for successful responses. Only recent conversation context and explicit remembered facts are supplied to an AI. Daily care aggregates are retained for 60 days. Save writes use a temporary file and atomic rename. Existing user-data directories and stable app identifiers preserve upgrades. No new database dependency is required.

`voice-cache.ts` stores locally generated small reusable clips using a hashed key and evicts old generated WAVs at 12 MB. `voice/local_speech_server.py` provides local ASR and Khmer TTS; old VoxCPM source is archived, not packaged. `calendar.ts` limits upcoming events and deduplicates reminders; `calendar-helper.swift` uses macOS EventKit only after explicit calendar connection, and refreshes every 15 minutes when connected. Fixed dates work offline; personal event integration requires OS permission.

## Pet behavior
Energy, food and happiness drive moods. Walking, running, dancing and play drain energy; eating boosts satisfaction; rest recovers energy. Po uses daytime short rests (5–15 seconds), and configurable long night sleep (22:00–06:00 default) that explicit wake words or clicks interrupt. Nighttime autonomous chatter is suppressed; explicit alarms and calendar notifications stay visible. Local day and time control rotating check-in questions. Music mood detection uses a local heuristic, not lyric reproduction or recording.

## Build and release
`scripts/compile.ts` copies only live runtime assets, transpiles TS, compiles optional EventKit helper on macOS and bundles local GLB loader. `scripts/build.ts` creates Po.app and signed ZIP from runtime and dependencies. It does not package credentials, old prototype assets or model archives. `scripts/animate-panda.mjs` requires an independent target and explicit overwrite if the target already exists. Keep approved source and rendered assets separately.

The production app does not import the prototype quadruped controller, viewer, shaders or SQLite experiments. Their principles (needs-based behavior, safe persistence, deterministic tests) remain valuable for a later multi-animal design. Do not replace Panda's approved rig with the prototype quadruped.
