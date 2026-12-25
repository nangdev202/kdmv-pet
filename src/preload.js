const { contextBridge, ipcRenderer } = require('electron');

const CHANNELS = ['state', 'look', 'walk', 'react', 'alert', 'partial', 'open-chat', 'ask', 'music', 'listen', 'open-key', 'open-look', 'badge', 'usage'];

contextBridge.exposeInMainWorld('pet', {
  on(channel, handler) {
    if (CHANNELS.includes(channel)) ipcRenderer.on(channel, (_event, payload) => handler(payload));
  },
  ready: () => ipcRenderer.send('ready'),
  copy: (text) => ipcRenderer.send('copy', text),
  menu: () => ipcRenderer.send('menu'),
  customize: (key, value) => ipcRenderer.send('customize', key, value),
  battery: (value) => ipcRenderer.send('battery', value),
  care: (action) => ipcRenderer.send('care', action),
  drag: (on) => ipcRenderer.send('drag', on),
  ignoreMouse: (ignore) => ipcRenderer.send('ignore-mouse', ignore),
  chatOpen: (open) => ipcRenderer.send('chat-open', open),
  chat: (message) => ipcRenderer.invoke('chat', message),
  musicList: () => ipcRenderer.invoke('music-list'),
  musicTrack: (name) => ipcRenderer.invoke('music-track', name),
  musicState: (playing) => ipcRenderer.send('music-state', playing),
  singVoice: (words) => ipcRenderer.invoke('sing-voice', words),
  speak: (text, trying) => ipcRenderer.invoke('speak', text, trying),
  warmVoice: () => ipcRenderer.send('warm-voice'),
  setSetting: (key, value) => ipcRenderer.send('set-setting', key, value),
  wakeCheck: (wav) => ipcRenderer.invoke('wake-check', wav),
  transcribe: (wav) => ipcRenderer.invoke('transcribe', wav),
  saveKey: (service, key) => ipcRenderer.invoke('save-key', service, key),
  openKeyPage: (service) => ipcRenderer.send('open-key-page', service),
  look: (question) => ipcRenderer.invoke('look', question),
  file: () => ipcRenderer.invoke('file'),
  clip: (kind) => ipcRenderer.invoke('clip', kind),
  addTask: (text) => ipcRenderer.send('add-task', text),
  timer: (minutes, text) => ipcRenderer.send('timer', minutes, text),
});
