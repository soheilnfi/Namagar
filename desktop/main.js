// Thin desktop shell. It loads the deployed web app (NAMAGAR_URL), keeps navigation on that origin, opens
// other links in the system browser, and remembers the window size. No Node access inside the page.
const { app, BrowserWindow, shell, globalShortcut, session } = require("electron");
const path = require("node:path");
const fs = require("node:fs");

const URL_ = process.env.NAMAGAR_URL || "https://namagar.ir";
const ORIGIN = new URL(URL_).origin;
const stateFile = path.join(app.getPath("userData"), "window.json");
const loadState = () => { try { return JSON.parse(fs.readFileSync(stateFile, "utf8")); } catch { return { width: 1400, height: 900 }; } };

function create() {
  const st = loadState();
  const win = new BrowserWindow({ ...st, minWidth: 900, minHeight: 600, backgroundColor: "#0f0f0f", title: "Namagar", autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, preload: path.join(__dirname, "preload.js") } });
  win.loadURL(URL_);
  win.webContents.setWindowOpenHandler(({ url }) => { if (new URL(url).origin !== ORIGIN) shell.openExternal(url); return { action: new URL(url).origin === ORIGIN ? "allow" : "deny" }; });
  win.webContents.on("will-navigate", (e, url) => { if (new URL(url).origin !== ORIGIN) { e.preventDefault(); shell.openExternal(url); } });
  win.on("close", () => fs.writeFileSync(stateFile, JSON.stringify(win.getBounds())));
  return win;
}

app.whenReady().then(() => {
  // only notifications are granted; camera, microphone, location etc. are refused
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(perm === "notifications" && new URL(wc.getURL()).origin === ORIGIN));
  let win = create();
  // Ctrl/Cmd+Shift+N brings the window forward from anywhere
  globalShortcut.register("CommandOrControl+Shift+N", () => { if (win.isDestroyed()) win = create(); win.show(); win.focus(); });
  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) win = create(); });
});
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
app.on("will-quit", () => globalShortcut.unregisterAll());
