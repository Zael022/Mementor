# Mejoras móviles de MENTOR IA

Comparación desde la revisión `1837e1a` de `origin/despliegue-nube`. Las imágenes corresponden a la primera pantalla visible en Chromium con emulación táctil, 320 × 800 px CSS, tema claro y texto al 150 %. Ambas pasadas usaron las mismas rutas y el mismo procedimiento para crear el curso temporal. Las horas relativas se calculan al ejecutar la prueba. Algunas acciones requieren desplazar la página o preparar actividad adicional.

| Pantalla | Ruta | Antes | Después | Cómo reproducir o verificar |
| --- | --- | --- | --- | --- |
| Inicio | `/estudiante/inicio` | [Antes](antes/inicio.png) | [Después](despues/inicio.png) | Abrir con una clase programada y revisar qué aparece antes de las demás clases. |
| Clases | `/estudiante/cursos` | [Antes](antes/clases.png) | [Después](despues/clases.png) | Leer el nombre largo e identificar la acción para abrirlo. |
| Mi progreso | `/estudiante/progreso` | [Antes](antes/progreso.png) | [Después](despues/progreso.png) | Seleccionar A, cambiar a B con solicitudes retenidas y volver a A. Liberar B al final. Simular un error de recomendaciones y pulsar Reintentar. |
| Mi plan | `/estudiante/plan` | [Antes](antes/plan.png) | [Después](despues/plan.png) | Abrir un plan vigente, localizar la sesión de hoy, marcarla y abrir Más acciones. |
| Mi actividad | `/estudiante/actividad` | [Antes](antes/actividad.png) | [Después](despues/actividad.png) | Con actividad registrada, seleccionar un día del gráfico y consultar la misma cifra en la tabla. |
| Pendientes | `/pendientes` | [Antes](antes/pendientes.png) | [Después](despues/pendientes.png) | Cambiar entre Asignado, Faltante y Entregado y revisar sus contadores. |
| Calendario | `/calendario` | [Antes](antes/calendario.png) | [Después](despues/calendario.png) | Seleccionar Mes y desplazar la cuadrícula. Comprobar que cada fecha se desplaza con su día. Probar Hoy y las flechas. |
| Sala | `/foros` | [Antes](antes/sala.png) | [Después](despues/sala.png) | Elegir una sala cuyo nombre ocupe varias líneas. Abrir Nuevo tema, rellenar y publicar. |
| Biblioteca | `/biblioteca` | [Antes](antes/biblioteca.png) | [Después](despues/biblioteca.png) | Abrir Mis libros descargados y comprobar los mensajes de carga, error y catálogo vacío. |
| Menú y perfil | `/biblioteca` | [Antes](antes/menu.png) | [Después](despues/menu.png) | Abrir el panel, recorrerlo en ambas direcciones con Tab, cerrar con Escape o tocar fuera, y repetir con la ruta actual y otra ruta. |

La primera pasada midió 330 px de ancho del documento en Calendario con un viewport de 320 px. El encabezado y las fechas mensuales tenían desplazamientos independientes. La regresión comprueba el ancho del documento y el centro de cada fecha respecto a su encabezado. También revisa el tamaño táctil y los destinos de navegación. Los tamaños comprobados por la prueba de navegador están definidos en `frontend/e2e/mejoras-moviles.spec.js`.

El cambio A → B → A y el error de recomendaciones se simulan con promesas que la prueba resuelve en un orden controlado. Véase `frontend/tests/EstudianteProgreso.test.jsx`. Las mediciones visuales se pueden repetir con Playwright y una base aislada cuyo nombre termine en `_e2e`. `MENTOR_CAPTURAS=despues` guarda los PNG en `frontend/capturas/salida/mejoras-moviles`.
