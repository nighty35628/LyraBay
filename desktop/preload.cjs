const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld(
  "lyra",
  Object.freeze({
    invoke: (message) => ipcRenderer.invoke("lyrabay", message),
  }),
);
