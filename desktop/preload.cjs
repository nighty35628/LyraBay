const { contextBridge, ipcRenderer } = require("electron");
ipcRenderer.on("lyrabay-action", (_, action) =>
  window.dispatchEvent(new CustomEvent("lyrabay-action", { detail: action })),
);
contextBridge.exposeInMainWorld(
  "lyra",
  Object.freeze({
    invoke: (message) => ipcRenderer.invoke("lyrabay", message),
  }),
);
