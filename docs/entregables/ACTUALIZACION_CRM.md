# Fuentes de actualización de entregables para CRM

## Actualización pendiente del 3 de diciembre de 2026

Se actualizaron las fuentes `docs/datos/modelo.json`, `diccionario-de-datos.md` y `er-general.svg` desde una base de pruebas migrada, además de los ADR 0004 y 0019, el inventario y el registro de riesgos. Los diagramas PNG general y CRM se regeneraron desde sus SVG. Los Word y PDF existentes todavía no incorporan el cierre y redondeo de notas ni las preferencias del catálogo. También deben actualizarse sus capturas de interfaz.

No se modificaron los Word ni los PDF porque esta sesión no dispone de Python instalado ni de un ejecutable LibreOffice accesible para el flujo de render y revisión visual requerido por la guía `documents:documents`. Regenerar los documentos desde las fuentes, renderizar todas sus páginas y revisarlas antes de usarlos como entregables actualizados.

Fecha: 2026-11-20. Los archivos Word y PDF existentes no fueron regenerados en esta sesión. `py -0p` informó que no hay Python instalado; no se encontró LibreOffice ni el cargador de dependencias de documentos necesario para usar el renderer empaquetado. Se extrajo el texto del documento original del taller mediante XML para contrastar requisitos; no se evaluó su diseño.

Fuentes actualizadas: `docs/CRM.md`, ADR 0006, contratos de API, inventario/riesgos, `docs/datos/modelo.json`, diccionario y SVG desde migraciones, capturas `docs/mockups/crm-*`. `frontend/e2e/crm.spec.js` reproduce la captura de ficha y las combinaciones escritorio/móvil, claro/oscuro, normal/alto contraste. `backend/src/scripts/exportDataModel.js` reproduce el modelo desde una base aislada migrada. El ajuste medido del color de acciones se registra en `docs/marca/colores-accesibles.md`.

Pendientes exactos para un entorno con renderer de documentos:

- `Modelo_de_datos_MENTOR_AI.docx` y `.pdf`: incorporar ocho tablas CRM y diagrama adicional, actualizar conteos y campos desde las fuentes generadas.
- `Anteproyecto_MENTOR_AI.docx` y `.pdf`: incorporar alcance, historias, permisos, flujos y capturas de admisiones.
- `Libro_de_marca_MENTOR_AI.docx` y `.pdf`: actualizar naranja de acciones y combinaciones de contraste de la interfaz; conservar el logo.
- `Plan_de_Produccion_MENTOR_AI.docx` y `.pdf`: añadir migraciones CRM, privacidad/retención, cuotas/modelos, procedimientos de prueba y backlog de integraciones sin enviar ni desplegar.

Después de actualizar cada Word, ejecutar `render_docx.py`, inspeccionar todas sus páginas y generar el PDF correspondiente. No considerar los binarios viejos como evidencia de la implementación CRM. No se afirma una evaluación integral WCAG, cumplimiento legal, despliegue o verificación real de proveedores.
