# Fluid CSS

Micro-framework CSS independiente, **container-first (`cqi`)** y **guiado por curvas** (con opción `linear`) para tipografía, *leading*, *tracking*, *spacing* y layout intrínseco, sin JavaScript en runtime.

## Instalación y uso

### 1. Como archivo único (HTML estático, Astro, Vite, Next, etc.)
Importa `dist/fluid.css` (o `dist/fluid.min.css`):

```html
<link rel="stylesheet" href="./dist/fluid.min.css" />
```

O desde tu bundler JS/CSS (instalando vía GitHub con tag de versión o paquete local):

```bash
npm install github:carpad88/fluid-css#v1.0.0
```

```js
import "fluid-css"; // o "fluid-css/min"
```

**Prefijo opcional.** Por defecto no hay prefijo. Si otro framework ya define nombres como `.p-m` o `--space-m`, genera una copia con el tuyo (con el paquete ya instalado como arriba):

```bash
npx fluid-css --prefix fl --out src/fluid.css   # --min: minificado · --debug: hoja de depuración
```

Obtienes `.fl-p-m`, `.fl-type-h2`, `--fl-space-m`, etc. No cambian las capas `fluid.*` ni los atributos `data-fluid`, `data-curve` y `data-vf`.

### 2. Regla importante sobre resets y `@layer`
Fluid CSS organiza sus capas en este orden:

```css
@layer reset, fluid.config, fluid.engine, fluid.type, fluid.space, fluid.layout, fluid.components, fluid.utilities;
```

Cualquier reset global de tu proyecto (`* { margin: 0; }`) debe ir dentro de `@layer reset` para no sobrescribir `.flow` ni las utilidades de spacing. En frameworks con `<style>` por componente (Astro, Vue, Svelte), tienes dos caminos limpios: usar directamente los **tokens** (`--step-*`, `--space-*`, `--fluid-progress`) dentro de `<style>`, o envolver las reglas de tu componente en `@layer fluid.components { ... }` para que las clases utilitarias de `fluid.utilities` puedan sobrescribirlas desde el HTML.

### 3. Contexto global vs. componentes (`[data-fluid]`)
- **Viewport (`:root`):** Funciona automáticamente sin atributos extra (`20rem → 80rem`).
- **Componentes / Cards (`[data-fluid]`):** Activa `container-type: inline-size` con rango por defecto `16rem → 48rem`. Los hijos directos (`[data-fluid] > *`) evalúan la escala según el ancho real del componente.

```html
<article class="card" data-fluid data-curve="editorial">
  <div class="p-s-l flow flow-tight">
    <h2 class="type-h2">Título adaptado a la card</h2>
    <p class="type-body">Tamaño, leading, tracking y padding en una sola curva.</p>
  </div>
</article>
```

### 4. Curvas disponibles (`data-curve`)
`editorial` *(default, ease-out suave `p=1.65`)* · `linear` (`p=1`) · `ease-out` (`p=2.4`) · `ease-in` (`p=2.2`) · `ease-in-out` *(smoothstep)* · `dramatic` *(smootherstep)*  
El motor usa matemática CSS pura (`pow()`, `clamp()`, `tan(atan2())`) sin `@keyframes` ni `animation`, por lo que es inmune a `prefers-reduced-motion` y no interfiere con animaciones de tus componentes. También puedes ajustar `--fluid-curve-power` directamente.

### 5. Tipografía configurable, `.type-trim` y Variable Fonts (opt-in)
- **Escala desacoplada + alias semánticos:** usa tallas puras (`.type-xs` hasta `.type-5xl`, `--step--2` a `--step-7`) o sus alias semánticos equivalentes (`.type-body`, `.type-h4`–`.type-h1`, `.type-display`).
- **Leading y tracking por nivel:** cada `.type-*` acepta `--type-<talla>-lh-min/max` y `--type-<talla>-ls-min/max` (así como sus alias `--type-<rol>-lh-min/max`, ej. `--type-3xl-lh-min: 0.88; --type-3xl-lh-max: 0.84;`).
- **Recorte óptico (`.type-trim`):** opt-in progresivo (`@supports (text-box-trim: trim-both)`) que recorta el *half-leading* superior/inferior a `cap alphabetic` (personalizable con `--type-trim-edge`).
- **Pares libres fuera de escala (`.type-fluid`):** interpola cualquier rango (`--type-fluid-min/max`, `--type-fluid-lh-min/max`, `--type-fluid-ls-min/max`) con la misma curva `--_e`, protegido contra herencia accidental con `@property { inherits: false }`.
- **Variable Fonts:** `.vf-wght` vincula el peso a `--_e`. El tamaño óptico (`opsz`) sigue al `font-size` real; `.vf-opsz` lo reactiva si otra hoja lo desactivó.

### 6. Utilidades y depuración
- **Utilidades:** `.p`, `.px`, `.py`, `.pt`, `.pb`, `.m`, `.mx`, `.my`, `.mt`, `.mb`, `.gap` y `.flow` existen para todos los valores: `0`, `3xs`–`3xl` y los pares (`xs-m`, `s-l`, `s-2xl`, `m-xl`, `m-2xl`, `l-2xl`, `xl-3xl`).
- **`fluid-css/debug`:** hoja opcional para desarrollo que marca en rojo los usos que fallan en silencio, como `.p-m` sobre el propio `[data-fluid]` o un `data-curve` mal escrito. No la incluyas en producción.

## Migrar de 0.6 a 1.0

| Antes | Ahora |
| :--- | :--- |
| `--type-fluid-from` / `--type-fluid-to` | `--type-fluid-min` / `--type-fluid-max` |
| `--vf-opsz-min` / `--vf-opsz-max` | Retiradas: `opsz` sigue al `font-size` real |
| `--flow-space`, `--stack-space`, `--cluster-space`, `--grid-space` y `--grid-min` se heredaban | Solo afectan al elemento donde se definen. Para un valor global: `.stack { --stack-space: … }` |
| `.flow-*` o `--flow-space` en un hijo cambiaba su propio margen | Cambia solo el de sus hijos. Para un hijo concreto: `.mt-*` |

`fluid-css/debug` marca en rojo las variables retiradas que queden en atributos `style`.

## Documentación interactiva

Consulta la [documentación](https://carpad88.github.io/fluid-css/) y la [demo de revista](https://carpad88.github.io/fluid-css/revista.html), o abre [`docs/index.html`](./docs/index.html) en local, para ver la guía completa y la referencia de tokens (tipografía, espacio, curvas, `[data-fluid]`, primitivas de layout como `--grid-min`, utilidades y accesibilidad). La propia documentación está construida con Fluid CSS como caso de uso en vivo.

## Build y pruebas

```bash
npm run build
npm test
```

`npm run build` genera `dist/fluid.css`, `dist/fluid.min.css` y sincroniza `docs/fluid.min.css` sin dependencias externas. `npm test` usa los navegadores instalados (Chrome y Firefox); para añadir WebKit:

```bash
npm i --no-save playwright && PLAYWRIGHT_SKIP_BROWSER_GC=1 npx playwright install webkit
```

Con `FLUID_BROWSERS=chrome,firefox,webkit` los tres son obligatorios. Consulta [SPEC.md](./SPEC.md) para el detalle técnico completo.
