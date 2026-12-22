// Fuente única de src/fluid.utilities.css y del listado de utilidades en docs/index.html.
// Regla: cada familia existe para cada valor. Añadir una familia o un valor aquí basta.
export const STEPS = ["3xs", "2xs", "xs", "s", "m", "l", "xl", "2xl", "3xl"];
export const PAIRS = ["xs-m", "s-l", "s-2xl", "m-xl", "m-2xl", "l-2xl", "xl-3xl"];

// El orden es la cascada: uniforme → eje → lado, para que .p-m.pt-0 funcione como se lee.
export const GROUPS = [
  { title: "Padding", families: { p: "padding", px: "padding-inline", py: "padding-block", pt: "padding-block-start", pb: "padding-block-end" } },
  { title: "Margin", families: { m: "margin", mx: "margin-inline", my: "margin-block", mt: "margin-block-start", mb: "margin-block-end" }, extra: { "mx-auto": "margin-inline: auto" } },
  { title: "Gap", families: { gap: "gap" } },
  { title: "Ritmo .flow", families: { flow: "--flow-space" }, extra: { "flow-tight": "--flow-space: 0.65lh", "flow-normal": "--flow-space: 1lh", "flow-loose": "--flow-space: 1.5lh" } },
];

const VALUES = [["0", "0px"], ...[...STEPS, ...PAIRS].map((v) => [v, `var(--space-${v})`])];

export function utilitiesCss(layerOrder) {
  const groups = GROUPS.map(({ title, families, extra = {} }) => {
    const rules = Object.entries(families).flatMap(([name, prop]) =>
      VALUES.map(([suffix, value]) => `  .${name}-${suffix} { ${prop}: ${value}; }`)
    );
    for (const [name, decl] of Object.entries(extra)) rules.push(`  .${name} { ${decl}; }`);
    return `  /* ${title} */\n${rules.join("\n")}`;
  });

  return `/* ==========================================================================
   Fluid CSS — Utilities Layer
   GENERADO por scripts/utilities.mjs con \`npm run build\`: no editar a mano.
   ========================================================================== */

/* Mismo orden que fluid.css: garantiza la precedencia al importar este módulo suelto. */
${layerOrder}

@layer fluid.utilities {
${groups.join("\n\n")}

  /* Fallback para navegadores sin unidad lh */
  @supports not (margin-block-start: 1lh) {
    .flow-tight { --flow-space: 1em; }
    .flow-normal { --flow-space: 1.5em; }
    .flow-loose { --flow-space: 2.25em; }
  }
}
`;
}

export function utilitiesDocs() {
  const rows = GROUPS.flatMap(({ families, extra = {} }) => [
    ...Object.entries(families).map(([name, prop]) => [`.${name}-*`, prop]),
    ...Object.entries(extra).map(([name, decl]) => [`.${name}`, decl]),
  ]);
  const codes = (values) => values.map((v) => `<code style="white-space: nowrap;">${v}</code>`).join(" ");
  return `        <p class="type-body measure muted">
          Valores: ${codes(["0"])}, los nueve pasos ${codes(STEPS)} y los siete pares ${codes(PAIRS)}.
        </p>

        <div class="table-wrap">
          <table class="ref-table type-sm">
            <thead><tr><th>Clase</th><th>Declara</th></tr></thead>
            <tbody>
${rows.map(([cls, decl]) => `              <tr><td class="mono">${cls}</td><td class="mono">${decl}</td></tr>`).join("\n")}
            </tbody>
          </table>
        </div>`;
}

/** Clases de la matriz familia × valor, documentadas en conjunto y no una a una. */
export const matrixClasses = () =>
  GROUPS.flatMap(({ families }) => Object.keys(families).flatMap((f) => VALUES.map(([suffix]) => `.${f}-${suffix}`)));
