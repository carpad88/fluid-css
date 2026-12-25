# Fluid CSS — Especificación v0.5

> **Nombre provisional:** Fluid CSS  
> **Propósito:** Micro-framework CSS independiente, *container-first* y guiado por curvas para tipografía, *leading*, *tracking* y *spacing* fluidos, sin JavaScript en runtime y sin dependencia de Tailwind ni preprocesadores.

---

## 1. Principios de diseño

1. **Independiente y CSS puro:** Cero dependencias externas, cero JavaScript en runtime. Funciona en cualquier proyecto (HTML estático, Astro, React, Vue, Svelte, etc.).
2. **Container-first (`cqi`):** Todo el motor usa unidades de contenedor (`cqi`). Si un elemento no tiene un contenedor ancestro declarado, `cqi` cae automáticamente al viewport (`svi`). Un mismo sistema gobierna tanto páginas completas como componentes aislados (cards, sidebars, modales).
3. **Guiado por curvas (con `linear` incluido):** La interpolación entre el tamaño mínimo y máximo sigue presets de curvas matemáticas en CSS puro (`editorial`, `linear`, `ease-out`, `ease-in`, `ease-in-out`, `dramatic`) más el exponente ajustable `--fluid-curve-power`.
4. **Holístico (no solo `font-size`):** Un único progreso fluido gobierna `font-size`, `line-height` (leading), `letter-spacing` (tracking), `padding`, `gap` y ritmo vertical.
5. **Accesible por defecto (WCAG 1.4.4):** Los tamaños finales se expresan en `rem` y el ancho del contenedor se normaliza contra `1rem`, garantizando que el zoom del navegador al 200% escale el texto correctamente.
6. **Cascada predecible:** Organizado en `@layer` explícitos para poder sobrescribir cualquier regla sin `!important`.

---

## 2. Arquitectura de capas (`@layer`)

```css
@layer reset, fluid.config, fluid.engine, fluid.type, fluid.space, fluid.layout, fluid.components, fluid.utilities;
```

> **Importante sobre CSS Cascade Layers:** Cualquier reset global del proyecto (`* { margin: 0; }`) **debe ir dentro de `@layer reset`** (antes de `fluid.*`). En frameworks con `<style>` por componente (Astro, Vue, Svelte), puedes consumir directamente los **tokens** (`--step-*`, `--space-*`, `--fluid-progress`) dentro de `<style>`, o envolver los estilos del componente en `@layer fluid.components { ... }` (reservada dentro de `fluid.*`, justo antes de `fluid.utilities`) si quieres combinarlos con utilidades como `.p-*`, `.mt-*` o `.flow` desde el HTML.

| Archivo | Capa | Responsabilidad |
| :--- | :--- | :--- |
| `fluid.config.css` | `fluid.config` | Tokens editables por proyecto (rangos, curva por defecto, base, ratios y Variable Fonts). |
| `fluid.engine.css` | `fluid.engine` | Cálculo de `--_t`/`--_e` con `tan(atan2())`, familias de curvas matemáticas (`pow()`, smoothstep, smootherstep), presets `data-curve` y `[data-fluid]`. |
| `fluid.type.css` | `fluid.type` | Escala modular fluida (`step -2` a `7`), roles compuestos y Variable Fonts opt-in (`.vf-wght`, `.vf-opsz`). |
| `fluid.space.css` | `fluid.space` | Escala espacial fluida, pares asimétricos (`s-l`, `m-xl`, etc.) y ritmo vertical (`.flow` con `lh`). |
| `fluid.layout.css` | `fluid.layout` | Primitivas intrínsecas (`.container-page`, `.stack`, `.cluster`, `.grid-fluid`, `.measure`). |
| `fluid.utilities.css` | `fluid.utilities` | Matriz completa familia × valor de padding, margin, `.gap-*` y `.flow-*`, más `.mx-auto`. Generado desde `scripts/utilities.mjs`. |
| `fluid.debug.css` | *(sin capa)* | Opcional, solo desarrollo: señala en pantalla usos que fallan en silencio. No forma parte de `dist/`. |
| `fluid.css` | *(entrypoint)* | Importa las capas en el orden correcto. |

