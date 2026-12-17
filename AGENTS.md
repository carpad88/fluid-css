# Fluid CSS — Convenciones del repositorio

## Fuente única de verdad de versión y build
- La versión vive en `package.json`.
- Ejecutar `npm run build` regenera `dist/fluid.css`, `dist/fluid.min.css`, sincroniza `docs/fluid.min.css` y actualiza automáticamente la versión y el peso gzip en `docs/index.html` y `README.md`.
- Ejecutar `npm test` corre `npm run build` seguido de la suite de regresión en Chrome headless (`tests/fluid.test.mjs`).

## Flujo de release / merge a `main`
Cuando se agreguen cambios funcionales o fixes y el usuario pida hacer merge a `main` y push:
1. Hacer bump semver en `package.json` (`patch` para fixes/fallbacks, `minor` para nuevas clases/utilidades/features compatibles, `major` para breaking changes) y anotar el cambio en `SPEC.md`.
2. Ejecutar `npm test` para regenerar `dist/`, sincronizar versión/gzip en `docs/` y `README.md`, y verificar que todas las pruebas pasen.
3. Commitear los cambios, hacer merge a `main`, crear el tag anotado o ligero `v<version>` y hacer push de `main` y del tag (`git push origin main --tags`).
