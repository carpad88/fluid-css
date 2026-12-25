// Prefijo opcional: .p-m → .fl-p-m y --space-m → --fl-space-m.
// No cambian los nombres de @layer (fluid.*) ni los atributos data-fluid, data-curve y data-vf.

/** "fl" y "fl-" equivalen. */
export function normalizePrefix(prefix) {
  if (!/^[a-z][a-z0-9_-]*$/i.test(prefix)) {
    throw new Error(`Invalid prefix "${prefix}": use letters, digits, "-" or "_", starting with a letter`);
  }
  return prefix.replace(/-*$/, "-");
}

// Se dejan intactos: comentarios, listas de capas y textos entre comillas
const TOKENS = new RegExp(
  [
    /\/\*[\s\S]*?\*\/|@layer[^{;]*/, // comentario o nombres de capa
    /(?<attr>\[class[*^]=" ?)(?<rest>[^"]*")/, // [class^="p-"], [class*=" p-"] de fluid.debug.css
    /"[^"]*"/,
    /(?<name>\.(?=[a-z])|(?<![\w-])--(?=[a-z_]))/, // .clase o --variable
  ].map((re) => re.source).join("|"),
  "g"
);

export function prefixCss(css, prefix) {
  const p = normalizePrefix(prefix);
  return css.replace(TOKENS, (match, ...args) => {
    const { attr, rest, name } = args.at(-1);
    if (attr) return attr + p + rest;
    return name ? match + p : match;
  });
}
