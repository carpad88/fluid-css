// Drivers mínimos sin dependencias: Chrome (CDP) y Firefox (WebDriver BiDi).
// WebKit necesita Playwright, que es opcional: 
//   npm i --no-save playwright && PLAYWRIGHT_SKIP_BROWSER_GC=1 npx playwright install webkit
// (la variable evita que Playwright borre de la caché navegadores de otras versiones)
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BINARIES = {
  chrome: [
    process.env.CHROME_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ],
  firefox: [
    process.env.FIREFOX_PATH,
    "/Applications/Firefox.app/Contents/MacOS/firefox",
    "/usr/bin/firefox",
  ],
};

const COMMAND_TIMEOUT = 30000;

const findBinary = (name) => BINARIES[name].find((p) => p && existsSync(p));

class Browser {
  async setHTML(bodyHtml, extraCss = "", htmlAttrs = "", frameworkCss = this.css) {
    await this.load(`<!DOCTYPE html>
<html lang="en" ${htmlAttrs}>
<head>
  <meta charset="UTF-8" />
  <style>${frameworkCss}</style>
  <style>
    @layer reset { *, *::before, *::after { box-sizing: border-box; margin: 0; } }
    ${extraCss}
  </style>
</head>
<body>${bodyHtml}</body>
</html>`);
    await this.settle();
  }

  // Allow layout & computed styles to settle
  settle() {
    return this.eval("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r())))");
  }
}

// Shared by CDP and BiDi: a spawned process plus JSON messages over a WebSocket
class SocketBrowser extends Browser {
  msgId = 0;
  pending = new Map();

  async spawn(bin, args, readyPattern) {
    this.profile = mkdtempSync(join(tmpdir(), "fluid-css-"));
    this.proc = spawn(bin, args(this.profile), { stdio: ["ignore", "ignore", "pipe"] });
    return new Promise((res, rej) => {
      let stderr = "";
      const fail = (why) => rej(new Error(`${bin}: ${why}. stderr: ${stderr}`));
      const timeout = setTimeout(() => fail("timed out starting"), 30000);
      this.proc.on("error", (e) => fail(e.message));
      this.proc.on("exit", (code) => fail(`exited early (${code})`));
      this.proc.stderr.on("data", (chunk) => {
        stderr += chunk;
        const m = stderr.match(readyPattern);
        if (!m) return;
        clearTimeout(timeout);
        res(m[1]);
      });
    });
  }

  async connect(url) {
    this.ws = new WebSocket(url);
    await new Promise((res, rej) => {
      this.ws.addEventListener("open", res, { once: true });
      this.ws.addEventListener("error", () => rej(new Error(`Cannot connect to ${url}`)), { once: true });
    });
    this.ws.addEventListener("message", ({ data }) => {
      const msg = JSON.parse(data);
      const waiting = this.pending.get(msg.id);
      if (!waiting) return;
      this.pending.delete(msg.id);
      if (msg.error) waiting.rej(new Error(msg.message ?? msg.error.message ?? msg.error));
      else waiting.res(msg.result);
    });
  }

