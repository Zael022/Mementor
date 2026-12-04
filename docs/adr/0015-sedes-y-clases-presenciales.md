# ADR 0015 · Sedes físicas y mapa de clases presenciales (Parte E)

**Estado:** aceptada · 2026-12-02. Decisiones de Rossman:
- mapas de OpenStreetMap;
- «Cómo llegar» con Google Maps y Waze;
- sedes, edificios y aulas con foto opcional de la entrada (el plano interno queda para después);
- sin «estás a X km».

## Contexto
Algunas instituciones dan clases presenciales. Estudiantes y docentes necesitan saber dónde es cada clase y cómo llegar, sin que MENTOR conozca su ubicación.

## Decisiones
1. **Modelo** (migración `20261202000600-sedes-y-clases-presenciales`).
   - `campuses`: nombre, dirección escrita, coordenadas, horario, teléfono, notas de acceso, indicaciones y foto.
   - `campus_buildings`: nombre, coordenadas opcionales, indicaciones, rampa, ascensor, baño accesible y foto.
   - `classrooms`: sede, edificio opcional, piso, capacidad e indicaciones.
   - Nombres únicos dentro de su nivel. Una institución sin sedes sigue en modo virtual.
2. **Clases.**
   - `class_sessions.modality` puede ser `virtual`, `in_person` o `hybrid`; `classroom_id` se pone en nulo si se borra el aula, y `meeting_url` pasa a ser opcional.
   - Reglas: la virtual exige enlace; la presencial exige aula y no guarda enlace; la híbrida exige ambos. El aula debe ser de la institución del curso.
   - Una clase presencial no tiene «Entrar» (409 `SESSION_IN_PERSON`).
   - Cambiar el aula o la modalidad avisa por correo (`session.place_changed`, Parte F), salvo que el docente desmarque «Avisar».
   - No se borra una sede, edificio o aula con clases próximas (409).
3. **Quién ve y quién gestiona.** Todas las personas de la institución leen las sedes. Solo `institution_admin` las crea, edita o borra, validado en la ruta y en el servicio. `platform_admin` no tiene acceso, y otra institución recibe 404.
4. **Mapa.**
   - Leaflet con mosaicos de OpenStreetMap: gratis, sin clave, con la atribución visible.
   - El mapa vive en su propio paquete (`MapaLugar`, unos 44 KiB gzip) y solo se descarga al abrir una sede o el lugar de una clase. La carga inicial no cambia (98,6 KiB).
   - Los marcadores son círculos dibujados, sin imágenes externas. Con «menos movimiento», el mapa no anima.
   - La CSP del frontend agrega solo `https://tile.openstreetmap.org` en `img-src`.
5. **Cómo llegar.**
   - Enlaces a Google Maps (`dir/?api=1&destination=lat,lng`) y Waze (`ul?ll=lat,lng&navigate=yes`) con solo el destino.
   - No hay servicio de rutas pagado. MENTOR no pide ni guarda la ubicación de la persona.
6. **El texto primero.** La dirección, las indicaciones de la sede, del edificio y del aula, y la accesibilidad siempre se muestran como texto. El mapa es un apoyo. Las coordenadas se pueden escribir o elegir con un clic en el mapa.
7. **Fotos.**
   - PNG, JPG o WebP de hasta 3 MB, con la firma del archivo comprobada.
   - Se guardan en el área privada `places` del almacén. Se sirven solo a personas de la institución, con `Content-Security-Policy: default-src 'none'` y `nosniff`.

## Consecuencias
- La política de mosaicos de OSM pide un uso moderado. Si el tráfico creciera mucho, habría que contratar un proveedor de mosaicos (cambia solo `MOSAICOS` y la CSP).
- Las coordenadas las escribe la administración: un error lleva a otro lugar. Por eso las indicaciones de texto y la foto de la entrada complementan el punto del mapa.
