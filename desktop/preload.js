// Nothing is exposed to the page except a flag so the web app can tell it runs in the desktop shell.
const { contextBridge } = require("electron");
contextBridge.exposeInMainWorld("namagarDesktop", { version: "0.1.0" });
