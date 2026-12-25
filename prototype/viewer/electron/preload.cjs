const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  setClickThrough: (on) => ipcRenderer.send('click-through', on),
  quit: () => ipcRenderer.send('quit'),
  onCursor: (listener) => {
    const handle = (_event, x, y) => listener(x, y);
    ipcRenderer.on('cursor', handle);
    return () => ipcRenderer.removeListener('cursor', handle);
  },
});
