/* AI 画廊 Launcher · Electron 主进程
 * 职责：启动/停止本地 Next.js Web 服务，打开浏览器查看画廊，打开 pics 文件夹，一键自动整理。
 */
const { app, BrowserWindow, ipcMain, shell } = require("electron");
const { spawn } = require("node:child_process");
const path = require("node:path");
const fs = require("node:fs");
const http = require("node:http");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const PORT = Number(process.env.PORT || 3100);
const URL_BASE = `http://127.0.0.1:${PORT}`;
const PICS_DIR = path.join(PROJECT_ROOT, "pics");
const NEXT_BIN = path.join(PROJECT_ROOT, "node_modules", "next", "dist", "bin", "next");
const NODE_BIN = process.env.NODE_BIN || "node";

let win = null;
let serverProc = null;
let buildProc = null;

let state = {
  state: "idle", // idle | building | starting | running | stopping | error
  message: "",
  port: PORT,
  url: URL_BASE,
  external: false,
  stats: null,
};

function setState(patch) {
  state = { ...state, ...patch };
  if (win && !win.isDestroyed()) win.webContents.send("state", state);
}
function log(line) {
  if (win && !win.isDestroyed()) win.webContents.send("log", String(line));
}

function probe() {
  return new Promise((resolve) => {
    const req = http.get(URL_BASE + "/api/gallery", { timeout: 1200 }, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on("error", () => resolve(false));
    req.on("timeout", () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForUp(ms = 60000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await probe()) return true;
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

async function fetchStats() {
  try {
    const res = await fetch(URL_BASE + "/api/gallery");
    if (!res.ok) return null;
    const j = await res.json();
    return j.stats || null;
  } catch {
    return null;
  }
}

function runBuild() {
  return new Promise((resolve, reject) => {
    setState({ state: "building", message: "首次启动：正在构建前端（只需一次）…" });
    const p = spawn(NODE_BIN, [NEXT_BIN, "build"], { cwd: PROJECT_ROOT, env: { ...process.env } });
    buildProc = p;
    p.stdout.on("data", (d) => log(d.toString()));
    p.stderr.on("data", (d) => log(d.toString()));
    p.on("exit", (code) => {
      buildProc = null;
      if (code === 0) resolve();
      else reject(new Error("构建失败，退出码 " + code));
    });
    p.on("error", (e) => {
      buildProc = null;
      reject(e);
    });
  });
}

async function startServer() {
  if (["building", "starting", "stopping"].includes(state.state)) return state;

  // 已有服务在运行 → 直接连接
  if (await probe()) {
    const stats = await fetchStats();
    setState({ state: "running", message: state.external ? "检测到已有服务在运行" : "Web 服务运行中", stats });
    return state;
  }
  if (state.state === "running") {
    setState({ state: "idle", message: "服务未运行", stats: null });
  }

  if (!fs.existsSync(NEXT_BIN)) {
    setState({ state: "error", message: "未找到 next 依赖，请先在项目目录执行 npm install" });
    return state;
  }

  try {
    if (!fs.existsSync(path.join(PROJECT_ROOT, ".next", "BUILD_ID"))) {
      log("[launcher] 未找到生产构建，开始 next build …\n");
      await runBuild();
    }
  } catch (e) {
    setState({ state: "error", message: String(e.message || e) });
    return state;
  }

  setState({ state: "starting", message: "正在启动 Web 服务…", external: false });
  const p = spawn(NODE_BIN, [NEXT_BIN, "start", "-p", String(PORT)], {
    cwd: PROJECT_ROOT,
    env: { ...process.env, PORT: String(PORT) },
  });
  serverProc = p;
  p.stdout.on("data", (d) => log(d.toString()));
  p.stderr.on("data", (d) => log(d.toString()));
  p.on("error", (e) => {
    if (serverProc === p) serverProc = null;
    setState({ state: "error", message: "启动失败：" + (e.message || e) });
  });
  p.on("exit", (code) => {
    if (serverProc === p) {
      serverProc = null;
      if (state.state !== "stopping") setState({ state: "idle", message: "服务已停止", stats: null });
    }
  });

  const ok = await waitForUp(60000);
  if (ok) {
    const stats = await fetchStats();
    setState({ state: "running", message: "Web 服务运行中", stats, external: false });
  } else {
    setState({ state: "error", message: "启动超时，请查看下方日志" });
  }
  return state;
}

async function stopServer() {
  if (state.external) {
    setState({ message: "该服务由外部进程启动，无法从此处停止" });
    return state;
  }
  const p = serverProc;
  if (!p) {
    setState({ state: "idle", message: "服务未运行", stats: null });
    return state;
  }
  setState({ state: "stopping", message: "正在停止服务…" });
  await new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (!done) {
        done = true;
        resolve();
      }
    };
    p.once("exit", finish);
    try {
      if (process.platform === "win32") spawn("taskkill", ["/PID", String(p.pid), "/T", "/F"]);
      else p.kill("SIGTERM");
    } catch {
      try {
        p.kill();
      } catch {
        /* ignore */
      }
    }
    setTimeout(finish, 3000);
  });
  if (serverProc === p) serverProc = null;
  setState({ state: "idle", message: "服务已停止", stats: null });
  return state;
}

function killChildren() {
  for (const p of [serverProc, buildProc]) {
    if (!p) continue;
    try {
      if (process.platform === "win32") spawn("taskkill", ["/PID", String(p.pid), "/T", "/F"]);
      else p.kill("SIGTERM");
    } catch {
      /* ignore */
    }
  }
}

/* ---------------- 窗口 ---------------- */
function createWindow() {
  win = new BrowserWindow({
    width: 980,
    height: 720,
    minWidth: 840,
    minHeight: 620,
    frame: false,
    backgroundColor: "#070a10",
    show: false,
    title: "AI 画廊 Launcher",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  win.loadFile(path.join(__dirname, "index.html"));
  win.once("ready-to-show", () => win.show());
  win.on("closed", () => {
    win = null;
  });
}

/* ---------------- IPC ---------------- */
ipcMain.handle("launcher:get-state", () => state);
ipcMain.handle("launcher:start", () => startServer());
ipcMain.handle("launcher:stop", () => stopServer());
ipcMain.handle("launcher:open", async () => {
  await shell.openExternal(URL_BASE);
  return true;
});
ipcMain.handle("launcher:open-pics", async () => {
  try {
    fs.mkdirSync(PICS_DIR, { recursive: true });
    await shell.openPath(PICS_DIR);
    return true;
  } catch {
    return false;
  }
});
ipcMain.handle("launcher:organize", async () => {
  try {
    const res = await fetch(URL_BASE + "/api/organize", { method: "POST" });
    const j = await res.json();
    const stats = await fetchStats();
    setState({ stats });
    return j;
  } catch (e) {
    return { ok: false, error: String(e && e.message ? e.message : e) };
  }
});
ipcMain.on("window:minimize", () => {
  if (win) win.minimize();
});
ipcMain.on("window:close", () => {
  app.quit();
});

/* ---------------- 生命周期（单实例 + 与启动器绑定） ---------------- */
const gotLock = app.requestSingleInstanceLock();

if (!gotLock) {
  // 已经有一个启动器在跑 → 直接把那个窗口唤到前台，不重复启动服务
  app.quit();
} else {
  app.on("second-instance", () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
    }
  });

  app.whenReady().then(() => {
    createWindow();

    win.webContents.once("did-finish-load", async () => {
      setState({});
      startServer();

      // 冒烟测试模式：自动截图后退出（用于开发验证，不影响正常使用）
      if (process.env.LAUNCHER_SMOKE === "1") {
        const t0 = Date.now();
        while (Date.now() - t0 < 90000) {
          if (state.state === "running" || state.state === "error") break;
          await new Promise((r) => setTimeout(r, 500));
        }
        await new Promise((r) => setTimeout(r, 1800));
        try {
          const img = await win.webContents.capturePage();
          const out = process.env.LAUNCHER_SHOT || path.join(PROJECT_ROOT, ".cache", "launcher-smoke.png");
          fs.mkdirSync(path.dirname(out), { recursive: true });
          fs.writeFileSync(out, img.toPNG());
          console.log("SMOKE_SHOT " + out);
        } catch (e) {
          console.log("SMOKE_SHOT_ERR " + (e && e.message ? e.message : e));
        }
        console.log("SMOKE_STATE " + JSON.stringify({ state: state.state, message: state.message, stats: state.stats }));
        app.quit();
      }
    });
  });

  // 启动器退出 → 它拉起的 Next 服务（以及构建进程）一起结束
  app.on("before-quit", killChildren);
  app.on("will-quit", killChildren);
  app.on("window-all-closed", () => {
    killChildren();
    app.quit();
  });

  // 终端里 Ctrl+C / 被结束时也清理子进程
  process.on("SIGINT", () => {
    killChildren();
    app.quit();
  });
  process.on("SIGTERM", () => {
    killChildren();
    app.quit();
  });
  process.on("exit", killChildren);
}

