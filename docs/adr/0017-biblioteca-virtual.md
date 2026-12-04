# ADR 0017 · Biblioteca virtual con lectura sin conexión (Parte G)

**Estado:** aceptada · 2026-12-02. Decisiones de Rossman:
- suben libros la administración y los docentes; lo de los docentes pasa por la revisión de la administración;
- formatos PDF y EPUB;
- hasta 100 MB por libro (la institución decide qué sube y cada estudiante, qué descarga);
- tiempo de lectura en línea registrado solo con actividad y mostrado aparte, sin peso en la dedicación.

## Decisiones
1. **Derechos de autor.**
   - Cada libro guarda su licencia (dominio público, CC0, variantes CC, libro de texto abierto, publicación propia o licencia institucional), su autoría, su fuente y quién lo subió.
   - Sin licencia válida no se publica. La fuente es obligatoria, salvo en las publicaciones propias.
   - `allow_download = false` deja el libro como «solo lectura en línea»: no hay descarga ni copia sin conexión.
   - No hay libros de ejemplo.
2. **Modelo** (migración `20261202000800-biblioteca-virtual`):
   - `library_books` guarda los metadatos, el archivo y la portada en el área `library` del almacén, la licencia, el estado (`pending`, `published`, `rejected`, `archived`) y los contadores agregados `read_count` y `download_count`.
   - `library_course_readings` guarda las lecturas de cada curso.
   - `library_reading_progress` guarda la posición de lectura de cada persona, que solo ve esa persona.
   - `library_reading_daily` guarda los segundos de lectura activa por día y por curso, sin registrar qué libro se leyó.
3. **Archivos.**
   - Se comprueba la firma (`%PDF-`; en EPUB, un ZIP con `mimetype` = `application/epub+zip`), con nombres aleatorios y límite de 100 MB (`LIBRARY_BOOK_MAX_MB`). La portada puede ser PNG, JPG o WebP de hasta 2 MB.
   - Al servir un archivo: `nosniff`, `Content-Security-Policy: default-src 'none'; sandbox` y `Cache-Control: private, no-store`.
4. **Lectura.**
   - pdf.js y epub.js se cargan solo al abrir un libro. pdf.js usa `isEvalSupported: false` y un único worker para toda la sesión.
   - El EPUB va en un marco aislado sin scripts (`allowScriptedContent: false`).
   - El lector tiene paginación con teclado, zoom, búsqueda de texto, modo oscuro y tamaño de letra en EPUB, y recuerda la última posición.
5. **Descarga.** Se hace con un enlace firmado de 5 minutos (JWT con el libro y la persona). Además del enlace, pide la sesión de la misma persona: un enlace vencido responde 410 y el de otra persona, 403.
6. **Sin conexión (PWA).**
   - Con `vite-plugin-pwa` y Workbox, el service worker guarda solo la estructura de la app: HTML, JS, CSS, fuentes e íconos.
   - `/api` queda fuera del respaldo de navegación y no hay reglas de caché en tiempo de ejecución, así que nunca guarda notas, mensajes ni datos personales.
   - Los libros los guarda la app en Cache Storage (`mentor-libros-v1`, una clave por persona), solo cuando la persona lo pide.
   - «Mis libros descargados» (`/sin-conexion/libros`) funciona sin red. Muestra el espacio con `navigator.storage.estimate`, pide almacenamiento persistente y permite borrar.
   - El progreso hecho sin conexión queda pendiente y se sincroniza al volver la red; si llega un progreso más viejo, no pisa al guardado.
7. **Privacidad y dedicación.**
   - Lecturas y descargas se cuentan por libro de forma agregada.
   - El tiempo de lectura cuenta solo con la pestaña visible y algún cambio de página o desplazamiento en los últimos 2 minutos, con latidos de hasta 60 s y sin repetidos.
   - El docente lo ve como columna aparte, solo de las lecturas de su curso. No suma al tiempo activo ni dispara avisos de la Parte B, y las cifras diarias se borran a los 12 meses.
8. **Lecturas del curso.** El docente asigna libros publicados y se avisa a los estudiantes (Parte F, `reading.assigned`). Aparecen en «Trabajo» del curso del estudiante y en «Contenidos» del docente.

## Consecuencias
- Un libro guardado sin conexión queda en el dispositivo, aunque se cierre la sesión. La persona lo borra desde «Mis libros descargados».
- epub.js no tiene mantenimiento activo. Su dependencia `@xmldom/xmldom` se fija a la versión corregida con `overrides`; si aparece otra falla, se puede cambiar de lector sin tocar el backend.