---

## 3. El Motor Matemático (`fluid.engine`)

### 3.1. Progreso normalizado (`--_t`)

Cada contexto fluido define un rango en **unidades `rem` sin unidad** (para facilitar aritmética):
- `--fluid-min-w`: ancho mínimo donde el progreso es `0` (default global: `20` = `320px`).
- `--fluid-max-w`: ancho máximo donde el progreso es `1` (default global: `80` = `1280px`).

El ancho actual del contenedor en `rem` se obtiene en CSS puro como número adimensional usando trigonometría CSS:

```css
--_w-len: 100cqi;
--_rem-len: 1rem;
--_w: tan(atan2(var(--_w-len), var(--_rem-len)));
--_t: clamp(
  0,
  (var(--_w) - var(--fluid-min-w)) / (var(--fluid-max-w) - var(--fluid-min-w)),
  1
);
```

### 3.2. Aplicación de la curva (`--_e`) — Motor Matemático Puro

En lugar de usar `@keyframes` + `animation-delay` (que se rompe ante resets de `prefers-reduced-motion` o animaciones CSS en hijos de `[data-fluid]`), el motor calcula `--_e` directamente con funciones matemáticas CSS (`pow()` y polinomios *smoothstep* / *smootherstep*):

```css
--_e-out: calc(1 - pow(1 - var(--_t), var(--fluid-curve-power, 1.65)));
--_e-in:  pow(var(--_t), var(--fluid-curve-power, 2.2));
--_e-s:   calc(var(--_t) * var(--_t) * (3 - 2 * var(--_t)));
--_e-q:   calc(var(--_t) * var(--_t) * var(--_t) * (var(--_t) * (var(--_t) * 6 - 15) + 10));
```

#### Presets de curvas incluidos

| Preset (`data-curve`) | Fórmula | Comportamiento |
| :--- | :--- | :--- |
| `linear` | `t` (`power: 1`) | Crecimiento constante (equivalente a `clamp()` clásico / Utopia). |
| `editorial` *(default)* | `1 - (1 - t)^1.65` | Ease-out equilibrado (~68% a mitad de rango; sigue creciendo entre tablet y desktop). |
| `ease-out` | `1 - (1 - t)^2.4` | Arranca rápido en pantallas pequeñas y frena en desktop. |
| `ease-in` | `t^2.2` | Se mantiene compacto en móvil y acelera en contenedores amplios. |
| `ease-in-out` | `t²(3 - 2t)` | Curva en S suave (*smoothstep*) en ambos extremos. |
| `dramatic` | `t³(t(6t - 15) + 10)` | Curva en S pronunciada (*smootherstep*). |

> **Nota sobre `@property --_e`:** Es **estructural** para el aislamiento de contenedores. Al registrarla como `<number>` con `inherits: true`, `--_e` se evalúa en `:root` o `[data-fluid] > *` y los descendientes heredan el número ya resuelto. Sin ese registro, los descendientes heredarían la expresión `100cqi` sin evaluar y la recalcularían contra cualquier ancestro intermedio con `container-type`, además de dejar de ser legible como número en DevTools (`getComputedStyle`).

### 3.3. Regla crítica de Container Queries (`[data-fluid]`)

En CSS, un elemento con `container-type: inline-size` **no puede consultar su propio tamaño con `cqi`**; sus unidades `cqi` consultan al contenedor ancestro.

Por ello, el motor separa dos roles:
1. **El contenedor (`[data-fluid]`):** Declara `container-type: inline-size` y define su configuración (`--fluid-min-w`, `--fluid-max-w`, `data-curve` o `--fluid-curve-power`).
2. **Los hijos directos (`[data-fluid] > *`):** Evalúan `--_w`, `--_t` y `--_e` usando el `100cqi` del padre `[data-fluid]`.

