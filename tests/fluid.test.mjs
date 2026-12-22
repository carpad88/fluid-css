import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { minifyCss } from "../scripts/minify.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");
const cssText = readFileSync(resolve(root, "dist/fluid.min.css"), "utf8");

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);

  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  throw new Error("Chrome/Chromium binary not found. Set CHROME_PATH env var.");
}

class CDPBrowser {
  constructor() {
    this.proc = null;
    this.ws = null;
    this.msgId = 0;
    this.pending = new Map();
  }

  async start() {
    const chromePath = findChrome();
    this.proc = spawn(
      chromePath,
      [
        "--headless=new",
        "--disable-gpu",
        "--no-sandbox",
        "--remote-debugging-port=0",
        "about:blank",
      ],
      { stdio: ["ignore", "pipe", "pipe"] }
    );

    const wsUrl = await new Promise((resolveUrl, reject) => {
      let stderr = "";
      const timeout = setTimeout(
        () => reject(new Error(`Timed out starting Chrome. stderr: ${stderr}`)),
        10000
      );
      this.proc.stderr.on("data", (chunk) => {
        stderr += chunk.toString();
        const m = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
        if (m) {
          clearTimeout(timeout);
          resolveUrl(m[1]);
        }
      });
      this.proc.on("exit", (code) => {
        clearTimeout(timeout);
        reject(new Error(`Chrome exited early (${code}). stderr: ${stderr}`));
      });
    });

    // Discover the page target WebSocket URL
    const port = new URL(wsUrl).port;
    const targets = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) =>
      r.json()
    );
    const pageTarget = targets.find((t) => t.type === "page");
    if (!pageTarget) throw new Error("No page target found in Chrome");

    this.ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
    await new Promise((res, rej) => {
      this.ws.addEventListener("open", res, { once: true });
      this.ws.addEventListener("error", rej, { once: true });
    });

    this.ws.addEventListener("message", (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve: res, reject: rej } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message));
        else res(msg.result);
      }
    });

    await this.send("Page.enable");
    await this.send("Runtime.enable");
  }

  send(method, params = {}) {
    const id = ++this.msgId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async setViewport(width, height = 900) {
    await this.send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false,
    });
  }

  async setHTML(bodyHtml, extraCss = "", htmlAttrs = "", frameworkCss = cssText) {
    const doc = `<!DOCTYPE html>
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
</html>`;

    const { frameTree } = await this.send("Page.getFrameTree");
    await this.send("Page.setDocumentContent", {
      frameId: frameTree.frame.id,
      html: doc,
    });
    // Allow layout & computed styles to settle
    await this.eval("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))");
  }

  async eval(expression) {
    const res = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.text || "Runtime evaluation error");
    }
    return res.result.value;
  }

  async close() {
    try {
      this.ws?.close();
    } catch {}
    if (this.proc) {
      this.proc.kill("SIGTERM");
    }
  }
}