  send(method, params = {}) {
    const id = ++this.msgId;
    return new Promise((res, rej) => {
      // A stuck browser must fail the test instead of hanging the suite
      const timeout = setTimeout(() => {
        this.pending.delete(id);
        rej(new Error(`${method} timed out after ${COMMAND_TIMEOUT} ms`));
      }, COMMAND_TIMEOUT);
      const done = (fn) => (value) => { clearTimeout(timeout); fn(value); };
      this.pending.set(id, { res: done(res), rej: done(rej) });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async close() {
    this.ws?.close();
    if (this.proc && this.proc.exitCode === null) {
      const exited = new Promise((r) => this.proc.once("exit", r));
      this.proc.kill("SIGTERM");
      await exited;
    }
    if (this.profile) rmSync(this.profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

class Chrome extends SocketBrowser {
  async start() {
    const wsUrl = await this.spawn(
      findBinary("chrome"),
      (profile) => [
        "--headless=new",
        "--disable-gpu",
        "--no-sandbox",
        "--no-first-run",
        "--disable-extensions",
        "--disable-backgrounding-occluded-windows",
        "--disable-renderer-backgrounding",
        "--remote-debugging-port=0",
        `--user-data-dir=${profile}`,
        "about:blank",
      ],
      /DevTools listening on (ws:\/\/\S+)/
    );
    const targets = await fetch(`http://127.0.0.1:${new URL(wsUrl).port}/json/list`).then((r) => r.json());
    const page = targets.find((t) => t.type === "page");
    if (!page) throw new Error("No page target found in Chrome");
    await this.connect(page.webSocketDebuggerUrl);
    await this.send("Page.enable");
    await this.send("Runtime.enable");
    // Keeps the page "visible": requestAnimationFrame never fires in a hidden one and settle() would hang
    await this.send("Emulation.setFocusEmulationEnabled", { enabled: true });
  }

  async load(html) {
    const { frameTree } = await this.send("Page.getFrameTree");
    await this.send("Page.setDocumentContent", { frameId: frameTree.frame.id, html });
  }

  async setViewport(width, height = 900) {
    await this.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  }

  async eval(expression) {
    const res = await this.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description ?? res.exceptionDetails.text);
    }
    return res.result.value;
  }
}

class Firefox extends SocketBrowser {
  async start() {
    const origin = await this.spawn(
      findBinary("firefox"),
      (profile) => ["--headless", "--no-remote", "--profile", profile, "--remote-debugging-port", "0", "about:blank"],
      /WebDriver BiDi listening on (ws:\/\/\S+)/
    );
    await this.connect(`${origin}/session`);
    await this.send("session.new", { capabilities: {} });
    const { contexts } = await this.send("browsingContext.getTree", {});
    this.context = contexts[0].context;
  }

  async load(html) {
    const url = `data:text/html;charset=utf-8;base64,${Buffer.from(html).toString("base64")}`;
    await this.send("browsingContext.navigate", { context: this.context, url, wait: "complete" });
  }

  async setViewport(width, height = 900) {
    await this.send("browsingContext.setViewport", { context: this.context, viewport: { width, height } });
  }

  async eval(expression) {
    const res = await this.send("script.evaluate", {
      expression: `(async () => JSON.stringify(await (${expression})))()`,
      target: { context: this.context },
      awaitPromise: true,
    });
    if (res.type === "exception") throw new Error(res.exceptionDetails.text);
    return res.result.value === undefined ? undefined : JSON.parse(res.result.value);
  }
}

class WebKit extends Browser {
  async start() {
    this.browser = await (await loadWebKit()).launch();
    this.page = await this.browser.newPage();
  }
  load(html) { return this.page.setContent(html); }
  setViewport(width, height = 900) { return this.page.setViewportSize({ width, height }); }
  eval(expression) { return this.page.evaluate(expression); }
  async close() { await this.browser?.close(); }
}

async function loadWebKit() {
  try {
    const { webkit } = (await import("playwright")).default;
    return existsSync(webkit.executablePath()) ? webkit : undefined;
  } catch (e) {
    if (e.code === "ERR_MODULE_NOT_FOUND") return undefined;
    throw e;
  }
}

const DRIVERS = { chrome: Chrome, firefox: Firefox, webkit: WebKit };
const isAvailable = async (name) => Boolean(name === "webkit" ? await loadWebKit() : findBinary(name));

/**
 * Navegadores a probar. Por defecto, todos los disponibles (los ausentes se marcan como omitidos).
 * FLUID_BROWSERS=chrome,firefox los hace obligatorios: si falta alguno, la suite falla.
 */
export async function resolveBrowsers(css) {
  const requested = process.env.FLUID_BROWSERS?.split(",").map((s) => s.trim()).filter(Boolean);
  const targets = [];
  for (const name of requested ?? Object.keys(DRIVERS)) {
    if (!DRIVERS[name]) throw new Error(`Unknown browser "${name}". Use: ${Object.keys(DRIVERS).join(", ")}`);
    const available = await isAvailable(name);
    if (requested && !available) throw new Error(`Browser "${name}" is not installed (see tests/browsers.mjs)`);
    targets.push({ name, available, create: () => Object.assign(new DRIVERS[name](), { css }) });
  }
  if (!targets.some((t) => t.available)) throw new Error("No browser found. Set CHROME_PATH or FIREFOX_PATH.");
  return targets;
}
