# ADR 0019 — Intereses personales y sugerencias del catálogo

Fecha: 2026-12-03 · Estado: implementada, pendiente de aceptación de despliegue

Tras confirmar su correo e iniciar sesión, una cuenta personal nueva puede indicar áreas de interés y nivel, meta, tiempo, horarios, modalidad, provincia y cantón opcionales, presupuesto y moneda, idioma, interés en un certificado y necesidades opcionales de accesibilidad. Puede saltar el cuestionario y editar o borrar las respuestas después. A las cuentas anteriores no se les presenta el cuestionario automáticamente; sí se les solicita aceptar el aviso de privacidad actualizado.

Las respuestas se guardan en `catalog_preferences`, solo son accesibles desde la propia cuenta, se incluyen en su copia y se borran con la baja. No se muestran agregados a instituciones. Se conservan hasta que la persona las borra o solicita la baja; no tienen una expiración automática. Para menores se exige autorización de la persona responsable para la versión vigente del aviso. La política de privacidad se actualiza y se vuelve a presentar para aceptación.

Las recomendaciones son deterministas. Se filtran fichas públicas de cursos publicados e instituciones activas por modalidad, idioma y presupuesto; para presupuestos máximos se aceptan cursos gratuitos o de la moneda elegida sin conversión. Se buscan palabras completas asociadas a los intereses en título y texto público, y se ordenan por coincidencias y nivel. Se explica cada coincidencia usando solo la ficha. El resultado se pagina; el catálogo completo siempre sigue disponible.

El catálogo actual no tiene categorías formales ni datos verificables sobre accesibilidad, certificados u horarios. No se infieren: si se pide accesibilidad se informa la limitación y no se presentan coincidencias como verificadas. La meta solo suma prioridad cuando aparece una palabra relacionada en la ficha; horario, ubicación y certificado se guardan para uso futuro y no cambian el orden. La búsqueda semántica no existe en esta rama. No se usa IA ni se crea contenido de ejemplo.
