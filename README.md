# KdmvPets

Mochi, a desktop pet with moods and a local AI assistant.

## Run

Double-click `start.bat`, or:

```
npm install
npm start
```

## AI brain

Mochi uses your local [Ollama](https://ollama.com) first, and starts it if needed. You can also add a Gemini, OpenAI or OpenRouter API key (open chat, press the gear). With **Local first** (the default) an online service is used only when the local AI fails, and Mochi says so. Online services receive your chat and may charge for it.

## Alerts

Press 3m, 5m, 10m or 30m in the chat panel (text in the box becomes the message), or right-click, **Alert me in**. Alerts chime and can be snoozed.

## Voice

| Feature | Needs |
| --- | --- |
| Reads English replies aloud (Windows voice) | Nothing |
| Khmer voice, natural voices, listening | A KiriTTS API key with API access ([get one](https://www.kiritts.com/dashboard/api)) |

Open chat, press the gear button and paste the key. It is stored encrypted on this PC. Then press the microphone button or Ctrl+Alt+V and talk; recording stops when you stop talking.

The right-click menu sets the language you speak (Khmer by default), the voice, and whether replies are spoken. With a key, reply text and your recordings are sent to KiriTTS and use its credits.

For Khmer messages Mochi uses a local `gemma4` model if installed, because small models write poor Khmer.

## Look

Right-click to choose a colour and an accessory. Mochi is 3D (drawn in code with three.js, in `src/renderer/pet3d.js`). Untick **3D look** in the right-click menu for the flat 2D version.

## Helper features

- **Status:** power, battery (on laptops), CPU, RAM and time, shown in the chat box and when you hover over the tray icon.
- **Sleep:** naps after 5 minutes without input (1 minute at night) and wakes when you return.
- **Alerts:** battery plugged in, unplugged, low (20% and 10%) and full; memory nearly full; stretch and water reminders.
- **Focus timer:** 15, 25 or 50 minutes, followed by a 5 minute break.
- **Reminders:** set them in chat, cancel them from the menu.

All of these can be switched from the right-click menu.

## Moods and moves

Mochi winks, jumps, dances, spins, stretches, yawns, runs and looks around on its own. **Activity** in the right-click menu sets how often: Calm (default), Normal or Lively. Pet it several times for a shy face, shake it while dragging to make it dizzy, or pick a move from **Do a trick**.

## More

- **Copied text:** copy anything, then press **→KH**, **→EN**, **Sum up** or **Explain**. Under **Local first** this stays on your PC.
- **To-do list:** say "add buy rice to my list", or type it and press 📝. Tick items off in the right-click menu.
- **Friendship level:** grows when you care for Mochi, finish tasks and complete focus sessions.
- **Game:** press ✊ in the chat panel.

## Power

Left alone for 3 minutes, Mochi runs out of power, naps for 15 to 30 seconds (in a nightcap, dreaming) and wakes up full. Petting, feeding, chatting or dragging fills it at once. Change the times or turn naps off under **Power** in the right-click menu, which also has **Today** (a daily summary) and **Open** (quick app launcher).

## Alarms, snacks, eyes

Say "wake me at 07:00 every day" to set an alarm (cancel it under **Reminders**). **Feed** offers four snacks. An optional 20-minute eye rest reminder is under **Alerts and sleep**.

## Size, quiet and hiding

The right-click menu has **Size** and **Quiet mode** (no sounds, speech or chatter; alerts you set still show). Ctrl+Alt+H hides or shows the pet. Say "call yourself Bubu" to rename it.

## Shapes and play

**Pet** in the right-click menu switches between Sprout, Cat, Bunny and Bear. Flick the pet to throw it; a hard hit makes it dizzy. **Follow my mouse** makes it trot after the cursor.

## Outfits and startup

Rub the mouse back and forth over the pet to stroke it. A Santa hat appears in late December (turn off **Holiday outfits** under Accessory). A crown unlocks at friendship level 3 and a wizard hat at level 5. **Start with Windows** is in the right-click menu.

## Memory and files

Say "remember that I like iced coffee"; delete facts under **What I remember**. Saved facts are sent to whichever AI answers you, including an online one if you use it. In chat, the file button summarises a text file (first 4000 characters).

## Menu, ball and water

The right-click menu is grouped: Play and care, Helpers, Look, Movement, Alerts and power, Voice and AI. **Play ball** tosses a ball around. Water reminders have a **Drank one** button, and **Today** counts your glasses.

## Weather

Snow, rain, blossom petals or autumn leaves fall across the screen; clicks pass straight through. It follows the season by default: change or turn it off under **Weather** in the right-click menu. Mochi wears a scarf in snow and holds an umbrella in rain.

## Look at my screen

In chat, type a question (or nothing) and press the eyes button. Mochi takes one picture of the screen and asks a local Ollama model that can see images, such as `gemma4`. The picture is not saved and never goes online. **Fireworks** show on New Year and Khmer New Year, or choose them under **Weather**.

## Helpers

Answers have a **Copy** button. Under **Helpers**: **Brief me** (also shown on the first start each day), a stopwatch, and **Favourites**, your own files, folders and apps, which you can also open by asking.

## Controls

| Do this | What happens |
| --- | --- |
| Click Mochi | Pet them |
| Double-click Mochi, or Ctrl+Alt+P | Open or close chat |
| Drag | Pick them up and drop them |
| Right-click (pet or tray icon) | Feed, play, sleep, walking, AI model, quit |

## Ask things like

- "Remind me in 10 minutes to drink water"
- "Open calculator"
- "Search the web for Angkor Wat opening hours"
- "How much memory is my PC using?"

## Files

| File | Job |
| --- | --- |
| `src/main.js` | Window, movement, tray, reminders, saving |
| `src/brain.js` | Needs and moods |
| `src/ai.js` | Talks to Ollama |
| `src/kiri.js` | KiriTTS speech and listening |
| `src/tools.js` | What the AI may do on your PC (add new abilities here) |
| `src/renderer/` | The pet's drawing, animations and chat box |

Run tests with `npm test`.
