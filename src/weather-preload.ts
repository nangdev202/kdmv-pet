import { contextBridge, ipcRenderer } from 'electron';
contextBridge.exposeInMainWorld('weatherEffects', {
  onStep: (handler: (step: {x: number; direction: number; running: boolean}) => void) =>
    ipcRenderer.on('snow-step', (_event, step) => handler(step)),
});
