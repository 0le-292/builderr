// Electron entry for scripts/draft-shot.mjs: opens the draft page given in WB_DRAFT.
const { app, BrowserWindow } = require('electron');

app.whenReady().then(() => {
  const win = new BrowserWindow({ width: 1440, height: 1000, show: true, backgroundColor: '#000000' });
  win.setMenuBarVisibility(false);
  win.loadFile(process.env.WB_DRAFT);
});
