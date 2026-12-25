# KdmvPets

Mochi is a desktop pet for Windows. Keep Mochi company while you work, set a focus timer, or ask for a reminder. The pet and built-in timers work without an AI model or API key.

## Get started

### Install on Windows

Quit any running copy from the tray, then open `KdmvPets-Setup-1.0.5-x64.exe`. Setup installs for your Windows account and adds a Start menu shortcut. To uninstall, open Settings > Apps > Installed apps.

### Run a portable build

Extract the entire Windows ZIP into a folder you plan to keep. Open `KdmvPets.exe` inside the extracted folder. Keep the executable with its supporting files.

To launch Mochi when you sign in, right-click the pet or its system tray icon and check **Start with Windows**. Uncheck it to stop automatic launches. If you move the app, turn startup off before moving it and back on from the new location.

### Run from source

Install [Node.js](https://nodejs.org/) with npm and download or clone this repository. Open a terminal in the project folder and run the following commands.

```sh
npm ci
npm start
```

On Windows, you can also double-click `start.bat`. It runs `npm install` if the dependencies folder is missing.

## Controls

| Action | Control |
| --- | --- |
| Pet Mochi | Click or rub the pointer back and forth over the pet |
| Move or toss Mochi | Drag and release, or flick to throw |
| Open or close chat | Double-click Mochi or press **Ctrl+Alt+P** |
| Hide or show Mochi | **Ctrl+Alt+H** |
| Open settings or quit | Right-click Mochi or the tray icon |

## Make Mochi yours

- **Look** lets you choose a pet, colour, accessory and size. Switch off **3D look** for a flat 2D pet.
- **Movement** controls how active Mochi is and whether the pet follows your mouse.
- **Play and care** includes snacks, tricks and a ball game. Caring for Mochi, finishing tasks and completing focus sessions build friendship and unlock outfits.
- **Alerts and power → Power** controls when Mochi runs out of energy and how long naps last. **Quiet mode** silences chatter and sounds while keeping visual alerts.
- **Weather** adds seasonal effects across the desktop. Clicks pass through them. Choose **Off** for a clear screen.

Press 🎨 in the chat panel (or right-click, **Look**, **Customize**) to change the pet's name, shape, colour, accessory and size.

Power behaves like real energy. It drains slowly while Mochi is awake (about 4 hours from full, faster when hungry), and playing, games and active tricks use it up. When worn out, Mochi will not play and naps (in a nightcap, dreaming) for about 5 minutes. Food restores a little.

## Everyday helpers

For a quick reminder, type a message in chat and press **3m**, **5m**, **10m** or **30m**. You can snooze the alert when it appears.

Open **Helpers** for a stopwatch, focus sessions, to-dos and favourite apps, files or folders. **Today** shows your focus minutes, completed tasks and glasses of water. Under **Alerts and power**, you can enable stretch, water and eye-rest reminders.

With chat set up, try asking Mochi to do something specific.

- “Remind me in 10 minutes to drink water.”
- “Wake me at 07:00 every day.”
- “Add buy rice to my list.”
- “Open calculator.”
- “Remember that I like iced coffee.”

## Set up AI chat

1. Install [Ollama](https://ollama.com/) and download a model that fits your PC. Run `ollama list` to check which models are installed.
2. Open **AI** in the right-click menu and select a model. KdmvPets connects to Ollama at `127.0.0.1:11434` and tries to start it when needed.
3. Double-click Mochi and send a message. To use Gemini, OpenAI or OpenRouter, open the gear in chat and add a provider key.

**Local first** is the default. If Ollama fails, regular chat can fall back to a configured online provider. Mochi tells you when that happens. For local chat, choose **AI → AI brain → Local only (Ollama)** and select a locally installed model. Ollama models marked **runs online** use a remote service.

### What gets shared

| Feature | Data used |
| --- | --- |
| Chat and memory | The answering provider receives your message and saved facts. Remove facts under **What I remember**. |
| Clipboard | Copy text and choose **→KH**, **→EN**, **Sum up** or **Explain**. These actions use Ollama under **Local first**. Selecting an online provider explicitly sends it the text. |
| File summary | The file button summarises up to the first 4,000 characters of a text file. It follows the same provider rules as clipboard actions. |
| Screen question | The eyes button captures the display Mochi is on and sends one image to a vision-capable Ollama model. KdmvPets does not save the screenshot. |

### Voice

Voice chat runs on your computer. Press **Ctrl+Alt+V** (**⌘⌥V** on a Mac) or the mic button, and choose your spoken language under **I speak**. The system voice reads English replies. Turn on **Listen for “Hey Mochi”** in the menu to start talking without a key press; the microphone then stays on, and speech is checked on your computer.

On Apple silicon, microphone input and the Khmer voice need a Python environment in the app's data folder (`speech/venv`) with `mlx-whisper`, `transformers` and `torch`, plus the models `mlx-community/whisper-large-v3-turbo`, `Thareah/Tha-ASR` and `facebook/mms-tts-khm` (non-commercial licence). The speech server never goes online.

## Test and build

Run these commands from the project folder after installing dependencies.

| Command | Result |
| --- | --- |
| `npm test` | Runs the Node.js test suite |
| `npm run build` | Packages the app on Windows and prints the executable and ZIP paths |
| `npm run build:installer` | Creates a setup EXE in `dist/` on Windows x64 with Inno Setup 6.3+ |

The build writes an unpacked app and `KdmvPets-<version>-win-<arch>.zip` under `dist/`. It includes Electron and the app’s runtime dependencies. Ollama models, the optional VoxCPM Python environment and personal voice samples are separate.

### Project layout

| Path | Responsibility |
| --- | --- |
| `src/main.js` | Windows, tray menus, shortcuts, startup, reminders and saved state |
| `src/brain.js` | Pet needs and moods |
| `src/ai.js` and `src/tools.js` | Model requests and actions Mochi can perform |
| `src/speech.js` and `src/voxcpm.js` | Speech integrations |
| `src/renderer/` | Chat interface, pet animations and weather |
| `scripts/build.js` | Portable Windows packaging |

## License

[MIT](LICENSE)

## Mac

The Mac app has to be built on macOS. On GitHub, open **Actions**, choose **Build apps** and press **Run workflow**, then download the zip for your Mac (macos-latest is for Apple Silicon, macos-15-intel for Intel). On a Mac you can also run `npm ci` and `npm run build`.

The app is not notarised by Apple, so the first time macOS blocks it: open **System Settings**, **Privacy & Security**, and press **Open Anyway**.
