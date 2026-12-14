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

console.log(`Built Fluid CSS v${pkg.version}:`);
console.log(`  dist/fluid.css     ${formatBytes(fullBuf)}`);
console.log(`  dist/fluid.min.css ${formatBytes(minBuf)} (gzip: ${formatBytes(minGzBuf)})`);
console.log(`  docs/fluid.min.css ${formatBytes(minBuf)} (synced for docs)`);
