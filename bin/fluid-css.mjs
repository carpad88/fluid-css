#!/usr/bin/env node
// Genera una copia de Fluid CSS con prefijo, para convivir con otro framework.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { prefixCss } from "../scripts/prefix.mjs";

const USAGE = `Uso: fluid-css --prefix <prefijo> [--out <archivo>] [--min | --debug]

  --prefix  Prefijo de clases y variables: fl → .fl-p-m, --fl-space-m
  --out     Archivo de salida (sin él, escribe en la salida estándar)
  --min     Versión minificada
  --debug   Hoja de depuración (fluid.debug.css) en lugar del framework
`;

try {
  const { values } = parseArgs({
    options: {
      prefix: { type: "string" },
      out: { type: "string" },
      min: { type: "boolean" },
      debug: { type: "boolean" },
      help: { type: "boolean", short: "h" },
    },
  });
  if (values.help) {
    process.stdout.write(USAGE);
    process.exit(0);
  }
  if (!values.prefix) throw new Error("falta --prefix (sin prefijo, usa dist/fluid.css tal cual)");
  if (values.min && values.debug) throw new Error("--min y --debug no se combinan");

  const file = values.debug ? "src/fluid.debug.css" : values.min ? "dist/fluid.min.css" : "dist/fluid.css";
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const css = prefixCss(readFileSync(resolve(root, file), "utf8"), values.prefix);
  if (values.out) {
    mkdirSync(dirname(resolve(values.out)), { recursive: true });
    writeFileSync(values.out, css);
    console.error(`${file} → ${values.out}`);
  } else {
    process.stdout.write(css);
  }
} catch (error) {
  console.error(`fluid-css: ${error.message}\n\n${USAGE}`);
  process.exit(1);
}