```html
<!-- El contenedor declara el contexto -->
<article class="card" data-fluid style="--fluid-min-w: 18; --fluid-max-w: 44;">
  <!-- El hijo directo (o wrapper interno) recibe el --_e calculado del ancho de .card -->
  <div class="card-body">
    <h2 class="type-h2">Título fluido</h2>
    <p class="type-body">Texto fluido según el ancho de la card.</p>
  </div>
</article>
```

> **Sin conflictos de animación:** Como el motor no usa `animation` ni `@keyframes`, los hijos de `[data-fluid]` pueden usar cualquier animación CSS libremente y el escalado es 100% inmune a resets de `prefers-reduced-motion`.

### 3.4. Fórmula de interpolación universal (`--fluid-progress`)

El motor expone `--fluid-progress` como token público estable (registrado con `@property` como `<number>` heredable, equivalente al interno `--_e`). Cualquier propiedad o par de espacio propio puede interpolarse sin depender de variables internas:

```css
/* Interpolación entre --min y --max usando el progreso público con curva */
calc(var(--min) + (var(--max) - var(--min)) * var(--fluid-progress))
```

---

## 4. Sistema Tipográfico (`fluid.type`)

### 4.1. Escala modular calculada en CSS puro

En lugar de hardcodear 8 pares de tamaños, la escala se deriva de **4 tokens** en CSS puro:

```css
:root {
  --type-base-min: 1rem;      /* 16px en min-w */
  --type-base-max: 1.125rem;  /* 18px en max-w */
  --type-ratio-min: 1.15;     /* Escala más cerrada en móvil / cards pequeñas */
  --type-ratio-max: 1.25;     /* Escala más expresiva en desktop / cards anchas */
}
```

Para cualquier paso `n` (`-2, -1, 0, 1, 2, 3, 4, 5, 6, 7`):
- `min(n) = var(--type-base-min) * pow(var(--type-ratio-min), n)`
- `max(n) = var(--type-base-max) * pow(var(--type-ratio-max), n)`
- `font-size(n) = calc(min(n) + (max(n) - min(n)) * var(--_e))`

La implementación obtiene cada potencia multiplicando o dividiendo el paso anterior en `calc()`, sin llamar a `pow()`, para funcionar también en navegadores que no lo soportan. En los pasos negativos, `max(n)` nunca baja de `min(n)`: con los valores por defecto `.type-xs` se mantiene en `0.756rem` en lugar de encoger al crecer el contenedor.

### 4.2. Clases de escala tipográfica (t-shirt sizing + alias semánticos)

Cada nivel agrupa **tamaño + leading inverso + tracking**, todos impulsados por `--_e` y personalizables vía `--type-<talla>-lh-min/max` / `--type-<talla>-ls-min/max` (o sus alias `--type-<rol>-lh-min/max`, por ejemplo `--type-3xl-lh-min: 0.88; --type-3xl-lh-max: 0.84;` para fuentes condensadas). Las clases principales desacoplan la escala visual de la etiqueta HTML; las clases semánticas anteriores se conservan como alias con los mismos valores (si se definen tokens de ambos nombres, el de la talla tiene prioridad sobre el del alias):

