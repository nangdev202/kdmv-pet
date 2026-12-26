# Verification and release checklist

## Automated
- `npm run typecheck`; `npm test` (includes production and retained prototype logic tests).
- Confirm the shipped GLB contains 34 animations. Review PNG/ICNS and package metadata.
- Build `Po.app` and ZIP; validate the bundle signature and that its runtime includes local speech script, wake clip and macOS Calendar helper.
- Test stable-repeat answer caching, changing live values, credential exclusion, bounded chat and voice caches, time-of-day prompts, weekend variation, calendar duplicate/expiry checks and night schedule.

## Live
- Open a single Po instance. Verify startup with the Panda only; no grass attached; snow and stationary scene.
- Test walk/turn/stop, sit then stand before moving, sleep/wake, eat and mood transitions.
- Speak Po/Hey Po/Hi Po in a real microphone; await Khmer acknowledgment then ask a simple question. Test English and Khmer replies.
- Try live battery, display brightness, CPU/RAM and date/time. Test a repeat question, restart Po and repeat. Test new Khmer/English AI prompts through existing Ollama locally; online fallback only when selected.
- Approve Calendar permission using the Settings button, verify upcoming calendar event appears only once and disconnect clears its local cache. Public Christmas/New Year fixed dates require no network.
- Verify Mac Audio permission, playlist and microphone options separately and combined. Test sad and upbeat inputs locally.
- Check 22:00–06:00 night sleep and click/voice wake; day short rest; startup-at-login selection.
- Verify user-data path is permanent, and generated voice cache opens from Settings. Backup previous application before installation.

## Known limitations
Calendar permission/end-to-end external events must be confirmed by the owner on their Mac. General third-party notification-center alerts are not integrated. Music mood recognition is an estimate. Gemini can be rate-limited (429/503); local voice, direct replies and Ollama remain available. Runtime RAM is higher with Electron/3D/local AI; do not promise a hard 250 MB limit. Windows and intel artifacts require their own live verification.
