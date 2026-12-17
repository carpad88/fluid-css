import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");
const srcDir = resolve(root, "src");
const distDir = resolve(root, "dist");
const docsDir = resolve(root, "docs");
const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));

const entryPath = resolve(srcDir, "fluid.css");
const entrySource = readFileSync(entryPath, "utf8");

// Inline @import "./..." directives in declaration order
const bundledBody = entrySource.replace(
  /@import\s+["'](\.\/[^"']+)["']\s*;/g,
  (_, relPath) => {
    const filePath = resolve(srcDir, relPath);
    return readFileSync(filePath, "utf8").trim();
  }
);

const banner = `/*! Fluid CSS v${pkg.version} | MIT License | Container-first, curve-driven CSS */\n`;
const fullCss = `${banner}\n${bundledBody.trim()}\n`;

// Safe CSS minifier that preserves spaces around operators inside calc()
function minifyCss(css) {
  return css
    .replace(/\/\*[^!][\s\S]*?\*\//g, "") // remove non-banner comments
    .replace(/\s+/g, " ")                  // collapse whitespace
    .replace(/\s*([{}:;,>~])\s*/g, "$1")   // trim around structural tokens
    .replace(/;}/g, "}")                   // drop trailing semicolons
    .replace(/\(\s+/g, "(")                // trim after opening parens
    .replace(/\s+\)/g, ")")                // trim before closing parens
    .trim() + "\n";
}

const minCss = `${banner}${minifyCss(bundledBody)}`;

mkdirSync(distDir, { recursive: true });
mkdirSync(docsDir, { recursive: true });
writeFileSync(resolve(distDir, "fluid.css"), fullCss, "utf8");
writeFileSync(resolve(distDir, "fluid.min.css"), minCss, "utf8");
writeFileSync(resolve(docsDir, "fluid.min.css"), minCss, "utf8");

function formatBytes(buf) {
  return `${(buf.length / 1024).toFixed(2)} kB`;
}

const fullBuf = Buffer.from(fullCss, "utf8");
const minBuf = Buffer.from(minCss, "utf8");
const minGzBuf = gzipSync(minBuf);
const gzipStr = formatBytes(minGzBuf);
const [major, minor] = pkg.version.split(".");
const minorVer = `${major}.${minor}`;

// Keep version and gzip size in sync across docs/index.html and README.md
const docsHtmlPath = resolve(docsDir, "index.html");
const docsHtml = readFileSync(docsHtmlPath, "utf8")
  .replace(/(Documentación interactiva de Fluid CSS v)\d+\.\d+(?:\.\d+)?/, `$1${minorVer}`)
  .replace(/(<span class="brand-version type-xs">)v\d+\.\d+\.\d+(<\/span>)/, `$1v${pkg.version}$2`)
  .replace(/(<strong>Fluid CSS )v\d+\.\d+\.\d+(<\/strong>)/, `$1v${pkg.version}$2`)
  .replace(/(dist\/fluid\.min\.css · )\d+\.\d+ kB( gzip)/, `$1${gzipStr}$2`)
  .replace(/(<span class="hero-fact"><strong>)\d+\.\d+ kB(<\/strong> <span class="mono">min \+ gzip<\/span><\/span>)/, `$1${gzipStr}$2`);
writeFileSync(docsHtmlPath, docsHtml, "utf8");

const readmePath = resolve(root, "README.md");
const readme = readFileSync(readmePath, "utf8").replace(
  /(github:carpad88\/fluid-css#)v\d+\.\d+\.\d+/,
  `$1v${pkg.version}`
);
writeFileSync(readmePath, readme, "utf8");

console.log(`Built Fluid CSS v${pkg.version}:`);
console.log(`  dist/fluid.css     ${formatBytes(fullBuf)}`);
console.log(`  dist/fluid.min.css ${formatBytes(minBuf)} (gzip: ${gzipStr})`);
console.log(`  docs/fluid.min.css ${formatBytes(minBuf)} (synced for docs, README & docs/index.html)`);