| Clase (alias) | Paso | `line-height` (min → max) | `letter-spacing` (min → max) | Uso semántico sugerido *(guía, no regla)* |
| :--- | :---: | :---: | :---: | :--- |
| `.type-5xl` | `7` | `1.04 → 0.92` | `-0.025em → -0.05em` | Displays gigantes, 404, fuentes condensadas |
| `.type-4xl` | `6` | `1.08 → 0.96` | `-0.02em → -0.045em` | Heroes de alto impacto, portadas |
| `.type-3xl` (`.type-display`) | `5` | `1.15 → 1.02` | `-0.015em → -0.04em` | Heroes, titulares editoriales, KPIs destacados |
| `.type-2xl` (`.type-h1`) | `4` | `1.20 → 1.08` | `-0.01em → -0.03em` | Título principal de página (`<h1>`) |
| `.type-xl` (`.type-h2`) | `3` | `1.25 → 1.12` | `-0.005em → -0.02em` | Secciones (`<h2>`), títulos de card grande |
| `.type-lg` (`.type-h3`) | `2` | `1.30 → 1.18` | `0em → -0.015em` | Subsecciones (`<h3>`), entradillas (*lead*) |
| `.type-md` (`.type-h4`) | `1` | `1.35 → 1.25` | `0em → -0.01em` | Encabezados menores (`<h4>`), cards compactas |
| `.type-base` (`.type-body`) | `0` | `1.60 → 1.50` | `0em → 0em` | Párrafos (`<p>`) y cuerpo principal |
| `.type-sm` | `-1` | `1.50 → 1.45` | `0.005em → 0em` | Metadatos, subtítulos, tablas |
| `.type-xs` | `-2` | `1.45 → 1.40` | `0.02em → 0.01em` | Etiquetas, badges, captions |
| `.type-fluid` | *libre* | `--type-fluid-lh-min/max` (`1.20 → 1.05`) | `--type-fluid-ls-min/max` (`0em → -0.02em`) | Display arbitrario fuera de escala (`--type-fluid-min` → `--type-fluid-max`, no heredable vía `@property`) |

### 4.3. Recorte óptico opt-in (`.type-trim`)

Detrás de `@supports (text-box-trim: trim-both)`, `.type-trim` recorta el *half-leading* superior e inferior del bloque de texto (`text-box-trim: trim-both; text-box-edge: var(--type-trim-edge, cap alphabetic);`) para alinear titulares, botones o texto junto a iconos a su *cap-height* y línea base reales sin alterar el interlineado interno.

*(Opcionalmente, si se usan Variable Fonts, `.vf-wght` modula el peso con el mismo `--_e`. El eje `opsz` sigue al `font-size` real.)*

---

## 5. Sistema Espacial (`fluid.space`)

### 5.1. Escala base fluida

Derivada de `--space-base-min` (`1rem`) y `--space-base-max` (`1.25rem`):

| Token | Multiplicador | Uso típico |
| :--- | :---: | :--- |
| `--space-3xs` | `0.25×` | Separación mínima (icono-texto) |
| `--space-2xs` | `0.5×` | Padding compacto de badges/inputs |
| `--space-xs` | `0.75×` | Gaps pequeños |
| `--space-s` | `1×` | Padding base de elementos |
| `--space-m` | `1.5×` | Padding de cards, separación estándar |
| `--space-l` | `2×` | Separación entre bloques |
| `--space-xl` | `3×` | Margen de secciones medianas |
| `--space-2xl` | `4×` | Padding de secciones amplias |
| `--space-3xl` | `6×` | Espaciado editorial / heroes |

### 5.2. Pares asimétricos (saltos fluidos)

Para casos donde un espacio debe ser compacto en contenedores estrechos pero muy generoso en contenedores anchos:
- `--space-xs-m`: interpola de `xs (min)` a `m (max)`
- `--space-s-l`: interpola de `s (min)` a `l (max)`
- `--space-s-2xl`: interpola de `s (min)` a `2xl (max)` (gutters y secciones)
- `--space-m-xl`: interpola de `m (min)` a `xl (max)`
- `--space-m-2xl`: interpola de `m (min)` a `2xl (max)`
- `--space-l-2xl`: interpola de `l (min)` a `2xl (max)`
- `--space-xl-3xl`: interpola de `xl (min)` a `3xl (max)` (secciones amplias / heroes)

### 5.3. Ritmo vertical ligado a la tipografía (`lh`)

Utilidad `.flow` para mantener ritmo vertical proporcional a la altura de línea actual:

```css
.flow { --_flow-a: var(--flow-space, 1lh); }
.flow > * + * { margin-block-start: var(--_flow-a); }
```

`--flow-space` no se hereda y gobierna solo a los hijos directos. Un `.flow` que es hijo directo de otro necesita dos valores (el del padre para su propio margen y el suyo para sus hijos), así que los niveles alternan entre `--_flow-a` y `--_flow-b`, hasta tres seguidos.

---

## 6. API y Ergonomía de Uso

### Contexto global (Viewport)
Sin agregar atributos extra, `:root` actúa como contexto fluido usando `100svi` (`cqi` sin contenedor).

