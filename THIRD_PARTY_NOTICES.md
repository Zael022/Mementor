# Avisos de terceros

## React Bits · Shape Grid
`frontend/src/Componentes/ShapeGrid.jsx` y `ShapeGrid.css` provienen de React Bits (github.com/DavidHDev/react-bits, variante JavaScript + CSS), con cambios marcados en el encabezado del archivo.

MIT + Commons Clause License Condition v1.0 — Copyright (c) 2026 David Haz.
Se permite usar, copiar, modificar, fusionar, publicar y distribuir el software como parte de una aplicación, sitio o producto, siempre que se incluya este aviso. La cláusula Commons Clause prohíbe vender, sublicenciar o redistribuir los componentes por sí mismos (solos, en paquete o como versión portada). El software se entrega «tal cual», sin garantía. Texto completo: https://github.com/DavidHDev/react-bits/blob/main/LICENSE.md

## Aceternity UI · File Upload
`frontend/src/Componentes/CargaArchivo.jsx` adapta la estructura del componente File Upload de Aceternity UI (https://ui.aceternity.com/components/file-upload): zona con patrón de cuadrícula, `react-dropzone` y una ficha animada con Motion. Se reescribió en JSX con los estilos del proyecto. Antes de redistribuir el proyecto, revisa la licencia vigente en el sitio de Aceternity UI: no se pudo consultar desde el entorno donde se hizo esta adaptación.

## Bibliotecas npm
Se instalan desde npm con sus propias licencias (consulta `node_modules/<paquete>/LICENSE`):

| Paquete | Licencia | Dónde |
| --- | --- | --- |
| `motion` | MIT | frontend |
| `@react-spring/web` | MIT | frontend |
| `react-dropzone` | MIT | frontend |
| `leaflet` | BSD-2-Clause | frontend (mapa de sedes, carga diferida) |
| `pdfjs-dist` | Apache-2.0 | frontend (lector de PDF, carga diferida) |
| `epubjs` | BSD-2-Clause | frontend (lector de EPUB, carga diferida) |
| `@xmldom/xmldom` | MIT | frontend (dependencia de epubjs, fijada a la versión corregida) |
| `vite-plugin-pwa` / Workbox | MIT | frontend (aplicación instalable y sin conexión) |
| `gsap` | Standard «No Charge» GSAP License (https://gsap.com/standard-license); no es MIT | frontend |
| `@gsap/react` | Standard «No Charge» GSAP License (https://gsap.com/standard-license); no es MIT | frontend |
| `@anthropic-ai/sdk` | Apache-2.0 | backend |
| `google-auth-library` | Apache-2.0 | backend |
| `unpdf` | MIT | backend |
| `mammoth` | BSD-2-Clause | backend |
| `@axe-core/playwright` y `axe-core` | MPL-2.0 (solo desarrollo: pruebas de accesibilidad, no se distribuyen con la aplicación) | frontend |

## GSAP
`gsap` y `@gsap/react` (GreenSock) se usan bajo la Standard «No Charge» GSAP License, que no es una licencia MIT. Antes de redistribuir el proyecto, revisa sus condiciones en el texto completo: https://gsap.com/standard-license

## OpenStreetMap
Los mapas de las sedes (Parte E) usan mosaicos de `tile.openstreetmap.org`. Los datos son © colaboradores de OpenStreetMap, con licencia ODbL (https://www.openstreetmap.org/copyright), y la atribución se muestra en cada mapa. El uso respeta la política de mosaicos de la OSMF (https://operations.osmfoundation.org/policies/tiles/): el mapa solo se carga al abrir una sede o una clase presencial, sin descargas masivas ni uso fuera de la aplicación. Si el tráfico creciera mucho, conviene pasar a un proveedor de mosaicos propio o contratado.
