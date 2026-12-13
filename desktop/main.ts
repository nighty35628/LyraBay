import { app, BrowserWindow, Menu, ipcMain, protocol, safeStorage, session } from "electron";
import { readFile, mkdir, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  apiUrl,
  methods,
  normalize,
  parseReply,
  publicProfile,
  readServer,
  type Login,
} from "../app/src/protocol";
import type { Params } from "../app/src/types";

app.setName("LyraBay");
app.setAppUserModelId("io.github.lyrabay.LyraBay");
protocol.registerSchemesAsPrivileged([
  {
    scheme: "lyra-stream",
    privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true },
  },
]);
let main: BrowserWindow | null = null;
let account: Login | null = null;
let persisted = false;
const startPage = join(__dirname, "web", "index.html");
const home = pathToFileURL(startPage).href;
const vault = () => join(app.getPath("userData"), "connection.bin");
async function encryption() {
  if (!(await safeStorage.isAsyncEncryptionAvailable())) return false;
  return (
    process.platform !== "linux" ||
    !["basic_text", "unknown"].includes(safeStorage.getSelectedStorageBackend())
  );
}
async function save(value: Login) {
  if (!(await encryption())) return false;
  const envelope = await safeStorage.encryptStringAsync(JSON.stringify(value));
  await mkdir(app.getPath("userData"), { recursive: true, mode: 0o700 });
  await writeFile(vault() + ".new", envelope, { mode: 0o600 });
  await rename(vault() + ".new", vault());
  return true;
}
async function restore() {
  let data;
  try {
    data = await readFile(vault());
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw Error("keychain");
  }
  if (!(await encryption())) throw Error("keychain");
  const { result, shouldReEncrypt } = await safeStorage.decryptStringAsync(data);
  const parsed = normalize(JSON.parse(result));
  if (shouldReEncrypt) await save(parsed);
  persisted = true;
  return parsed;
}
async function handle(args: Record<string, unknown>) {
  switch (args.action) {
    case "session":
      account ??= await restore();
      return account && publicProfile(account, persisted);
    case "login": {
      const candidate = normalize({
        address: String(args.address || ""),
        user: String(args.user || ""),
        password: String(args.password || ""),
      });
      const result = parseReply(await (await readServer(candidate, "ping")).json());
      persisted = await save(candidate);
      if (!persisted) await rm(vault(), { force: true });
      account = candidate;
      return publicProfile(candidate, persisted, result.serverVersion || result.version);
    }
    case "logout":
      await Promise.all([vault(), vault() + ".new"].map((path) => rm(path, { force: true })));
      account = null;
      persisted = false;
      return null;
    case "request":
      if (!account || typeof args.method !== "string" || !methods.has(args.method)) throw Error("denied");
      return (await readServer(account, args.method, args.params as Params)).json();
    case "art": {
      if (!account || typeof args.id !== "string") throw Error("denied");
      const data = await readServer(account, "getCoverArt", {
        id: args.id,
        size: Math.min(1200, Number(args.size) || 384),
      });
      const bytes = Buffer.from(await data.arrayBuffer());
      if (bytes.length > 12 * 1024 * 1024) throw Error("reply");
      return bytes.toString("base64");
    }
    default:
      throw Error("unsupported");
  }
}
async function stream(req: Request) {
  const url = new URL(req.url);
  const q = url.searchParams;
  if (
    !account ||
    url.host !== "media" ||
    url.pathname !== "/play" ||
    !q.get("id") ||
    !["GET", "HEAD"].includes(req.method)
  )
    return new Response(null, { status: 403 });
  const params: Params = { id: q.get("id")!, format: q.get("format") === "mp3" ? "mp3" : "raw" };
  if (q.has("timeOffset")) params.timeOffset = Math.max(0, Math.floor(Number(q.get("timeOffset")) || 0));
  const range = req.headers.get("Range");
  try {
    const source = await fetch(apiUrl(account, "stream", params), {
      method: req.method,
      headers: range ? { Range: range } : {},
      redirect: "error",
      credentials: "omit",
      cache: "no-store",
      signal: req.signal,
    });
    const headers = new Headers({ "Cache-Control": "no-store" });
    for (const name of ["Content-Type", "Content-Length", "Content-Range", "Accept-Ranges"]) {
      const value = source.headers.get(name);
      if (value) headers.set(name, value);
    }
    return new Response(source.body, { status: source.status, headers });
  } catch {
    return new Response(null, { status: 502 });
  }
}
function createWindow() {
  const win = new BrowserWindow({
    title: "LyraBay",
    width: 1260,
    height: 850,
    minWidth: 780,
    minHeight: 580,
    backgroundColor: "#101014",
    autoHideMenuBar: true,
    show: false,
    icon: join(__dirname, "web", "icon-512.png"),
    webPreferences: {
      preload: join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      backgroundThrottling: false,
    },
  });
  main = win;
  win.webContents.on("will-navigate", (event) => event.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-attach-webview", (event) => event.preventDefault());
  win.on("closed", () => {
    main = null;
  });
  win.once("ready-to-show", () => win.show());
  void win.loadFile(startPage);
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => {
    if (main?.isMinimized()) main.restore();
    main?.focus();
  });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    session.defaultSession.setPermissionRequestHandler((_contents, _permission, reply) => reply(false));
    session.defaultSession.setPermissionCheckHandler(() => false);
    protocol.handle("lyra-stream", stream);
    ipcMain.handle("lyrabay", async (event, args) => {
      if (
        event.sender !== main?.webContents ||
        event.senderFrame !== main.webContents.mainFrame ||
        event.senderFrame?.url !== home
      )
        return '{"failure":"denied"}';
      try {
        return JSON.stringify(await handle(args));
      } catch (error) {
        const allowed = [
          "denied",
          "missing",
          "login",
          "address",
          "unsupported",
          "server",
          "keychain",
          "reply",
        ];
        const reason = (error as Error).message;
        return JSON.stringify({ failure: allowed.includes(reason) ? reason : "connection" });
      }
    });
    createWindow();
  });
  app.on("window-all-closed", () => app.quit());
}