### Contexto local (Componente / Card)
```html
<!-- Usa valores por defecto de componente o personalizados -->
<article data-fluid data-curve="editorial" style="--fluid-min-w: 18; --fluid-max-w: 48;">
  <div class="card-inner flow" style="padding: var(--space-s-l);">
    <span class="type-xs">Categoría</span>
    <h2 class="type-h2">Una card que se adapta a su propio ancho</h2>
    <p class="type-body">El tamaño, el leading y el padding siguen la misma curva.</p>
  </div>
</article>
```

### Cambiar a modo lineal (global o local)
```css
/* Global (en CSS) */
:root { --fluid-curve-power: 1; }
```
```html
<!-- Global (en HTML) o local en un componente -->
<html data-curve="linear">...</html>
<section data-fluid data-curve="linear">...</section>
```

---

## 7. Compatibilidad de Navegadores

Requiere soporte moderno de CSS (Baseline 2024+):
- Container Queries (`container-type: inline-size`, `cqi`)
- `@property`
- Funciones matemáticas CSS (`tan()`, `atan2()`, `pow()`, `clamp()`)
- `@layer`
- Unidad `lh`

Soporte completo: **Chrome/Edge 120+** (`pow()`), **Safari 16.4+**, **Firefox 128+**.

**Degradación progresiva automática (`@supports not`):**
- **Chrome/Edge 111–119** *(sin `pow()`)*: la escala tipográfica usa multiplicación/división encadenada en `calc()` (sin `pow()`), conservando el escalado fluido `cqi`, las curvas S (`ease-in-out`/`dramatic`) y degradando `editorial`/`ease-out`/`ease-in` a lineal (`var(--_t)`).
- **Chrome 99–110, Safari 15.4–16.3, Firefox 97–127** *(sin `cqi`, `tan(atan2())` o `@property`)*: `--_e` cae automáticamente a `0.5`, manteniendo intactos todos los pasos `--step-*`, los 16 `--space-*`, `.type-fluid` y las primitivas de layout en una escala estática equilibrada.
- **Sin unidad `lh`** *(Chrome 99–108, Safari 15.4–16.3, Firefox 97–119)*: `.flow` y `.flow-tight/normal/loose` caen automáticamente a `em` (`1.5em`, `1em`, `2.25em`).

---

## 8. Historial de cambios

