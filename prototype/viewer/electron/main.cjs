// Minimal desktop shell: a frameless, transparent, always-on-top window for the built viewer.
const { app, BrowserWindow, ipcMain, screen } = require('electron');
const path = require('node:path');

app.whenReady().then(() => {
  const win = new BrowserWindow({
    width: 900,
    height: 640,
    frame: false,
    transparent: true, // must be set at creation; the page decides what is actually see-through
    hasShadow: false,
    alwaysOnTop: true,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true },
  });
  ipcMain.on('click-through', (_event, on) => win.setIgnoreMouseEvents(Boolean(on), { forward: true }));
  ipcMain.on('quit', () => app.quit());
  win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));

  // The page only sees the mouse over itself, so send it the screen cursor (30 times a second, when it moves).
  let last = '';
  const feed = setInterval(() => {
    const cursor = screen.getCursorScreenPoint();
    const bounds = win.getContentBounds();
    const x = cursor.x - bounds.x, y = cursor.y - bounds.y;
    if (`${x},${y}` === last) return;
    last = `${x},${y}`;
    win.webContents.send('cursor', x, y);
  }, 33);
  win.on('closed', () => clearInterval(feed));
});
app.on('window-all-closed', () => app.quit());