function assertClose(actual, expected, tolerance = 0.25, label = "") {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${label}: expected ${expected} ± ${tolerance}, got ${actual}`
  );
}

describe("Fluid CSS v0.5 — Browser Regression Suite (dist/fluid.min.css)", () => {
  const browser = new CDPBrowser();

  before(async () => {
    await browser.start();
  });

  after(async () => {
    await browser.close();
  });

  it("1. Viewport scaling (:root) across min (320px), mid (800px) and max (1280px)", async () => {
    await browser.setViewport(320);
    await browser.setHTML(`<h1 class="type-h1">H1</h1><p class="type-body p-s-l">Body</p>`);

    const atMin = await browser.eval(`(() => {
      const h1 = getComputedStyle(document.querySelector('.type-h1'));
      const p = getComputedStyle(document.querySelector('.type-body'));
      const e = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--_e'));
      return { e, h1: parseFloat(h1.fontSize), body: parseFloat(p.fontSize), pad: parseFloat(p.paddingTop) };
    })()`);

    assertClose(atMin.e, 0, 0.01, "root --_e at 320px");
    assertClose(atMin.body, 16, 0.1, "body at 320px");
    assertClose(atMin.h1, 16 * 1.15 ** 4, 0.15, "h1 at 320px");
    assertClose(atMin.pad, 16, 0.1, ".p-s-l at 320px");

    await browser.setViewport(800);
    await browser.eval("new Promise(r => requestAnimationFrame(r))");
    const atMid = await browser.eval(`(() => {
      const h1 = getComputedStyle(document.querySelector('.type-h1'));
      const e = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--_e'));
      return { e, h1: parseFloat(h1.fontSize) };
    })()`);

    // editorial default (p=1.65) at t=0.5 => 1 - 0.5^1.65 ≈ 0.681
    const expectedMidE = 1 - Math.pow(0.5, 1.65);
    assertClose(atMid.e, expectedMidE, 0.01, "root --_e at 800px");
    assert.ok(atMid.h1 > 34 && atMid.h1 < 41, `h1 at 800px should have headroom to desktop, got ${atMid.h1}`);

    await browser.setViewport(1280);
    await browser.eval("new Promise(r => requestAnimationFrame(r))");
    const atMax = await browser.eval(`(() => {
      const h1 = getComputedStyle(document.querySelector('.type-h1'));
      const p = getComputedStyle(document.querySelector('.type-body'));
      const e = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--_e'));
      return { e, h1: parseFloat(h1.fontSize), body: parseFloat(p.fontSize), pad: parseFloat(p.paddingTop) };
    })()`);

    assertClose(atMax.e, 1, 0.01, "root --_e at 1280px");
    assertClose(atMax.body, 18, 0.1, "body at 1280px");
    assertClose(atMax.h1, 18 * 1.25 ** 4, 0.15, "h1 at 1280px");
    assertClose(atMax.pad, 40, 0.1, ".p-s-l at 1280px");
  });

  it("2. Container-first [data-fluid] ignores viewport width and scales to its own cqi", async () => {
    await browser.setViewport(1280);
    await browser.setHTML(`
      <article id="small" data-fluid style="width: 256px;">
        <div class="p-s-l"><h2 class="type-h1">Small</h2></div>
      </article>
      <article id="large" data-fluid style="width: 768px;">
        <div class="p-s-l"><h2 class="type-h1">Large</h2></div>
      </article>
    `);

    const res = await browser.eval(`(() => {
      const read = (id) => {
        const inner = document.querySelector('#' + id + ' > div');
        const h = inner.querySelector('.type-h1');
        return {
          e: parseFloat(getComputedStyle(inner).getPropertyValue('--_e')),
          fs: parseFloat(getComputedStyle(h).fontSize),
          pad: parseFloat(getComputedStyle(inner).paddingTop),
        };
      };
      return { small: read('small'), large: read('large') };
    })()`);

    assertClose(res.small.e, 0, 0.01, "small card --_e");
    assertClose(res.small.fs, 16 * 1.15 ** 4, 0.15, "small card h1");
    assertClose(res.small.pad, 16, 0.1, "small card pad");

    assertClose(res.large.e, 1, 0.01, "large card --_e");
    assertClose(res.large.fs, 18 * 1.25 ** 4, 0.15, "large card h1");
    assertClose(res.large.pad, 40, 0.1, "large card pad");
  });

  it("3. Nested [data-fluid] inside [data-fluid] isolates inner container scale", async () => {
    await browser.setViewport(1280);
    await browser.setHTML(`
      <section data-fluid style="width: 768px;">
        <div class="outer-inner">
          <h2 id="outer-h" class="type-h1">Outer</h2>
          <article data-fluid style="width: 256px;">
            <div class="inner-body">
              <h3 id="inner-h" class="type-h1">Inner</h3>
            </div>
          </article>
        </div>
      </section>
    `);

    const res = await browser.eval(`({
      outer: parseFloat(getComputedStyle(document.getElementById('outer-h')).fontSize),
      inner: parseFloat(getComputedStyle(document.getElementById('inner-h')).fontSize),
    })`);

    assertClose(res.outer, 18 * 1.25 ** 4, 0.15, "outer h1 at 768px");
    assertClose(res.inner, 16 * 1.15 ** 4, 0.15, "inner nested h1 at 256px");
  });

  it("4. All 6 curve presets + inheritance from :root + local override", async () => {
    await browser.setViewport(1280);
    // Card width 384px = 24rem => t = (24 - 16) / (48 - 16) = 0.25
    // Card width 512px = 32rem => t = (32 - 16) / (48 - 16) = 0.50
    await browser.setHTML(
      `
      <div id="c-linear"      data-fluid data-curve="linear"      style="width:512px;"><div></div></div>
      <div id="c-editorial"   data-fluid data-curve="editorial"   style="width:512px;"><div></div></div>
      <div id="c-ease-out"    data-fluid data-curve="ease-out"    style="width:512px;"><div></div></div>
      <div id="c-ease-in"     data-fluid data-curve="ease-in"     style="width:512px;"><div></div></div>
      <div id="c-ease-in-out" data-fluid data-curve="ease-in-out" style="width:384px;"><div></div></div>
      <div id="c-dramatic"    data-fluid data-curve="dramatic"    style="width:384px;"><div></div></div>
      <div id="c-inherited"   data-fluid                          style="width:512px;"><div></div></div>
    `,
      "",
      `data-curve="ease-in"`
    );

    const e = await browser.eval(`(() => {
      const get = (id) => parseFloat(getComputedStyle(document.querySelector('#' + id + ' > div')).getPropertyValue('--_e'));
      return {
        linear: get('c-linear'),
        editorial: get('c-editorial'),
        easeOut: get('c-ease-out'),
        easeIn: get('c-ease-in'),
        easeInOut: get('c-ease-in-out'),
        dramatic: get('c-dramatic'),
        inherited: get('c-inherited'),
      };
    })()`);

    assertClose(e.linear, 0.5, 0.005, "linear at t=0.5");
    assertClose(e.editorial, 1 - Math.pow(0.5, 1.65), 0.005, "editorial at t=0.5");
    assertClose(e.easeOut, 1 - Math.pow(0.5, 2.4), 0.005, "ease-out at t=0.5");
    assertClose(e.easeIn, Math.pow(0.5, 2.2), 0.005, "ease-in at t=0.5");
    assertClose(e.easeInOut, 0.25 * 0.25 * (3 - 2 * 0.25), 0.005, "smoothstep at t=0.25");
    assertClose(e.dramatic, 0.25 ** 3 * (0.25 * (0.25 * 6 - 15) + 10), 0.005, "smootherstep at t=0.25");
    assertClose(e.inherited, Math.pow(0.5, 2.2), 0.005, "inherited ease-in from :root");
  });

  it("5. Inverse leading and tighter tracking coupled to --_e", async () => {
    await browser.setViewport(1280);
    await browser.setHTML(`
      <div id="min" data-fluid style="width:256px;"><div class="type-display">Display</div></div>
      <div id="max" data-fluid style="width:768px;"><div class="type-display">Display</div></div>
    `);

    const res = await browser.eval(`(() => {
      const read = (id) => {
        const cs = getComputedStyle(document.querySelector('#' + id + ' > div'));
        const fs = parseFloat(cs.fontSize);
        return {
          lhRatio: parseFloat(cs.lineHeight) / fs,
          lsEm: parseFloat(cs.letterSpacing) / fs,
        };
      };
      return { min: read('min'), max: read('max') };
    })()`);

    assertClose(res.min.lhRatio, 1.15, 0.02, "display leading at min");
    assertClose(res.max.lhRatio, 1.02, 0.02, "display leading at max");
    assert.ok(res.max.lsEm < res.min.lsEm, "tracking should tighten as display grows");
  });

  it("6. Immune to prefers-reduced-motion resets (animation-duration & animation: none)", async () => {
    await browser.setViewport(800);
    await browser.setHTML(
      `<article data-fluid style="width: 300px;"><div class="type-h1">Title</div></article>`,
      `
      *, *::before, *::after {
        animation-duration: 0.01ms !important;
        animation-iteration-count: 1 !important;
        animation: none !important;
      }
      `
    );

    const fs = await browser.eval(
      `parseFloat(getComputedStyle(document.querySelector('.type-h1')).fontSize)`
    );

    // 300px = 18.75rem => t = (18.75 - 16) / 32 = 0.0859375; editorial p=1.65 => e ≈ 0.1376
    const t = (300 / 16 - 16) / 32;
    const e = 1 - Math.pow(1 - t, 1.65);
    const minH1 = 16 * 1.15 ** 4;
    const maxH1 = 18 * 1.25 ** 4;
    const expected = minH1 + (maxH1 - minH1) * e;

    assertClose(fs, expected, 0.2, "h1 under aggressive reduced-motion reset");
  });

  it("7. Immune to user CSS animation on direct child of [data-fluid]", async () => {
    await browser.setViewport(1280);
    await browser.setHTML(
      `<article data-fluid style="width: 300px;"><h1 class="type-h1 animated">Fade</h1></article>`,
      `
      @keyframes fade { from { opacity: 0; } to { opacity: 1; } }
      .animated { animation: fade 1s linear infinite; }
      `
    );

    const fs = await browser.eval(
      `parseFloat(getComputedStyle(document.querySelector('.type-h1')).fontSize)`
    );

    const t = (300 / 16 - 16) / 32;
    const e = 1 - Math.pow(1 - t, 1.65);
    const expected = 16 * 1.15 ** 4 + (18 * 1.25 ** 4 - 16 * 1.15 ** 4) * e;

    assertClose(fs, expected, 0.2, "direct child h1 with its own CSS animation");
  });

  it("8. @layer reset does not clobber .flow vertical rhythm", async () => {
    await browser.setViewport(1024);
    await browser.setHTML(`
      <div class="flow">
        <p class="type-body">First</p>
        <p id="second" class="type-body">Second</p>
      </div>
    `);

    const mt = await browser.eval(
      `parseFloat(getComputedStyle(document.getElementById('second')).marginTop)`
    );
    assert.ok(mt > 20, `expected .flow margin-top > 20px (~1lh), got ${mt}px`);
  });

  it("9. Respects user default font-size preference (root 32px)", async () => {
    await browser.setViewport(800);
    await browser.setHTML(
      `<p class="type-body">Accessible copy</p>`,
      `html { font-size: 32px; }`
    );

    const fs = await browser.eval(
      `parseFloat(getComputedStyle(document.querySelector('.type-body')).fontSize)`
    );
    assert.ok(fs >= 32, `expected body font-size >= 32px at 32px root font-size, got ${fs}px`);
  });

  it("10. WCAG 1.4.4 browser zoom: 500% zoom reaches >= 200% visual size (all roles & [data-fluid])", async () => {
    const roles = [
      ".type-5xl",
      ".type-4xl",
      ".type-display",
      ".type-h1",
      ".type-h2",
      ".type-h3",
      ".type-h4",
      ".type-body",
      ".type-sm",
      ".type-xs",
    ];
    const html = `
      <div id="vp">
        ${roles.map((r) => `<div class="${r.slice(1)}">Sample</div>`).join("")}
      </div>
      <article id="zoom-card" data-fluid style="width: 768px;">
        <div>
          <div class="type-display">Card Display</div>
          <div class="type-h1">Card H1</div>
        </div>
      </article>
    `;

    await browser.setHTML(html);

    const readRoles = async (selectorPrefix) =>
      browser.eval(`(() => {
        const out = {};
        for (const cls of ${JSON.stringify(roles)}) {
          const el = document.querySelector(${JSON.stringify(selectorPrefix)} + ' ' + cls);
          if (el) out[cls] = parseFloat(getComputedStyle(el).fontSize);
        }
        return out;
      })()`);

    // 1) Viewport test across 1280, 1600, 1920 at z = 5 (W/5 = 256, 320, 384)
    for (const W of [1280, 1600, 1920]) {
      await browser.setViewport(W);
      await browser.eval("new Promise(r => requestAnimationFrame(r))");
      const at100 = await readRoles("#vp");

      await browser.setViewport(Math.round(W / 5));
      await browser.eval("new Promise(r => requestAnimationFrame(r))");
      const at500 = await readRoles("#vp");

      for (const role of roles) {
        const visual500 = 5 * at500[role];
        const minRequired = 2 * at100[role];
        assert.ok(
          visual500 >= minRequired - 0.05,
          `WCAG 1.4.4 failed for ${role} at W=${W}px: 5×${at500[role].toFixed(2)} (${visual500.toFixed(2)}px) < 2×${at100[role].toFixed(2)} (${minRequired.toFixed(2)}px)`
        );
      }
    }

    // 2) [data-fluid] container under 500% zoom (768px CSS -> 153.6px CSS)
    await browser.setViewport(1280);
    await browser.eval(`document.getElementById('zoom-card').style.width = '768px'`);
    await browser.eval("new Promise(r => requestAnimationFrame(r))");
    const card100 = await readRoles("#zoom-card");

    await browser.eval(`document.getElementById('zoom-card').style.width = '${768 / 5}px'`);
    await browser.eval("new Promise(r => requestAnimationFrame(r))");
    const card500 = await readRoles("#zoom-card");

    for (const role of [".type-display", ".type-h1"]) {
      const visual500 = 5 * card500[role];
      const minRequired = 2 * card100[role];
      assert.ok(
        visual500 >= minRequired - 0.05,
        `WCAG 1.4.4 failed for [data-fluid] ${role}: 5×${card500[role].toFixed(2)} < 2×${card100[role].toFixed(2)}`
      );
    }

    // 3) Structural guard: max/min ratio <= 2.5 across all scale roles
    await browser.setViewport(320);
    await browser.eval("new Promise(r => requestAnimationFrame(r))");
    const minSizes = await readRoles("#vp");

    await browser.setViewport(1280);
    await browser.eval("new Promise(r => requestAnimationFrame(r))");
    const maxSizes = await readRoles("#vp");

    for (const role of roles) {
      const ratio = maxSizes[role] / minSizes[role];
      assert.ok(
        ratio <= 2.5,
        `Scale ratio max/min for ${role} is ${ratio.toFixed(2)} (> 2.5 breaks WCAG 1.4.4 at 500% zoom)`
      );
    }
  });

  it("11. Variable Fonts opt-in (.vf-wght) interpolates weight with --_e", async () => {
    await browser.setViewport(1280);
    await browser.setHTML(`
      <div id="w-min" data-fluid style="width:256px;"><div class="type-display vf-wght">A</div></div>
      <div id="w-max" data-fluid style="width:768px;"><div class="type-display vf-wght">A</div></div>
    `);

    const res = await browser.eval(`({
      min: parseFloat(getComputedStyle(document.querySelector('#w-min > div')).fontWeight),
      max: parseFloat(getComputedStyle(document.querySelector('#w-max > div')).fontWeight),
    })`);

    assertClose(res.min, 480, 1, ".vf-wght at min");
    assertClose(res.max, 340, 1, ".vf-wght at max");
  });

  it("12. Configurable leading & tracking tokens on .type-* roles (global and local)", async () => {
    await browser.setViewport(1280);
    await browser.setHTML(
      `
      <div id="min" data-fluid style="width:256px;"><h1 class="type-display">Condensed</h1></div>
      <div id="max" data-fluid style="width:768px;"><h1 class="type-display">Condensed</h1></div>
      `,
      `
      :root {
        --type-display-lh-min: 0.88;
        --type-display-lh-max: 0.84;
        --type-display-ls-min: -0.01em;
        --type-display-ls-max: -0.02em;
      }
      `
    );

    const res = await browser.eval(`(() => {
      const read = (id) => {
        const cs = getComputedStyle(document.querySelector('#' + id + ' .type-display'));
        const fs = parseFloat(cs.fontSize);
        return {
          lhRatio: parseFloat(cs.lineHeight) / fs,
          lsEm: parseFloat(cs.letterSpacing) / fs,
        };
      };
      return { min: read('min'), max: read('max') };
    })()`);

    assertClose(res.min.lhRatio, 0.88, 0.02, "custom display leading at min");
    assertClose(res.max.lhRatio, 0.84, 0.02, "custom display leading at max");
    assertClose(res.min.lsEm, -0.01, 0.005, "custom display tracking at min");
    assertClose(res.max.lsEm, -0.02, 0.005, "custom display tracking at max");
  });

  it("13. .type-fluid interpolates arbitrary display pairs (--type-fluid-from / --type-fluid-to)", async () => {
    await browser.setViewport(1280);
    await browser.setHTML(`
      <div id="min" data-fluid style="width:256px;">
        <h1 class="type-fluid" style="--type-fluid-from: 4.25rem; --type-fluid-to: 7rem; --type-fluid-lh-min: 0.88; --type-fluid-lh-max: 0.84; --type-fluid-ls-min: -0.01em; --type-fluid-ls-max: -0.01em;">Hero</h1>
      </div>
      <div id="mid" data-fluid data-curve="linear" style="width:512px;">
        <h1 class="type-fluid" style="--type-fluid-from: 4.25rem; --type-fluid-to: 7rem; --type-fluid-lh-min: 0.88; --type-fluid-lh-max: 0.84; --type-fluid-ls-min: -0.01em; --type-fluid-ls-max: -0.01em;">Hero</h1>
      </div>
      <div id="max" data-fluid style="width:768px;">
        <h1 class="type-fluid" style="--type-fluid-from: 4.25rem; --type-fluid-to: 7rem; --type-fluid-lh-min: 0.88; --type-fluid-lh-max: 0.84; --type-fluid-ls-min: -0.01em; --type-fluid-ls-max: -0.01em;">Hero</h1>
      </div>
    `);

    const res = await browser.eval(`(() => {
      const read = (id) => {
        const cs = getComputedStyle(document.querySelector('#' + id + ' .type-fluid'));
        const fs = parseFloat(cs.fontSize);
        return { fs, lhRatio: parseFloat(cs.lineHeight) / fs };
      };
      return { min: read('min'), mid: read('mid'), max: read('max') };
    })()`);

    assertClose(res.min.fs, 4.25 * 16, 0.2, ".type-fluid font-size at min");
    assertClose(res.mid.fs, 5.625 * 16, 0.2, ".type-fluid font-size at linear mid");
    assertClose(res.max.fs, 7 * 16, 0.2, ".type-fluid font-size at max");
    assertClose(res.min.lhRatio, 0.88, 0.02, ".type-fluid leading at min");
    assertClose(res.max.lhRatio, 0.84, 0.02, ".type-fluid leading at max");
  });

  it("14. @property --_e preserves resolved value across unrelated intermediate container-type", async () => {
    await browser.setViewport(1280);
    await browser.setHTML(`
      <section data-fluid style="width: 768px;">
        <div>
          <div style="container-type: inline-size; width: 256px;">
            <h2 id="inside-other-cq" class="type-h1">Inherited</h2>
          </div>
        </div>
      </section>
    `);

    const res = await browser.eval(`(() => {
      const el = document.getElementById('inside-other-cq');
      const cs = getComputedStyle(el);
      return {
        e: parseFloat(cs.getPropertyValue('--_e')),
        fs: parseFloat(cs.fontSize),
      };
    })()`);

    assertClose(res.e, 1, 0.01, "inherited --_e inside unrelated narrower container");
    assertClose(res.fs, 18 * 1.25 ** 4, 0.15, "h1 font-size stays locked to [data-fluid] parent");
  });

  it("15. Nested .type-fluid does not inherit parent --type-fluid-* range", async () => {
    await browser.setViewport(1280);
    await browser.setHTML(`
      <div data-fluid style="width: 768px;">
        <div id="parent-tf" class="type-fluid" style="--type-fluid-from: 4rem; --type-fluid-to: 7rem; --type-fluid-lh-min: 0.88; --type-fluid-lh-max: 0.84;">
          Parent
          <span id="child-tf" class="type-fluid">Child without overrides</span>
        </div>
      </div>
    `);

    const res = await browser.eval(`(() => {
      const read = (id) => {
        const cs = getComputedStyle(document.getElementById(id));
        const fs = parseFloat(cs.fontSize);
        return { fs, lhRatio: parseFloat(cs.lineHeight) / fs };
      };
      return { parent: read('parent-tf'), child: read('child-tf') };
    })()`);

    assertClose(res.parent.fs, 7 * 16, 0.2, "parent .type-fluid uses 7rem at max");
    assertClose(res.parent.lhRatio, 0.84, 0.02, "parent .type-fluid uses 0.84 lh at max");
    assertClose(res.child.fs, 18, 0.15, "nested .type-fluid falls back to --step-0 (18px at max)");
    assertClose(res.child.lhRatio, 1.05, 0.02, "nested .type-fluid falls back to default 1.05 lh at max");
  });

  it("16. Progressive fallbacks: cascaded calc() scale without pow() and @supports blocks present", async () => {
    // 1) Verify @supports fallback blocks and @property length resolvers survived minification intact
    assert.match(cssText, /@property --_w-len\{syntax:"<length>"/);
    assert.match(cssText, /@property --_rem-len\{syntax:"<length>"/);
    assert.match(cssText, /@supports not \(line-height:pow\(2,2\)\)/);
    assert.match(cssText, /@supports not \(\(width:100cqi\) and \(line-height:tan\(atan2\(1px,1px\)\)\) and /);
    assert.match(cssText, /@supports not \(margin-block-start:1lh\)/);

    // 2) Verify every step (-2..5) and space token resolves cleanly when :root falls back to --_e: 0.5
    await browser.setViewport(800);
    await browser.setHTML(
      `
      <div id="fb">
        <p class="type-xs">xs</p>
        <p class="type-body">body</p>
        <h1 class="type-display">display</h1>
        <div id="pad" class="p-s-l">pad</div>
      </div>
      `,
      `:root { --_e: 0.5; }`
    );

    const res = await browser.eval(`(() => {
      const readFs = (sel) => parseFloat(getComputedStyle(document.querySelector(sel)).fontSize);
      return {
        xs: readFs('#fb .type-xs'),
        body: readFs('#fb .type-body'),
        display: readFs('#fb .type-display'),
        pad: parseFloat(getComputedStyle(document.getElementById('pad')).paddingTop),
      };
    })()`);

    const mid = (min, max) => min + (max - min) * 0.5;
    assertClose(res.xs, mid(16 * 1.15 ** -2, 18 * 1.25 ** -2), 0.15, "fallback --step--2 at e=0.5");
    assertClose(res.body, mid(16, 18), 0.1, "fallback --step-0 at e=0.5");
    assertClose(res.display, mid(16 * 1.15 ** 5, 18 * 1.25 ** 5), 0.2, "fallback --step-5 at e=0.5");
    assertClose(res.pad, mid(16, 40), 0.1, "fallback .p-s-l at e=0.5");
  });

  it("17. T-shirt scale classes (.type-3xl..type-base) match semantic aliases & accept both token names", async () => {
    await browser.setViewport(1280);
    await browser.setHTML(
      `
      <div data-fluid style="width:768px;">
        <div>
          <p id="s-3xl" class="type-3xl">3xl</p>
          <p id="a-disp" class="type-display">display</p>
          <p id="s-2xl" class="type-2xl">2xl</p>
          <p id="a-h1" class="type-h1">h1</p>
          <p id="s-xl" class="type-xl">xl</p>
          <p id="a-h2" class="type-h2">h2</p>
          <p id="s-lg" class="type-lg">lg</p>
          <p id="a-h3" class="type-h3">h3</p>
          <p id="s-md" class="type-md">md</p>
          <p id="a-h4" class="type-h4">h4</p>
          <p id="s-base" class="type-base">base</p>
          <p id="a-body" class="type-body">body</p>
        </div>
      </div>
      `,
      `
      :root {
        --type-3xl-lh-max: 0.90;
        --type-h1-lh-max: 1.04;
      }
      `
    );

    const res = await browser.eval(`(() => {
      const read = (id) => {
        const cs = getComputedStyle(document.getElementById(id));
        const fs = parseFloat(cs.fontSize);
        return { fs, lh: parseFloat(cs.lineHeight) / fs, ls: cs.letterSpacing };
      };
      return {
        pairs: [
          [read('s-3xl'), read('a-disp')],
          [read('s-2xl'), read('a-h1')],
          [read('s-xl'), read('a-h2')],
          [read('s-lg'), read('a-h3')],
          [read('s-md'), read('a-h4')],
          [read('s-base'), read('a-body')],
        ],
      };
    })()`);

    for (const [scale, alias] of res.pairs) {
      assertClose(scale.fs, alias.fs, 0.05, "scale vs alias fontSize");
      assertClose(scale.lh, alias.lh, 0.01, "scale vs alias lineHeight");
      assert.equal(scale.ls, alias.ls, "scale vs alias letterSpacing");
    }
    // Verify both new (--type-3xl-lh-max) and alias (--type-h1-lh-max) overrides worked
    assertClose(res.pairs[0][0].lh, 0.9, 0.02, "--type-3xl-lh-max applied to .type-3xl");
    assertClose(res.pairs[0][1].lh, 0.9, 0.02, "--type-3xl-lh-max applied to .type-display");
    assertClose(res.pairs[1][0].lh, 1.04, 0.02, "--type-h1-lh-max applied to .type-2xl");
  });

  it("18. .type-trim opt-in block survives minification and applies text-box-trim when supported", async () => {
    assert.match(cssText, /@supports \(text-box-trim:trim-both\)/);

    await browser.setViewport(1024);
    await browser.setHTML(`
      <p id="trimmed" class="type-2xl type-trim">Trimmed</p>
      <p id="trimmed-custom" class="type-2xl type-trim" style="--type-trim-edge: ex alphabetic;">Custom</p>
    `);

    const res = await browser.eval(`(() => {
      const supported = CSS.supports('text-box-trim', 'trim-both');
      const cs1 = getComputedStyle(document.getElementById('trimmed'));
      const cs2 = getComputedStyle(document.getElementById('trimmed-custom'));
      return {
        supported,
        trim: cs1.textBoxTrim,
        edge: cs1.textBoxEdge,
        customEdge: cs2.textBoxEdge,
      };
    })()`);

    if (res.supported) {
      assert.equal(res.trim, "trim-both");
      assert.equal(res.edge, "cap alphabetic");
      assert.equal(res.customEdge, "ex alphabetic");
    }
  });

  it("19. Public --fluid-progress, steps 6-7, new space pairs, and @layer fluid.components slot", async () => {
    await browser.setViewport(1280);
    await browser.setHTML(
      `
      <div id="min" data-fluid style="width:256px;">
        <div class="box p-s-2xl">
          <p class="type-4xl">4xl</p>
          <p class="type-5xl">5xl</p>
          <div class="sp-m-2xl" style="padding-top: var(--space-m-2xl); padding-bottom: var(--space-xl-3xl);"></div>
        </div>
      </div>
      <div id="max" data-fluid style="width:768px;">
        <div class="box p-s-2xl">
          <p class="type-4xl">4xl</p>
          <p class="type-5xl">5xl</p>
          <div style="container-type: inline-size; width: 256px;">
            <span id="nested-prog">prog</span>
          </div>
          <div class="sp-m-2xl" style="padding-top: var(--space-m-2xl); padding-bottom: var(--space-xl-3xl);"></div>
        </div>
      </div>
      `,
      `
      @layer fluid.components {
        .box { padding: 4px; }
      }
      `
    );

    const res = await browser.eval(`(() => {
      const read = (id) => {
        const box = document.querySelector('#' + id + ' > .box');
        const sp = box.querySelector('.sp-m-2xl');
        const csBox = getComputedStyle(box);
        const csSp = getComputedStyle(sp);
        return {
          progress: parseFloat(csBox.getPropertyValue('--fluid-progress')),
          e: parseFloat(csBox.getPropertyValue('--_e')),
          fs4xl: parseFloat(getComputedStyle(box.querySelector('.type-4xl')).fontSize),
          fs5xl: parseFloat(getComputedStyle(box.querySelector('.type-5xl')).fontSize),
          pS2xl: parseFloat(csBox.paddingTop),
          pM2xl: parseFloat(csSp.paddingTop),
          pXl3xl: parseFloat(csSp.paddingBottom),
        };
      };
      return {
        min: read('min'),
        max: read('max'),
        nestedProg: parseFloat(getComputedStyle(document.getElementById('nested-prog')).getPropertyValue('--fluid-progress')),
      };
    })()`);

    assertClose(res.min.progress, 0, 0.01, "--fluid-progress at min");
    assertClose(res.max.progress, 1, 0.01, "--fluid-progress at max");
    assertClose(res.nestedProg, 1, 0.01, "--fluid-progress preserved across unrelated container-type");

    assertClose(res.min.fs4xl, 16 * 1.15 ** 6, 0.2, "--step-6 at min");
    assertClose(res.max.fs4xl, 18 * 1.25 ** 6, 0.25, "--step-6 at max");
    assertClose(res.min.fs5xl, 16 * 1.15 ** 7, 0.25, "--step-7 at min");
    assertClose(res.max.fs5xl, 18 * 1.25 ** 7, 0.3, "--step-7 at max");

    // @layer components (.box { padding: 4px }) yields to @layer fluid.utilities (.p-s-2xl)
    assertClose(res.min.pS2xl, 16, 0.1, ".p-s-2xl overrides @layer components at min (1rem)");
    assertClose(res.max.pS2xl, 80, 0.2, ".p-s-2xl overrides @layer components at max (5rem)");
    assertClose(res.min.pM2xl, 24, 0.1, "--space-m-2xl at min (1.5rem)");
    assertClose(res.max.pM2xl, 80, 0.2, "--space-m-2xl at max (5rem)");
    assertClose(res.min.pXl3xl, 48, 0.2, "--space-xl-3xl at min (3rem)");
    assertClose(res.max.pXl3xl, 120, 0.2, "--space-xl-3xl at max (7.5rem)");
  });

  it("20. Engines with cqi/atan2() but no @property fall back to the static 0.5 scale", async () => {
    // Emulates Firefox 110–127 / Safari 16.0–16.3: no @property, no relative colors or
    // view-transition-name, and atan2() rejecting unresolved 100cqi/1rem.
    const swap = (css, from, to) => {
      assert.ok(css.includes(from), `expected "${from}" in dist/fluid.min.css`);
      return css.replaceAll(from, to);
    };
    let legacyCss = cssText.replace(/@property [^{]+\{[^}]*\}/g, "");
    legacyCss = swap(legacyCss, "atan2(var(--_w-len),var(--_rem-len))", "atan2(1px,1)");
    legacyCss = swap(legacyCss, "(color:oklab(from red l a b))", "(x-unsupported:1)");
    legacyCss = swap(legacyCss, "(view-transition-name:none)", "(x-unsupported:1)");

    await browser.setViewport(1280);
    await browser.setHTML(
      `<h1 id="root-h" class="type-h1">Root</h1>
       <div data-fluid style="width:256px;"><div id="card" class="type-h1 p-s-l">Card</div></div>`,
      "",
      "",
      legacyCss
    );
    const res = await browser.eval(`(() => {
      const root = getComputedStyle(document.getElementById('root-h'));
      const card = getComputedStyle(document.getElementById('card'));
      return { root: parseFloat(root.fontSize), card: parseFloat(card.fontSize), pad: parseFloat(card.paddingTop) };
    })()`);

    const h1Mid = (16 * 1.15 ** 4 + 18 * 1.25 ** 4) / 2;
    assertClose(res.root, h1Mid, 0.15, "legacy root .type-h1");
    assertClose(res.card, h1Mid, 0.15, "legacy card .type-h1");
    assertClose(res.pad, 28, 0.1, "legacy card .p-s-l");
  });

  it("21. src/ modules keep layer precedence when imported alone, in any order, before the reset", async () => {
    const names = ["utilities", "layout", "space", "type", "engine", "config"];
    const read = (n) => readFileSync(resolve(root, `src/fluid${n ? `.${n}` : ""}.css`), "utf8");
    const order = read("").match(/@layer [^{};]+;/)[0];
    for (const n of names) assert.ok(read(n).includes(order), `fluid.${n}.css must declare: ${order}`);
    assert.equal(cssText.split(minifyCss(order).trim()).length - 1, 1, "bundle declares the layer order once");

    await browser.setViewport(1280);
    await browser.setHTML(
      `<div id="stack" class="stack gap-xl"></div>
       <div class="flow"><p>a</p><p id="mt" class="mt-xl">b</p></div>`,
      "",
      "",
      names.map(read).join("\n")
    );
    const res = await browser.eval(`({
      gap: parseFloat(getComputedStyle(document.getElementById('stack')).rowGap),
      mt: parseFloat(getComputedStyle(document.getElementById('mt')).marginTop),
    })`);
    assertClose(res.gap, 60, 0.1, ".gap-xl overrides .stack");
    assertClose(res.mt, 60, 0.1, ".mt-xl overrides .flow and @layer reset");
  });

  it("22. Minifier keeps descendant pseudo-class selectors and calc() operators", () => {
    assert.equal(
      minifyCss(".a :hover , .b > * + * {\n  width: calc(1px + 2px) ;\n}"),
      ".a :hover,.b>* + *{width:calc(1px + 2px)}\n"
    );
  });

  it("23. docs/index.html documents every public class and scale token", () => {
    const docs = readFileSync(resolve(root, "docs/index.html"), "utf8");
    const classes = new Set(cssText.match(/\.[a-z][\w-]*(?=[^{}]*\{)/g));
    const tokens = new Set(cssText.match(/--(?:space|step)-[\w-]+(?=:)/g).filter((t) => !t.endsWith("-k")));
    const listed = (name) => new RegExp(`${name.replace(".", "\\.")}(?![\\w-])`).test(docs);
    assert.deepEqual([...classes, ...tokens].filter((n) => !listed(n)), []);
  });
});