1. **Motor matemático CSS puro (sin `animation`):** Los hijos de `[data-fluid]` pueden animarse libremente y el escalado es inmune a resets de `prefers-reduced-motion`.
2. **Primitivas de layout (`fluid.layout.css`):** `.container-page`, `.stack`, `.cluster`, `.grid-fluid` y `.measure` (`65ch`).
3. **Utilidades direccionales:** `.pt-*`, `.pb-*`, `.mt-*`, `.mb-*` en `fluid.utilities.css`.
4. **Variable Fonts opt-in:** `.vf-wght` / `[data-vf~="wght"]` y `.vf-opsz` / `[data-vf~="opsz"]` conectan `font-weight` y `opsz` a `--_e`.
5. **Leading/tracking configurables y `.type-fluid` (v0.3):** Todos los roles `.type-*` aceptan `--type-<rol>-lh-min/max` y `--type-<rol>-ls-min/max`, y `.type-fluid` interpola rangos arbitrarios (`--type-fluid-from`, `--type-fluid-to`, `--type-fluid-lh-min/max`, `--type-fluid-ls-min/max`) con `@property { inherits: false }` para evitar fugas por herencia al anidar.
6. **Degradación progresiva (`@supports not`, v0.3.1):** Escala modular calculada con `calc()` encadenado (sin `pow()`) y fallbacks automáticos para navegadores sin `pow()`, `cqi`/`tan(atan2())` o `lh`, evitando colapsos de tipografía y espaciado en iOS 15 / WebViews antiguos.
7. **Escala desacoplada, `.type-trim` y calibrador por fuente (v0.4.0):** Clases de escala puras (`.type-xs`–`.type-3xl`) con alias semánticos (`.type-display`, `.type-h1`–`.type-h4`, `.type-body`), recorte óptico opt-in `.type-trim` detrás de `@supports (text-box-trim: trim-both)` y calibrador interactivo por *x-height* en `docs/index.html`.
8. **Ergonomía para frameworks de componentes y escala extendida (v0.5.0):** Ranura `@layer fluid.components` antes de `fluid.utilities`, token público estable `--fluid-progress` (alias `@property` de `--_e`), pasos tipográficos `--step-6`/`--step-7` (`.type-4xl`/`.type-5xl`) y pares espaciales `--space-s-2xl`, `--space-m-2xl` y `--space-xl-3xl`.
9. **Fix de `atan2()` con unidades relativas en Safari y Firefox (v0.5.1):** Registro `@property` (`<length>`) de `--_w-len` (`100cqi`) y `--_rem-len` (`1rem`) antes de `tan(atan2())`, y ajuste de `@supports not` a `tan(atan2(1px, 1px))` para evitar que Safari 18.4–26.0 evalúe `--_e` en `0` o que Firefox (< 162) caiga en el respaldo estático `0.5`.
10. **Fallback sin `@property`, módulos sueltos y minificador (v0.5.2):** Firefox 110–127 y Safari 16.0–16.3 (con `cqi` y `atan2()`, sin `@property`) caen ahora en la escala estática `0.5`; cada archivo de `src/` declara el orden completo de `@layer` para importarse solo o en cualquier orden; y el minificador conserva el espacio previo a `:` en selectores descendientes (`.a :hover`).
11. **Utilidades completas, depuración y pruebas en tres motores (v0.6.0):**
    - Cada familia (`p`, `px`, `py`, `pt`, `pb`, `m`, `mx`, `my`, `mt`, `mb`, `gap`, `flow`) existe para `0`, los 9 pasos y los 7 pares, más `.mx-auto`.
    - `fluid.debug.css` (`fluid-css/debug`) señala usos que fallan en silencio.
    - `--fluid-min-w`, `--fluid-max-w`, `--fluid-component-min-w`, `--fluid-component-max-w` y `--fluid-curve-power` se registran como `<number>`: un valor inválido hereda el del contexto superior.
    - `.type-xs` ya no encoge al crecer el contenedor.
    - La suite corre en Chrome, Firefox y WebKit, también en GitHub Actions.
12. **Documentación responsiva y demos redimensionables (v0.6.1):** `docs/index.html` se adapta de 320 a 1280px (tablas en fichas, índice lateral plegable, sin desborde horizontal). Cada demo cambia su propio ancho con un deslizador o un tirador (`docs/resizer.js`), sin redimensionar la ventana; si el ancho no cabe, se muestra a escala. La demo de revista pasa de `index.html` a `docs/revista.html`, porque GitHub Pages solo publica `docs/`. Sin cambios en el CSS del framework.
13. **API estable (v1.0.0, con cambios incompatibles; guía de migración en `README.md`):**
    - Prefijo opcional, desactivado por defecto: `npx fluid-css --prefix fl --out …` renombra clases y variables para convivir con otro framework.
    - `--flow-space`, `--stack-space`, `--cluster-space`, `--grid-space` y `--grid-min` no se heredan. Un `.flow` anidado ya no hereda el ritmo exterior ni aplica el suyo a su propio margen.
    - `.type-fluid` usa `--type-fluid-min/max`, como el resto de tokens, en lugar de `from/to`.
    - `.vf-opsz` deja el tamaño óptico en manos de `font-optical-sizing: auto` (`opsz` = `font-size` en px). Se retiran `--vf-opsz-min/max`.
14. **Empaquetado y pruebas automatizadas:** `npm run build` genera `dist/fluid.css` + `dist/fluid.min.css` (y sincroniza `docs/fluid.min.css`, versión y tamaño gzip en `docs/index.html` y `README.md`), y `npm test` ejecuta la suite de regresión en Chrome y Firefox sin dependencias externas (WebKit es opcional, vía Playwright).
