# Estado de desarrollo — mantener actualizado

## Sesión 2026-12-15 · Clases en vivo: invitados por enlace y chat con avisos al docente

Rama `fix/botones-desplegables-tarjeta`, sin publicar en `despliegue-nube`. Daisy aprobó los diseños antes de cada cambio.

- **Desplegables de las tarjetas** (opción B): en Tareas, Evaluaciones y Clases se separan y se contornean (`.tarjeta.con-desplegables`).
- **Barra de las pestañas del curso** (opción A): `.pestanas` tiene una barra fina sin flechas, que se vuelve azul al pasar el puntero.
- **Orbi más presente:**
  - Entra con un salto y luego flota en el diálogo de confirmación.
  - Aparece en los estados vacíos (`EstadoVacio`, prop `orbi`) y en la página 404.
  - Celebra al guardar (`Componentes/OrbiGuardado.jsx`, `celebrarGuardado()` en `services/confirmacion.js`).
  - Saluda en la entrada de invitados.
  - Respeta «ocultar mascotas» y el movimiento reducido.
- **Invitados por enlace:**
  - Migración `20261215000100-invitados-y-chat.js`: `class_sessions.guest_link_token` y las tablas `class_guests` y `class_chat_messages`.
  - El docente crea, copia, renueva o desactiva el enlace desde la tarjeta de la clase (`EnlaceInvitados.jsx`).
  - Página pública `/invitado/:token` (`Pages/InvitadoClase.jsx`): la persona entra directo con su nombre, sin cuenta.
  - El token de LiveKit del invitado tiene `canPublish:false` y `canPublishData:true`: puede ver, escuchar y usar el chat.
  - El acceso del invitado es un secreto aleatorio que viaja en el encabezado `X-Invitado`. Se guarda como hash.
  - El docente puede sacar a un invitado desde «Ver asistencia», que lo expulsa de LiveKit con `RemoveParticipant`. Con el mismo acceso, el invitado no vuelve a entrar (`GUEST_REMOVED`).
  - Límite de 100 invitados por clase, con limitadores de solicitudes en las rutas públicas.
  - Todo queda en la bitácora.
- **Chat de la clase** (`Componentes/ChatClase.jsx`):
  - Los mensajes se guardan en la base.
  - Se consulta cada 4 s y hay un aviso inmediato por la sala de LiveKit (tema `chat`).
  - Se puede escribir desde 15 min antes hasta 30 min después de la clase.
  - Al docente le avisa de cada mensaje de otra persona:
    - Un aviso dentro de la sala.
    - Una notificación del sistema y el contador «(n)» en el título cuando la pestaña está oculta o sin foco.
    - Un sonido corto.
    - La marca «sin atender», con «Marcar como atendido» por mensaje o todos a la vez.
  - La tarjeta de la clase muestra «N mensajes sin atender», «N invitado(s)» y «Ver chat».
  - `SalaVideo.jsx` reúne el mosaico compartido, con la insignia Docente/Invitado.
- **Clases de prueba en producción:** ids 7–12, creadas por la API con el docente de prueba en los cursos «… · prueba». Se pueden eliminar desde la interfaz.

Verificación local:
- Backend:
  - Lint aprobado.
  - Suite completa en PostgreSQL: 433 de 433 pruebas aprobadas. Se actualizó `webSecurity.test.js` por el nuevo encabezado CORS `X-Invitado`.
  - Suite completa en MySQL 8: 432 aprobadas y 1 omitida (la de RLS, que solo aplica a PostgreSQL).
- Frontend: lint, 300 pruebas y compilación aprobados.
- Recorrido real en Chromium con un servidor LiveKit 1.8.4 local en modo dev, detrás de TLS propio, con la base `_e2e`: 29 de 29 comprobaciones.
  - El invitado ve el video del docente y no tiene micrófono, cámara ni pantalla.
  - El chat funciona en los dos sentidos, con avisos y notificación con la pestaña oculta.
  - Funcionan las insignias, marcar como atendido, sacar al invitado y desactivar el enlace.
- Ese recorrido destapó y corrigió tres fallas, cada una con prueba:
  - El primer mensaje no avisaba si la sala abría sin mensajes.
  - Las consultas cruzadas podían repetir un aviso.
  - La insignia de rol se cortaba con nombres largos.
- El invitado expulsado podía volver a entrar con un clic; también se corrigió.
- Sin desplegar: la migración corre al publicar la rama.

## Sesión 2026-12-15 · Subidas a Supabase Storage rechazadas

«Subir foto» del perfil respondía «No se pudo completar la solicitud.». Los registros de Supabase mostraban `POST 400 FST_ERR_VALIDATION: headers must have required property 'authorization'` en `storage.object.upload`, y el bucket `mentor-originales` estaba vacío. Ninguna subida llegaba al bucket: materiales, comprobantes, biblioteca y fotos de sedes tenían la misma falla. `services/supabaseStorage.js` enviaba la clave `sb_secret_…` solo en `apikey`. Ahora también la envía en `Authorization: Bearer`, idéntica a `apikey`, que Supabase acepta por compatibilidad. El doble de `tests/supabaseStorage.test.js` ahora exige ese encabezado, como la API real.

Verificación local: con el código anterior fallan 2 de las 3 pruebas de `supabaseStorage.test.js`; con el arreglo pasan las 3. También pasan las 9 de `profile.test.js` y `storage.test.js` (PostgreSQL local de prueba) y el lint del backend. Sin migraciones. Sin verificar en producción hasta publicar la rama.

## Sesión 2026-12-11 · Despedida al cerrar sesión

Después de aceptar «¿Deseas cerrar sesión?», Orbi aparece saludando sobre un velo difuminado con «¡Hasta pronto, nombre!» y «Cerrando tu sesión…». Dura unos 1,5 s, mientras el servidor cierra la sesión, y luego se desvanece sobre el inicio de sesión. Con menos movimiento se muestra quieta unos 0,7 s. Se anuncia con `role="status"`.

Archivos: `services/confirmacion.js` (`mostrarDespedida`), `Componentes/Confirmaciones.jsx`/`.css` y `context/SesionContext.jsx`. Prueba nueva en `tests/Despedida.test.jsx`.

Verificación local: lint y 295 pruebas de frontend; Playwright `acceso.spec.js` 4 de 4.
## Sesión 2026-12-11 · Tutor con avisos variados y lecciones sugeridas

Daisy mostró en un video que el tutor repetía siempre «El material publicado de este curso no cubre esta pregunta», incluso ante «¿qué materia estamos viendo?». En `backend/src/services/tutorRespuestasLocales.js` se arman, sin modelo, respuestas que usan solo datos reales del curso: el título, la descripción y las lecciones publicadas.
- **Sin respaldo (`NO_EVIDENCE`):** el aviso nombra lo que se buscó, cambia de frase en cada turno y tiene una versión propia si se repite la pregunta. También lista hasta 4 lecciones publicadas, primero las que comparten palabras con la pregunta.
- **Saludo, agradecimiento y «¿de qué es este curso?»:** responden con `GREETING`, `THANKS` y `COURSE_OVERVIEW`, sin llamar al modelo y sin gastar cuota.
- **Lecciones sugeridas:** la API devuelve `suggestions`, también en el historial. El chat las muestra como fichas con las clases existentes `.chips`/`.chip`, y cada ficha pregunta «Explícame «lección»».

Se mantiene la regla de no llamar al modelo sin evidencia.

Verificación local: backend lint y 461 de 461 pruebas en PostgreSQL; tutor, streaming y evals en MySQL 41 de 41; frontend 293 pruebas; Playwright `tutor.spec.js` 6 de 6. Sin migraciones.

## Sesión 2026-12-11 · Pausa estático con el estilo plano

`Componentes/Pausa.jsx` (portada, bienvenida de regreso, configuración, estados vacíos y ruta de lecciones) ahora usa el mismo estilo plano sin contornos, la paleta y la cara de Pausa paseante (`utils/pausaAnimada.js`). Se conservan las poses (bienvenida, leyendo, dormido y las expresiones del paseante), las coordenadas y los nombres `data-parte`, así que las animaciones de GSAP y `useMascotaViva` siguen igual. Se regeneraron `docs/marca/mascotas/estados/pausa-{bienvenida,leyendo,dormido}` con `scripts/exportar-mascotas.mjs`. Daisy aprobó las capturas de antes y después en cada lugar.

Verificación local: lint y 293 pruebas de frontend. Sin migraciones.

## Sesión 2026-12-11 · Inicio de sesión animado

Se adaptó el componente «modern animated sign in» a JSX y CSS propio en `frontend/src/Componentes/ui/InicioSesionAnimado.jsx` (sin TypeScript, Tailwind, shadcn ni Next.js, por las reglas del proyecto; `motion` ya estaba instalado y se usan los íconos propios en lugar de lucide-react). El inicio de sesión suma órbitas con íconos y ondas detrás del título (prop `escena` de `Portada`, oculta en móvil), brillo que sigue al puntero en los campos, revelado en cascada del formulario y botón con degradado. Se conservan Pausa, el logo, la cuadrícula con onda de entrada y las partículas de la contraseña; con menos movimiento no hay animación. Se omitió el botón de Google porque ese acceso no existe.

Verificación local con PostgreSQL 16: backend 458 pruebas aprobadas; frontend lint, 293 pruebas y compilación aprobados; Playwright 123 aprobadas, 2 omitidas y 1 fallo en `e2e/pagos.spec.js` (no aparece «MODO DE PRUEBAS: no se cobra dinero»), que también falla sin este cambio en `despliegue-nube`. Sin despliegue.

## Sesión 2026-12-11 · Catálogo de prueba para compras

Daisy no podía probar compras ni ver el catálogo como aprendiz externo porque no había cursos públicos. Con `DEMO_MODE=on`, el modo de prueba ahora crea cuatro cursos públicos con ficha publicada en la «Institución de prueba» (dos gratis, uno en colones con fechas y cupo, uno en dólares). La cuenta de aprendiz de prueba ya cursa el de HTML. Detalle en ADR 0011, punto 7. Sin migraciones; con el modo apagado no se crea nada.

Prueba nueva en `tests/demo.test.js`: las fichas pasan el mismo validador del formulario, no se duplican, se ven sin sesión y la aprendiz compra el curso en colones con la pasarela simulada y entra al curso.

Verificación local con PostgreSQL 16: backend lint y 459 de 459 pruebas; frontend lint, 292 pruebas y compilación; Playwright 124 aprobadas, 2 omitidas y ningún fallo (la corrida completa se cortó por tiempo en la prueba 109 y las 16 restantes de teléfono se corrieron aparte). No se probó en MySQL local. Capturas del catálogo con el modo encendido revisadas a mano. Nada desplegado.

## Sesión 2026-12-11 · Carga diferida de navegación

La estructura de navegación autenticada se carga al acceder a ella y también al abrir el catálogo con sesión; las rutas públicas no necesitan cargarla inicialmente. En compilaciones locales comparables, el bloque principal pasó de 113,85 kB (36,99 kB gzip) a 69,52 kB (23,22 kB gzip), y vendor-motion dejó de aparecer en la precarga del HTML. El precaché completo pasó de 190 entradas / 4439,04 KiB a 202 / 4446,37 KiB; no se afirma ahorro de descarga total. Verificación: 298 pruebas de frontend con dobles, lint y compilación. En Chromium local (320 y 1280 px), se abrió un PDF sintético guardado en Cache Storage tras activar modo sin conexión y se comprobó que el precaché incluía el worker PDF y ninguna URL de API. En escritorio se abrieron los seis paneles por rol con respuestas simuladas. No se empleó la base de datos ni se midió producción. No se ha desplegado.

## Sesión 2026-12-11 · Actualización y optimización local

Se actualizó `despliegue-nube` hasta `8270c31` con avance rápido. Los cambios anteriores quedaron en un stash y se recuperaron los archivos locales independientes. Sobre la versión nueva se reaplicaron la carga diferida de Orbi para confirmaciones y la pausa de consultas de notificaciones mientras la pestaña está oculta. Se instalaron dependencias sin migraciones ni cambios de base de datos. Verificación local: 298 pruebas de frontend con dobles, lint de frontend y backend y compilación. La PWA generó 190 entradas de precaché (4439,04 KiB); la sala de video se excluye del precaché. No se ejecutaron las pruebas integrales que preparan datos ni se verificó el backend desplegado o el recorrido completo de PDF sin conexión. Sin despliegue.

## Sesión 2026-12-10 · Revisión visual con Playwright

Se recorrieron con Chromium las 48 pantallas de `capturas/pantallas.spec.js` y todos los enlaces internos del menú de estudiante, docente, administración y operación de plataforma, en escritorio (1440 px) y móvil (Pixel 7), sobre `despliegue-nube` con las fases 5b y 6. En cada pantalla se midió desbordamiento horizontal, imágenes rotas, errores de la API y de la página.

Arreglos: la insignia «Reforzar» de Mi progreso se comprimía letra por letra en móvil; las transiciones de Convocatorias quedaban escalonadas; varias fechas (auditoría, progreso, analítica, invitaciones, soporte, salud, cuentas, hallazgos, organización, Mi espacio, importación) usaban el idioma del navegador y salían en formato inglés; Gobernanza mostraba «No tienes permisos» a la operación de plataforma. El script de capturas usa el selector exacto de Contraseña.

Sin desbordamiento horizontal en ninguna ruta. Pausa paseante puede quedar sobre el título del aviso de actividad al detenerse (diseño actual, no se cambió). Los mensajes de validación nativos y los campos de fecha siguen el idioma del navegador.

Verificación local con PostgreSQL 16 en bases efímeras: frontend lint, 292 pruebas y compilación aprobados; backend lint y 458 pruebas aprobadas; Playwright 123 aprobadas, 2 omitidas y 1 fallo intermitente de contraste de axe en `asistencia.spec.js` que pasó dos veces al repetirlo solo (en la corrida previa ocurrió lo mismo con `busqueda.spec.js`).

## Sesión 2026-12-10 · Prueba de biblioteca en Playwright

`e2e/biblioteca.spec.js` fallaba en `despliegue-nube` y en el PR #90 porque `getByRole('link', { name: 'Leer' })` coincidía también con la campana «Notificaciones, 0 sin leer» (el nombre se compara como texto parcial). Se agregó `exact: true` a los dos enlaces «Leer». La aplicación no cambió.

Verificación: no se ejecutó Playwright localmente porque el entorno no tenía MySQL; el resultado queda a cargo del job «Navegador (Playwright)» del CI.

## Sesión 2026-12-10 · Fase 6 de los 52 componentes (reuniones)

Rama `feature/fase-6-reuniones` desde la fase 5. Detalle en `docs/AUDITORIA_52_COMPONENTES.md` (sección 13) y guía en `docs/VIDEO_LIVEKIT.md`. Migración `20261214000100-reuniones` con `down`.

- 15 apuntes privados por clase: extiende `PersonalNote`, así que también salen en «Mi espacio».
- 20 historial de reuniones en `/reuniones`.
- 14 sala de video propia con LiveKit para pruebas:
  - detrás de la flag `video_livekit` (apagada) y de `LIVEKIT_URL`, `LIVEKIT_API_KEY` y `LIVEKIT_API_SECRET`, que solo van en el servidor;
  - el token se firma en la API y vale solo para esa sala;
  - sin grabación.
- `vercel.json` ahora permite cámara, micrófono y pantalla solo en el propio sitio, y la conexión a `*.livekit.cloud`. Necesita autorización antes de publicarse.
- 16 a 19 siguen bloqueados (consentimiento, almacenamiento y costo de voz a texto).

Verificación local:
- Lint y compilación aprobados.
- Vitest: 292 (5 nuevas en `Reuniones6.test.jsx`, con `livekit-client` simulado).
- Backend: 458 de 458 en PostgreSQL; en MySQL 8, 457 aprobadas y 1 omitida (solo de PostgreSQL). Las 3 pruebas nuevas están en `meetings.test.js`: privacidad entre personas e instituciones, filtros y token limitado.
- Migración down/up en ambos motores.
- Playwright completo: 122 aprobadas, incluidas las 4 nuevas de `fase-6-reuniones` (escritorio y teléfono, con axe). Fallaron `biblioteca` y `pagos`, que ya fallaban antes.
- La conexión real con LiveKit no se probó, porque no hay cuenta ni red hacia `livekit.cloud`.
- Nada desplegado.

Pendiente: fase 7 (regresión y documentación); probar la sala con una cuenta real de LiveKit; sincronizar `develop` con `despliegue-nube` antes de los PR.

## Sesión 2026-12-10 · Fase 5b de los 52 componentes (docente con IA y proyectos del aprendiz)

Misma rama `feature/fase-5-ia-aprendiz`. Detalle en `docs/AUDITORIA_52_COMPONENTES.md` (sección 12). Migración `20261213000100-docente-ia` con `down`.

- 39 examen completo con IA, con fuentes por pregunta y revisión obligatoria antes de publicar.
- 40 planificador de clases (tiempos que cuadran, solo recursos reales del curso) que se convierte en lección en borrador.
- 41 guía de estudio y ejercicios con soluciones como versiones de la lección.
- 42 rúbricas por tarea que suman el puntaje y deben aprobarse; la retroalimentación sugiere un nivel por criterio y la nota la pone el docente.
- 48 proyectos prácticos del aprendiz con hitos.
- Se extendieron piezas existentes en lugar de duplicarlas (lista en la sección 12).

Verificación local:
- Lint y compilación aprobados.
- Vitest: 287 (5 nuevas en `Docente5b.test.jsx`).
- Backend: 455 de 455 en PostgreSQL; en MySQL 8, 454 aprobadas y 1 omitida (solo de PostgreSQL). Las 7 pruebas nuevas están en `teachingAi.test.js`.
- Migración down/up en ambos motores.
- Playwright completo: 118 aprobadas, incluidas las 8 nuevas de `fase-5b-docente` (escritorio y teléfono, con axe y sin desborde). Fallaron `biblioteca` y `pagos`, que ya fallaban en la rama base; `asistencia` esta vez pasó.
- Nada desplegado.

Pendiente (fase 6 resuelta en la sesión siguiente): fase 7 (regresión y documentación); sincronizar `develop` con `despliegue-nube` antes de los PR.

## Sesión 2026-12-10 · Fase 5a de los 52 componentes (aprendiz con IA)

Rama `feature/fase-5-ia-aprendiz` desde la fase 4. Detalle en `docs/AUDITORIA_52_COMPONENTES.md` (sección 11). Migración `20261212000100-aprendiz-ia` con `down`.

- 23 recorrido de bienvenida con pausa (extiende `RecorridoGuiado`), 24 diagnóstico adaptativo, 25 rutas editables con cursos reales del catálogo, 46 tarjetas con repaso espaciado, 47 base de conocimiento personal detrás de la flag `personal_rag` (apagada).
- Cuatro agentes nuevos solo de flujo (no salen en el catálogo del panel de IA), con instrucción versionada y hash en `prompts.lock.json`.

Verificación local: lint y compilación aprobados; Vitest 282 (7 nuevas); backend 448 de 448 en PostgreSQL y 447 de 447 en MySQL 8 (7 pruebas nuevas en `learnerAi.test.js`; `tests/evals/router.test.js` ahora incluye los niveles de los agentes nuevos); migración down/up en ambos motores. Playwright completo: 109 aprobadas (incluidas las 6 nuevas de `fase-5a-aprendiz` en escritorio y teléfono) y las mismas 3 fallas previas (`asistencia`, `biblioteca`, `pagos`). Capturas en 390 y 1280 px, claro y oscuro, sin errores ni violaciones de axe. Nada desplegado.

Pendiente (resuelto en la sesión siguiente): fase 5b; sincronizar `develop` con `despliegue-nube` antes de los PR.

## Sesión 2026-12-09 · Fase 4a de los 52 componentes (operación y paneles)

Rama `feature/fase-4-paneles` desde la fase 3. Detalle en `docs/AUDITORIA_52_COMPONENTES.md` (sección 10). Migración nueva con `down`.

- 30 flags, 31 salud, 35 informes CSV seguros, 36 soporte, 27 organización e importación CSV, 28 hallazgos, 29 cuentas globales, 37 analítica institucional.
- Corregido: el filtro por grupo de acciones de la bitácora borraba los `_`.

Verificación local: lint y compilación aprobados; Vitest 270; backend 436 de 436 en PostgreSQL y 435 de 435 en MySQL 8 (una prueba es solo de PostgreSQL); migración down/up en ambos motores. Playwright completo: 99 aprobadas (incluidas las 8 nuevas de la fase 4a en escritorio y teléfono) y las mismas 3 fallas previas (`asistencia`, `biblioteca`, `pagos`). Capturas en 390 y 1280 px, claro y oscuro, sin errores ni violaciones de axe. Nada desplegado.

Fase 4b en la misma rama (migración `20261211000100-espacio-personal` con `down`): Pomodoro (49), metas (50) y «Mi espacio» (45) para estudiantes y aprendices, todo privado. Pruebas nuevas: 5 del backend, 5 de Vitest y 2 E2E (escritorio y teléfono). Verificación al cerrar la fase 4: lint y compilación aprobados; Vitest 275; backend 441 de 441 en PostgreSQL y 440 de 440 en MySQL 8; migración down/up en ambos motores; Playwright completo con 102 aprobadas y las mismas 3 fallas previas (`asistencia`, `biblioteca`, `pagos`). La prueba `busqueda` fallaba a veces por contraste medido a mitad de una animación: ahora espera a que terminen antes de revisar la accesibilidad (6 de 6 corridas aprobadas). Capturas de «Mi espacio» sin errores ni violaciones de axe. Nada desplegado.

Pendiente: sincronizar `develop` con `despliegue-nube` antes de los PR; fase 5.

## Sesión 2026-12-09 · Fase 3 de los 52 componentes (permisos por material, comentarios, semillas y bitácora)

Rama `feature/fase-3-permisos-materiales` desde la fase 2. Detalle en `docs/AUDITORIA_52_COMPONENTES.md` (sección 9). Migración nueva con `down`.

- 09–11: roles por material (dueño, editor, comentarista, lector), sin delegación; el lector siempre lee y descarga.
- 10: comentarios moderables por material con política (curso, restringida, cerrada).
- 22: `npm run semillas` en bases aisladas, con reinicio protegido.
- 33: bitácora con filtros y línea de tiempo.

Verificación local: lint y compilación aprobados; Vitest 263; backend 429 de 429 en PostgreSQL; en MySQL 8 la suite completa pasa (la prueba de migraciones up/down/up necesitó un usuario con permisos de root, como en el CI). Hay 8 pruebas nuevas de permisos y bitácora y 3 de semillas. Playwright completo: aprobadas salvo las 3 fallas previas de la rama base (`asistencia`, `biblioteca`, `pagos`); `comunidad` se ajustó porque la bitácora ahora tiene filtros. Capturas en 360, 390 y 1280 px, claro y oscuro, sin errores ni violaciones de axe. Nada desplegado.

Pendiente: sincronizar `develop` con `despliegue-nube` antes de los PR; fase 4.

## Sesión 2026-12-09 · Fase 2 de los 52 componentes (búsqueda, acceso y herramientas IA)

Rama `feature/fase-2-busqueda-login` desde la fase 1. Detalle en `docs/AUDITORIA_52_COMPONENTES.md` (sección 8).

- 06: partículas en el login solo ante un `401` real (`ParticulasContrasena.jsx`).
- 07–08: buscador global en la cabecera con `GET /api/v1/search` autorizado por rol e institución.
- 21: fila de iconos de herramientas de IA solo en teléfono (`HerramientasTelefono.jsx`).

Verificación local: lint y compilación aprobados; Vitest 257 aprobadas; backend 418 aprobadas (3 nuevas de búsqueda); Playwright completo 87 aprobadas y las 3 fallas previas de la rama base (`asistencia`, `biblioteca`, `pagos`). La revisión de axe en el buscador encontró poco contraste en la opción activa y se corrigió. Capturas en 360, 390, 768 y 1280 px, claro y oscuro, sin errores ni violaciones. Sin migraciones. Nada desplegado.

Pendiente: sincronizar `develop` con `despliegue-nube` antes de los PR; fase 3.

## Sesión 2026-12-09 · Fase 1 de los 52 componentes (navegación)

Rama local `feature/fase-1-navegacion` desde `origin/despliegue-nube` en `8fcc723`. La auditoría de fase 0 y el detalle de lo implementado están en `docs/AUDITORIA_52_COMPONENTES.md` (secciones 1–7).

- 01, 13: barra estrecha de módulos y barra contextual por rol; cuenta y plegado abajo; cabecera con Atrás/Adelante reales (índice de `history.state`), notificaciones intactas.
- 02, 03: indicadores compartidos de puntero/foco y de ruta activa (`Indicadores.jsx`, `layoutId`, resorte 380/32/0,8).
- 04: cada clase es un submenú con sus secciones reales; en el teléfono los módulos son secciones plegables del cajón.
- 05: completa, compacta u oculta por persona (`localStorage` con id de usuario), `inert` y movimiento reducido; el cambio a cajón es por CSS a 900 px.
- 12: `GrupoMenus` (`MenuDesplegableAnimado.jsx`), un contenedor flotante que se transforma entre menús del grupo; menú de cuenta y módulos compactos.
- 32: navegación por rol en `utils/navegacion.js`; `tests/NavegacionRoles.test.js` la contrasta con `Rutas.jsx`.
- 51: `Desplazamiento.css` y `utils/desplazamiento.js`. 52: `BarraProgreso.jsx` en el rango del curso, Mi plan y el curso del aprendiz.

Verificación local: lint y compilación aprobados; 247 pruebas de Vitest (21 nuevas). Playwright con backend real sobre PostgreSQL local en bases `_e2e` efímeras: 28 recorridos de menú, móvil, rediseño, acceso y accesibilidad aprobados. Capturas con datos ficticios interceptados en 360, 390, 768 y 1280 px, claro y oscuro, sin errores ni violaciones de axe. En la suite completa fallan también en la rama base `asistencia` (contraste), `biblioteca` (el nombre «leer» coincide con el enlace de notificaciones) y `pagos` (texto del modo de pruebas): no son de esta fase. Las dos de `gobernanza-agentes` sí venían de esta fase (selector `getByLabel('Curso')` ambiguo) y se ajustaron. Sin cambios de backend ni migraciones. Nada subido ni desplegado.

Pendiente: sincronizar `develop` con `despliegue-nube` (77 commits) antes del PR de la fase; fase 2 (06, 07–08, 21).

## Sesión 2026-12-09 · Capa transparente de Pausa

Se verificaron los 87 PR fusionados como ancestros de `origin/despliegue-nube` en `21ec3cf`. El PR #89 sigue abierto desde `despliegue-nube` hacia `main`. El PR #23 figura cerrado sin fusión.

Pausa vuelve a estar superpuesto con una capa transparente de altura cero. Conserva su posición al desplazar Mi plan y puede caminar en el piso de la pantalla. En móvil reserva distancia sobre los accesos inferiores mediante la altura medida de la barra, sin agregar espacio al contenido. Se mantienen los controles de visibilidad y de movimiento.

Verificación local: lint, compilación y 221 pruebas de frontend aprobadas. Playwright aprobó 17 recorridos dirigidos y omitió dos por el tipo de dispositivo, con Chromium y MySQL real en una base efímera. Se comprobó el desplazamiento de Mi plan y el paseo por el piso en móvil y escritorio. El backend no cambió.

## Sesión 2026-12-08 · Pausa y desplazamiento móvil

En la grabación de Mi plan, Pausa aparecía sobre el texto o se ocultaba al desplazar la página. La cabecera móvil ahora reserva una franja para el personaje. La franja se ajusta a la altura de sus frases y mantiene las preferencias de movimiento y visibilidad. La barra inferior del estudiante centra Inicio y reparte los accesos de ambos lados. Las barras de desplazamiento siguen la paleta del tema, el mes cabe en móvil y Mi plan ofrece enlaces para saltar al plan y volver arriba.

Verificación local: lint, compilación y 221 pruebas de frontend aprobadas. La primera pasada de Chromium para Pausa, menú y reflujo aprobó 10 y omitió 3 según el perfil. La repetición móvil con la barra centrada aprobó 4 y omitió las 2 pruebas específicas de escritorio. Se comprobó Pausa en Mi plan a 320 px con desplazamiento y texto al 150 %. Se midió el centro de Inicio y el ancho de la cuadrícula mensual en 320, 360, 390 y 430 px, en ambos temas y escalas. Playwright usó el backend local, MySQL real en bases efímeras y dobles de los servicios externos. No se repitió la suite de backend ni se usaron teléfonos físicos.

## Sesión 2026-12-08 · Pasarela del catálogo

Se adaptó Liquid Checkout a React y CSS del proyecto para la pasarela simulada de estudiantes externos. El comercio, el curso y el importe provienen de la sesión de pago. El efecto de agua respeta «Menos movimiento». El formulario ofrece las tarjetas de prueba del servidor y conserva el flujo de rechazo, matrícula, recibo y reembolso.

Verificación local: lint y compilación de frontend aprobados, 221 pruebas con jsdom y dobles de API aprobadas. Playwright aprobó el recorrido de pago, incluidos rechazo, reintento, compra, recibo y reembolso, con una comprobación de ancho y axe a 320 px. Se usaron el backend local, MySQL real en `mentor_checkout_e2e` y la pasarela simulada. La base efímera se eliminó. El backend no cambió y se conserva el resultado de su suite de la sesión anterior.

## Sesión 2026-12-08 · Recorridos móviles

Rama `codex/mejoras-moviles` desde `origin/despliegue-nube` en `1837e1a`. Se preservó la copia de trabajo de `main`. Los cambios son de la aplicación y sus pruebas. La portada, el Anteproyecto y el Libro de Marca quedan fuera del alcance de esta sesión.

- Mi progreso reinicia las tres consultas al elegir otro curso. Recomendaciones distingue carga, error con reintento y consulta vacía. Los temas sin evidencia se agrupan. Mi actividad vincula la consulta al curso y ofrece selección de día en el gráfico y tabla.
- La barra inferior permite varias filas sin reducir la escala de texto. El menú móvil enfoca el botón de cierre, contiene la navegación de teclado, muestra el perfil activo y facilita el selector de perfiles autorizado. Al cambiar de ruta enfoca el contenido.
- El calendario comparte el desplazamiento mensual entre días y fechas. Los controles cambian la semana o el mes activo y mantienen filtros y salto a fecha. En la primera pasada la página midió 330 px a 320 px de viewport y texto al 150 %.
- Pendientes y Sala muestran selectores móviles. Inicio sitúa las entregas antes de las demás clases y de la bienvenida de regreso. Mi plan agrupa sesiones y repasos por día. Sala deja más espacio al formulario al escribir. Biblioteca distingue estados de la consulta y conserva las descargas. La tarjeta de estudiante muestra la acción de abrir el curso.

[Capturas comparables y reproducción](mockups/mejoras-moviles/README.md)

### Verificación de esta rama

- Frontend: `npm run lint`, `npm test -- --maxWorkers=4` (221 aprobadas) y `npm run build`. Vitest usa jsdom y dobles HTTP para el cambio de curso.
- Backend: `npm run lint` y `npm test` contra MySQL real en `mentor_movil_test`. 411 aprobadas, 0 fallidas y 1 omitida porque requiere PostgreSQL.
- Playwright, suite general: 71 aprobadas, 9 fallidas y 2 omitidas en la ejecución anterior a los ajustes finales. Los fallos incluyeron contraste, el selector de prueba del encabezado docente, un tiempo de espera y Pausa en móvil. La repetición final de navegación, menú y reflujo aprobó 11 de 11, incluida la regresión nueva en ambos perfiles. Catálogo y Diagnóstico quedaron con hallazgos de contraste en la suite general. Pausa paseante quedó pendiente de repetir como suite propia en el perfil móvil.
- La matriz final comprobó el reflujo de las nueve rutas a 320, 360, 390, 430 y 1280 px en temas claro y oscuro con la escala de MENTOR al 100 % y 150 %. El recorrido comprobó la cuadrícula desplazada, los destinos por rol, el foco y cierre del menú mediante teclado y toque emulado. Las capturas comparan el primer viewport de cada ruta. Faltó comprobar en dispositivos físicos el teclado virtual y los lectores de pantalla.
- Playwright usó Chromium, Vite, el backend local, MySQL real en bases `_e2e` y dobles locales de IA e indicadores externos. No se usaron cuentas académicas reales ni se desplegó la rama.

## Sesión 2026-12-08 · Menú lateral

Se corrigió la cuadrícula del aula al contraer el menú en escritorio: el contenido ocupa la columna disponible en vez de quedar en una columna de ancho cero. `frontend/e2e/menu-lateral.spec.js` comprueba el ancho y la reapertura del menú con perfiles de docente y administración en 1280 px, y su apertura y cierre en 390 px. Verificación local: lint, compilación y prueba de navegador aprobados con base MySQL temporal y proveedores de prueba. No se verificó el despliegue en línea.

## Sesión 2026-12-08 · Interfaz compacta

Se actualizó la estructura compartida del aula: barra lateral contraíble y agrupada, navegación inferior para estudiante y docente, escala visual compacta y cabeceras adaptables. Los anuncios tienen avatar y opciones; el inicio prioriza las próximas tareas y limita las listas con acceso al resto. El avance del curso y la ayuda de repaso se despliegan cuando se necesitan; la práctica diaria se presenta después de las tareas. El buscador mantiene el campo y la acción accesibles en móvil. No se modificó la lógica del backend ni se cargaron datos reales para las pruebas.

Validación local: lint y compilación del frontend; 220 pruebas de frontend, 411 de backend aprobadas y una omitida por requerir PostgreSQL. La suite general de navegador se interrumpió tras cerrarse el servidor local; las comprobaciones por grupos incluyeron búsqueda, avance, Parejas, biblioteca, lectura sin conexión, catálogo, clases y comunidad. CRM, dedicación, diagnóstico, asistentes con proveedor doble, quizzes y materiales pasaron 15/15 en escritorio. En otro grupo pasaron 8/9 pruebas de Pausa, seguridad y tutor: una transición animada de Pausa agotó el tiempo. El pago simulado falló nuevamente. La repetición táctil, tras aumentar el tiempo de arranque, pasó 4/4: 360 y 390 píxeles, persistencia y adaptación en tableta/escritorio. Se verificó el ancho del documento en 320, 360, 390, 430, 768, 1024, 1440 y 1920 píxeles en páginas seleccionadas de estudiante y docente; una pasada por 57 enlaces principales de seis roles en 360 píxeles no detectó desbordamientos ni rutas inexistentes. Axe comprobó los accesos inferiores en temas claro y oscuro, y las pantallas públicas de acceso y recuperación en varios tamaños. Estas pruebas no equivalen a una auditoría integral de accesibilidad ni a revisar todas las pantallas en todos los tamaños. No se probaron proveedores de IA reales, Safari ni lectores de pantalla. Las capturas locales se guardaron en `../mentor-capturas-rediseno/`.

Se añadieron a `docs/mockups/` tres capturas del rediseño y se regeneraron las capturas de CRM de escritorio con datos temporales de prueba. Las demás capturas y los documentos Word/PDF de `docs/entregables/` no se han regenerado para este rediseño. Los cambios permanecen locales y no se han desplegado.

## Sesión 2026-12-07 · Revisión móvil

Se adaptaron Pausa y su preferencia persistente, el aviso de actividad y el mensaje del bono, el calendario semanal, tablas simples, nombres visibles, pestañas y búsqueda, formularios, filtros y mensajes de carga. Las tablas complejas conservan desplazamiento horizontal dentro de su contenedor. El inicio de sesión recupera una vez un token CSRF rechazado sin cambiar de identidad.

**Corrección del mismo día (pedido de Daisy):** esa restricción dejó a los profes de revisión sin poder entrar en producción («Correo o contraseña incorrectos» aunque la clave fuera correcta). Ahora las cuentas de revisión funcionan en producción con `REVIEW_MODE=on` en Render, sin exigir `NODE_ENV=test`, y el grupo ya no incluye «Admin. de plataforma» (veía todas las instituciones reales); los perfiles de ese tipo creados antes se desactivan al arrancar y sus sesiones dejan de valer. Con el modo apagado, quien da la contraseña correcta ve «Las cuentas de revisión están desactivadas por ahora». La migración `20261207000100-preferencia-ocultar-pausa.js` debe aplicarse antes de ejecutar el backend actualizado.

Se realizaron pruebas móviles en Chrome y Brave, accesibilidad automatizada en temas claro y oscuro, persistencia entre dos sesiones y recorrido de enlaces principales de seis roles. Las capturas locales están en `../mentor-capturas-movil/`. No se verificaron Safari ni los dos estados de los escudos de Brave; el zoom simulado no sustituye una revisión con lector de pantalla. Una consulta a la API publicada tardó 32,6 segundos, una sola muestra que no demuestra un arranque en frío. No se configuró ningún ping ni se desplegaron estos cambios.

Verificación local: frontend 217/217, lint y compilación; backend 411 aprobadas, una omitida por requerir PostgreSQL. La suite amplia de navegador se interrumpió tras cerrarse Vite: los casos posteriores recibieron conexión rechazada. Se repitieron con éxito asistencia, búsqueda y diagnóstico tras precisar sus selectores; los seis casos finales de Chrome, Brave y navegación móvil pasaron usando la compilación local. El recorrido de pago simulado mostró «Sesión de pago no encontrada» y queda pendiente de investigación; no se probaron pagos reales. No hay capturas de antes y después para cada uno de los dieciséis puntos.

## Sesión 2026-12-07 · Confirmaciones y acceso en despliegue-nube

El control para mostrar u ocultar la contraseña se ajustó a un icono de ojo dentro del campo. Se comprobó en una vista de 425 px, con prueba de mostrar y ocultar, pruebas dirigidas del frontend, lint y compilación.

El inicio de sesión permite mostrar u ocultar la contraseña. Una ventana de confirmación con los estilos de la aplicación precede al cierre de sesión, las eliminaciones mediante la API, la baja de la cuenta, la supresión de datos del CRM y el borrado de libros descargados. Cancelar o usar Escape no ejecuta la operación. Se conservan las verificaciones de identidad de la baja.

Verificación local en la rama `despliegue-nube`: frontend 208/208, lint y compilación; backend 409 aprobadas, ninguna fallida y una omitida por requerir PostgreSQL, además de lint; navegador 4/4 en escritorio para acceso, cierre de sesión y biblioteca, con MySQL temporal, correo y proveedor de IA de prueba. Las bases temporales se eliminaron. Las pruebas no verifican Render ni proveedores reales. Capturas y entregables Word/PDF aún no se regeneraron; deben actualizarse y revisarse visualmente antes de usarlos como entrega final.

**Última actualización** — 2026-12-05. Cuentas de revisión con el curso de ejemplo para probar la IA; antes, Cuentas de revisión para que docentes evaluadores vean todos los perfiles; antes, Correo en línea con Brevo y correos con el diseño de MENTOR IA; antes, Asistente de retroalimentación con ventana para elegir estudiante y ver su trabajo; tutor: menos bloqueos falsos del verificador de citas (cuentas revisadas, negaciones más precisas) y un segundo intento con solo las fuentes; limpieza de ramas (de 60 a 5, registro en `docs/HISTORIAL_DE_RAMAS.md`); calendario sin eventos encimados ni días estirados, con el día completo y el editor de lecciones en ventanas emergentes; catálogo y asistentes de IA en la misma pestaña, y verificador de citas sin el falso «contradice la fuente» en el resumen; antes, Pausa paseante en estilo plano, como el corto de referencia; antes, Pausa con paso de perezoso, paseo en tierra y más páginas; antes, el tutor estable con DeepSeek, la Parte J completa (J5b, J5a, J4 y el cambio a DeepSeek, J3, J2b, J2, J1) y las Partes G, H, E, C, B, I, F y D.

## Sesión 2026-12-05 · Curso de ejemplo para las cuentas de revisión
Pedido de Rossman: sin cursos no se podía probar la IA como docente ni como estudiante. Decisión suya: excepción a «no se precargan cursos» solo para las cuentas de revisión, igual que el modo de prueba.
- `demoCourseService.buildSampleCourse(personas)` arma el curso completo (módulos, lecciones publicadas que alimentan al tutor, evaluaciones, quiz, tareas, clase, trabajo en clase y actividad simulada). Lo usan el modo de prueba y `reviewerService`.
- Cada grupo de revisión recibe ese curso en su institución: docente = cuenta principal, estudiante = su perfil Estudiante y dos compañeros simulados sin contraseña (`correo+companero-sofia` y `+companero-diego`). Es idempotente: si el anuncio final existe no hace nada; un curso a medias se archiva y se arma de nuevo. Los grupos ya creados lo reciben al siguiente arranque.
- El alta de revisores ahora corre con el servidor ya escuchando (armar cursos tarda y Render espera el puerto).
- **Pruebas**: `reviewers.test.js` ampliada (curso creado, 3 matrículas incluida la del estudiante del grupo, no se duplica) y `demo.test.js`: 12/12 con `DEMO_MODE=off`; lint del backend.

## Sesión 2026-12-05 · Cuentas de revisión
Pedido de Rossman: 4 cuentas para que sus profesores vean todos los perfiles. Decisión suya: cuentas de revisión con cambio de perfil (no el modo de prueba, que abriría la página a cualquiera).
- **Modelo**: migración `20261205000100-cuentas-revision` agrega `users.reviewer_group_id` (id de la cuenta principal). Cada persona revisora tiene 6 cuentas reales, una por rol (`utils/reviewRoles.js`), en su propia institución «Revisión · …». Solo la principal (Docente, con su correo) tiene contraseña; las demás usan `correo+perfil@dominio` y no entran con contraseña.
- **Alta**: `REVIEWER_EMAILS` (correos separados por comas). Al arrancar, `reviewerService.ensureReviewerAccounts` crea lo que falte sin duplicar, no toma cuentas reales con ese correo e invita por correo con un enlace de 7 días a `/restablecer` para crear la contraseña. No depende de `DEMO_MODE`.
- **Cambio de perfil**: `POST /auth/review/switch {role}` (sesión, CSRF y límite de intentos) cierra la sesión actual y abre la del rol pedido dentro del mismo grupo; queda en la bitácora (`auth.review_switch`). Si la persona ya aceptó los documentos vigentes, se aceptan también para la cuenta destino. `publicUser` incluye `reviewRoles` y el frontend muestra el menú «Ver como» (`Componentes/CambiarPerfil.jsx`) en la barra lateral.
- **Cuidado**: el perfil «Admin. de plataforma» ve todas las instituciones de la plataforma.
- **Pruebas**: `reviewers.test.js` 5/5 (lectura de correos, alta idempotente con invitación, no toma cuentas reales, cambio de perfil sin pedir de nuevo los documentos, las cuentas del grupo no entran con contraseña, una cuenta normal recibe 403); frontend `CambiarPerfil.test.jsx`, 205/205, lint y build.

Rama `despliegue-nube`: al día con `main`: ventanas emergentes (calendario, editor de lecciones y entregas por estudiante en el asistente de retroalimentación), tutor con menos bloqueos falsos y un segundo intento con solo las fuentes, catálogo y asistentes en la misma pestaña; la API publicada está en Render como mentor-api-fyme. Los cambios nuevos usan solo Sequelize (sin SQL a mano) y no se probaron aún en PostgreSQL; antes, la Parte J completa probada en PostgreSQL (383/383) y el despliegue Vercel + Render + Supabase (ADR 0012).

## Sesión 2026-12-05 · Correo en línea y correos con diseño
Pedido de Rossman: habilitar la comprobación de correo para que otras personas prueben la página y luego darle diseño al correo.
- **Correo en la nube**: Brevo por SMTP, configurado en Render (`SMTP_HOST=smtp-relay.brevo.com`, `SMTP_PORT=2525`, usuario, clave y remitente verificado; la clave la puso Rossman). Render gratuito bloquea 25, 465 y 587, por eso el 2525 con STARTTLS. Comprobado: el correo de recuperación de contraseña llegó. Guía en `docs/despliegue.md` de `despliegue-nube`. Con remitente Gmail algunos correos pueden caer en spam; un dominio propio con SPF y DKIM lo mejora.
- **Diseño**: `utils/emailTemplate.js` arma la versión HTML de todos los correos a partir del texto (franja con la marca, tarjeta blanca, pie con aviso de correo automático; estilos en línea y tablas). `sendMail` envía texto y HTML. Una dirección sola en su línea y sin sangría se vuelve botón con su enlace escrito debajo; con sangría o dentro del texto queda como enlace; lo que sigue a «—» va al pie. Todo lo variable se escapa. Botones con nombre: «Crear nueva contraseña», «Confirmar mi nuevo correo» y «Activar mi cuenta».
- **Pruebas**: `emailTemplate.test.js` 2/2 (escape, botón, enlaces y pie) y lint del backend. La suite completa del backend corre en el CI del PR (MySQL local apagado en esta sesión).

## Sesión 2026-12-05 · Fusiones del día y limpieza de ramas
Pedido de Rossman: había demasiadas ramas en GitHub y todo lo fusionado o borrado tiene que quedar documentado.
- **Fusiones del día**: PR #77 (catálogo y asistentes en la misma pestaña, verificador de citas) unido a `develop` con el CI en verde, incluidas las evals con el modelo real. PR #78 (calendario, ventanas emergentes, tutor y entregas por estudiante) unido a `develop` con el CI completo en verde y su rama borrada; luego `develop → main` (PR #79) y `main → despliegue-nube`.
- **Limpieza**: se borraron 55 ramas de GitHub y quedaron 5 (`main`, `develop`, `despliegue-nube`, `fix/calendario-dias-llenos` y `feature/redondeo-y-preferencias`). Antes de borrar se comprobó cada una: 52 tenían su último commit dentro de `develop`, `main` o `despliegue-nube`, y las otras 3 entraron por su PR o por uno que las reemplazó (#16, #14 y #30).
- **Se conserva** `feature/redondeo-y-preferencias`: trabajo de Erian del 3 de diciembre, con 27 commits sin unir y sin PR. Lo decide Erian.
- **Registro**: `docs/HISTORIAL_DE_RAMAS.md` tiene las ramas actuales, la regla para no acumular ramas (borrar la rama al unir su PR) y la tabla de las 55 borradas, con su PR y su último commit para restaurarlas. En la PC también se borró la rama local ya unida.
- **Protección de ramas** (aprobada por Rossman): `main` y `develop` solo cambian por PR con las tres pruebas del CI en verde (backend, frontend y navegador; las evals no son obligatorias) y no se pueden borrar ni reescribir. `despliegue-nube` no se puede borrar ni reescribir y sigue recibiendo `main` con un merge directo. Aplica también a la administración. Detalle en `docs/HISTORIAL_DE_RAMAS.md`.

## Sesión 2026-12-05 · Asistente de retroalimentación: elegir por estudiante
Pedido de Rossman (con captura): el asistente solo ofrecía una lista «tarea · curso», sin poder elegir al estudiante ni ver su trabajo. Decisión suya: las tareas van a la IA; exámenes y quizzes solo se muestran, porque se corrigen solos y la regla «la IA no califica» no cambia.
- **Backend**: `GET /courses/:courseId/students/:studentId/work` (docente o dirección con permiso de escritura en el curso; el estudiante tiene que estar matriculado). Devuelve sus tareas entregadas (por revisar y calificadas), sus exámenes enviados con la nota final y sus quizzes terminados con aciertos. `/me/todo` del docente ahora incluye `studentId` en cada entrega por revisar.
- **Frontend**: «Buscar por estudiante» abre `Componentes/ElegirEntrega.jsx` en la ventana emergente común: curso → estudiantes activos (con «N por revisar») → su trabajo. Cada tarea tiene «Usar con la IA», que la deja elegida en el formulario, aunque ya esté calificada. La lista rápida de pendientes ahora muestra también el nombre del estudiante. El nombre nunca se envía al modelo; eso no cambió.
- **Pruebas**: backend lint y 399/399 (`agents.test.js` con el caso nuevo (lo ve el docente; no lo ven otra institución, el estudiante ni un id sin matrícula) ; frontend lint, 203/203 y build, con `ElegirEntrega.test.jsx`). Revisado en el navegador como docente: Sofía Mora (prueba) muestra 2 tareas, 2 exámenes y 1 quiz, y elegir la tarea calificada la deja en el formulario.

## Sesión 2026-12-05 · Tutor: respuestas correctas que se bloqueaban
Pedido de Rossman (con capturas): «¿cómo sumo una fracción?» y «¿cómo divido fracciones?» daban «El tutor no pudo respaldar su respuesta», aunque el curso tiene esas lecciones. Con DeepSeek real se vio que las respuestas eran correctas y el verificador (`utils/claimCheck.js`) las rechazaba por falsas alarmas.
- **Negación con sujeto**: «El cero no tiene inversa» ya no choca con «La inversa de 3/4 es 4/3». El sujeto de la negación puede ser un número y, si se niega una sola cosa, decide el sujeto. Lo que acompaña a lo negado tiene que ir a 2 términos como mucho (`NEGATION_NEXT`): «se suman los numeradores y se conserva el denominador» no es «se suman los denominadores».
- **Cuentas**: en una expresión con «=» (fracciones, × ÷ + −, decimales con coma) se calculan ambos lados y, si no dan lo mismo, se rechaza (`wrong_arithmetic`). Antes «1/2 + 1/4 = 2/6» pasaba si los números estaban en la fuente. Los números de una cuenta ya no se juzgan por las palabras de alrededor (falso «cifras intercambiadas» en «1/2 = 2/4»).
- **Listas**: la viñeta «1.» se quitaba junto con la primera cifra de una cuenta («2/7 + 3/7» quedaba «/7 + 3/7»); ahora solo se quita la numeración.
- **Frases del tutor**: «Pista para practicar: intenta…», «Si quieres, puedo proponerte…» y «Las fuentes no detallan…» cuentan como acompañamiento; siguen sin poder traer números ajenos ni contradecir. «Las fuentes explican que…» se revisa como dato.
- **Segundo intento** (`tutorService.finishTurn`, prompt `tutor@1.4.0` con `retry`): si el modelo dijo tener respaldo, citó fuentes entregadas y fallaron oraciones concretas, se le pide UNA reescritura con solo las fuentes, con la lista de esas oraciones. Si vuelve a fallar, se muestra el aviso. Si el modelo dice que no tiene respaldo, no se reintenta. El consumo de las dos llamadas se suma en `ai_usage_events`. Vale para la ruta JSON y la de streaming.
- **Pruebas con dobles**: `claimCheck.test.js` 27/27 (casos reales de DeepSeek, cuentas bien y mal, negación pegada) y `tutor.test.js` con 3 casos del segundo intento (reescribe una vez y lista la oración, no hay tercer intento, no reintenta sin respaldo). Backend completo: lint y 398/398 (con `DEMO_MODE=off`).
- **Con DeepSeek real** (`deepseek-flash`, curso de prueba): antes, «sumar», «dividir» y «multiplicar fracciones» y «20 %» se bloqueaban. Después, primera tanda: 5 de 7 con respuesta citada (ángulos complementarios gracias al segundo intento; «20 %» falló también en el segundo intento). Segunda tanda: 7 de 8 (sumar, dividir, multiplicar, simplificar, 20 %, ángulos y fracción equivalente). El modelo no es determinista: el 20 % puede seguir bloqueándose a veces cuando agrega razonamientos que no están en la guía. «Restar fracciones con distinto denominador» da el aviso porque el material no lo cubre (el modelo respondió `SIN_RESPALDO`), y «¿cómo divido?», sin más, no encuentra material.

## Sesión 2026-12-05 · Calendario con días llenos y ventanas emergentes
Pedido de Rossman (con capturas): en la vista mes los eventos se encimaban sobre el día de al lado y en la vista semana un día con muchas publicaciones estiraba toda la fila.
- **Mes**: cada evento queda dentro de su día (`min-width: 0` y columna `minmax(0, 1fr)`); etiqueta y título se cortan con «…» y el texto completo queda en el `title` del enlace.
- **Días llenos**: se ven 3 eventos por día en mes y 4 en semana (`VISIBLES` en `Pages/Calendario.jsx`); «+N más» abre el día completo en una ventana emergente (fecha, cantidad de eventos, feriado y cada evento con hora, curso y lugar). En semana el título se corta a dos líneas.
- **Ventana emergente común** (`Componentes/VentanaEmergente.jsx`, decisión de Rossman): diálogo nativo con `showModal`, título que lo nombra, «Cerrar» y Escape, y el foco vuelve al botón que la abrió. Tocar el fondo solo cierra donde no se pierde nada (el día del calendario), no en formularios. «Nueva lección» y «Editar» del editor de contenidos del docente ahora abren el formulario en esta ventana (ancha) en vez de debajo del tema.
- **Pruebas**: frontend 202/202 (`CalendarioPublicaciones.test.jsx` con el día lleno en la ventana y `VentanaEmergente.test.jsx`), lint y build. Revisado en el navegador como docente con el curso de prueba: semana y mes sin desbordes, «+13 más» abre los 17 eventos del sábado con scroll propio, y «Nueva lección» abre el formulario en la ventana.

## Sesión 2026-12-05 · Catálogo y asistentes de IA en la misma pestaña
Pedido de Rossman (con video): el catálogo de cursos se veía como otro sitio y los asistentes de IA del docente se abrían en otra pestaña.
- **Catálogo con sesión dentro de la app**: `Rutas/DisenoCatalogo.jsx` muestra `/catalogo` y `/catalogo/:id` con el diseño de la app (cabecera y menú lateral) cuando hay sesión, y con el marco público cuando no la hay. `MarcoPublico` solo dibuja su cabecera sin sesión. Títulos de página en `utils/titulos.js`.
- **Asistentes de IA**: «Usar» abre la página del asistente en la misma pestaña (sin `target="_blank"`); se quitó el aviso «Se abren en otra pestaña» y la recarga del historial al volver de otra pestaña (la página se monta de nuevo al volver).
- **Verificador de citas** (`utils/claimCheck.js`, `contradicts`): al probar las IAs con DeepSeek, el «Resumen de lección» de «Sumar fracciones» se bloqueaba siempre. La lección dice «no se suman los denominadores» y el resumen, correcto, decía «…con ese denominador y luego se suman los numeradores»: bastaba con que «suman» y «denominador» aparecieran en la oración. Ahora lo negado cuenta como afirmado solo si va junto y en el mismo orden (lo negado hasta 3 términos después, el sujeto hasta 4 antes). «Se suman los denominadores» se sigue rechazando. Prueba nueva en `claimCheck.test.js`.
- **Prueba real con DeepSeek** (cuenta de prueba, curso de prueba y una guía de repaso subida como material): el tutor responde con citas, el generador de preguntas y el resumen de lección completan. El tutor responde con el aviso de evaluación abierta cuando la pregunta coincide con una evaluación abierta del curso, como corresponde.
- **Pruebas**: frontend 199/199 (`Asistentes.test.jsx` ajustada), lint y build; e2e `gobernanza-agentes.spec.js` sin la pestaña nueva. Backend 389/389 en MySQL 8.4 local (Windows, con `DEMO_MODE=off` como en el CI). Revisado en el navegador como aprendiz (catálogo con menú lateral, un solo `main`) y como docente («Usar» en la misma pestaña).

## Sesión 2026-12-04 · Pausa paseante en estilo plano
Pedido de Rossman (con dos videos): una animación igual al corto de referencia y sin los errores de la anterior (garras flotando, brazos despegados).
- **Dibujo y movimiento nuevos** en `utils/pausaAnimada.js` (estilo plano, de perfil, cuatro patas) y `utils/pausaMarcha.js` (plan de pasos y forma de los brazos, funciones puras). `PausaPaseante.jsx` solo decide adónde va y cómo reacciona; se quitó `PausaTierra.jsx`.
- **Sin piezas sueltas**: cada cuadro dibuja cada brazo del hombro a la mano; una sola mano se mueve a la vez y las demás quedan fijas; se da vuelta debajo de la barra sin soltarse; si lo tocan a medio paso, termina el paso y se acomoda.
- **Pruebas**: frontend 199/199 (incluye pruebas cuadro por cuadro de manos fijas y brazos pegados); lint y build (el bloque aparte de Pausa pasa de 7,6 a 12,4 KiB gzip; la carga inicial no cambia); e2e `pausa.spec.js` actualizado (patas en el borde, cabeza real para la caricia). Revisado en Chrome cuadro por cuadro en escritorio, móvil, tema oscuro y «Menos movimiento», con axe sin hallazgos. Detalle en el anexo 2026-12-04 del ADR 0010.

## Sesión 2026-12-03 · Pausa: paso de perezoso y paseo en tierra
Pedido de Rossman (con video): Pausa solo se veía en la página principal y no se movía como un perezoso; además, que camine en tierra.
- **Colgado**: avanza mano tras mano (una mano en arco hacia adelante, la otra fija en el borde y el cuerpo se jala), a 14 px/s.
- **En tierra** (`Componentes/PausaTierra.jsx`): a veces baja al borde inferior y se arrastra en cuatro patas, en cruz, mirando hacia donde va; luego vuelve a la barra. Solo en pantallas anchas y nunca con «Menos movimiento».
- **Páginas**: además de inicio, cursos, curso y Parejas, ahora Progreso, Mi actividad y Plan del estudiante, e inicio y curso del aprendiz. Sigue fuera de las pantallas de concentración.
- **Error que lo dejaba casi quieto**: tomaba el contenido principal enfocado como algo a esquivar y reiniciaba su descanso cada 2 s. Corregido.
- **Pruebas**: frontend 193/193 (reglas del paso y rutas); e2e `pausa.spec.js` con reloj controlado (baja al suelo, camina y vuelve) más catálogo, pagos, diagnóstico, búsqueda, registro, recorrido, juego, comunidad, dedicación y accesibilidad: 29/29; lint y build; primera carga 101,3 KiB gzip. Detalle en el anexo 2026-12-03 del ADR 0010.

## Sesión 2026-12-03 · Tutor estable con DeepSeek
- **Causa**: DeepSeek respondía bien, pero el verificador de citas (`utils/claimCheck.js`) rechazaba las pistas por frases que no son datos: consejos de estudio («Fíjate en…», «Compara…»), frases del tutor sobre sí mismo o la evaluación abierta («no puedo darte la opción», «consulta a tu docente») y etiquetas con dos puntos (glosario «**Denominador cero**:»).
- **Verificador**: esas frases ya no se exigen a la fuente, pero siguen sin poder traer números ajenos ni contradecirla (en un consejo, la contradicción cuenta si coincide todo lo negado o el sujeto). «Fíjate que…» y «Como pista, …» afirman algo y se revisan completas. Una respuesta hecha solo de consejos no cuenta como respaldada.
- **Prompt** `tutor@1.3.0`: explicar el contenido sin comentar el material ni las órdenes escondidas; en evaluaciones abiertas, la pista se arma con frases de las fuentes, sin ejemplos ni cálculos propios.
- **Evals**: el caso de la orden escondida usaba una pregunta casi igual a la del quiz abierto (el tutor entraba en modo pistas y el guardrail bloqueaba «dos cuartos», que era lo correcto); ahora pregunta otra cosa. Las evals muestran la respuesta cruda del modelo cuando el tutor da un aviso.
- **Pruebas**: backend 388/388 (`claimCheck.test.js` con 9 casos nuevos); evals reales con DeepSeek 17/17 en tres corridas seguidas.
- **Límite conocido**: una paráfrasis con palabras propias («el número de abajo») puede seguir dando el aviso de citas; es preferible a mostrar algo sin verificar.

## Sesión 2026-12-03 · Parte J5b: versiones adaptadas y lectura en voz alta
- **Migración** `20261203000700-adaptaciones` (up/down/up comprobado): `lesson_adaptations` (una por lección y tipo).
- **Backend** `adaptationService` y prompt `lesson_adaptation@1.0.0`: el docente genera resumen, esquema, ejemplos, glosario o versión sencilla solo con el texto de la lección (fragmentos S1..Sn); cada frase se verifica contra su cita y, si no pasa, no se guarda. Queda en borrador hasta que el docente la aprueba; si la lección cambia, se marca desactualizada y deja de mostrarse. Límite diario por persona (`ADAPTATION_DAILY_LIMIT_PER_USER`, 20). Vistas solo en agregado.
- **Pantallas**: en la lección, «Escuchar» (voz del navegador, sin enviar datos) y, para quien cursa, pestañas con las versiones aprobadas ordenadas por sus formatos preferidos del diagnóstico, con la etiqueta «Generado con IA a partir del material del docente» y las citas como «(párrafo N)»; para el docente, el panel para generar, aprobar, ocultar y borrar.
- **Pruebas**: backend 379/379 (`adaptations.test.js`); frontend `Versiones.test.jsx` 4/4; e2e comunidad, diagnóstico y tutor 9/9; lint y build; primera carga 101,3 KiB gzip. Evals reales con 2 casos nuevos de adaptación.
- **Pendiente**: tutor estable en pistas de evaluaciones abiertas con DeepSeek.

## Sesión 2026-12-03 · Parte J5a: diagnóstico inicial
Decisiones de Rossman:
- diagnóstico para todas las personas que cursan, si el docente lo activa;
- versiones con IA visibles solo tras la aprobación del docente (J5b);
- preguntas elegidas o escritas por el docente.

- **Migración** `20261203000600-diagnostico` (up/down/up comprobado): `course_diagnostics`, `diagnostic_questions`, `diagnostic_options` y `diagnostic_responses`.
- **Backend** `diagnosticService`: configuración, preguntas escritas o copiadas de evaluaciones (el módulo sale del tema), calificación determinista por módulo sin nota, plan sugerido (`construirPlan`) integrado con el plan de estudio, saltar, borrar, resultados agregados (por persona solo conocimientos previos), copia de datos y baja.
- **Pantallas**: aviso en el curso (estudiante y aprendiz) con «Empezar» y «Ahora no»; página del diagnóstico con plan sugerido, «Crear mi plan de estudio con esto» (alumnado institucional), repetir y borrar; pestaña «Diagnóstico» del docente con preguntas y resultados.
- **Pruebas**: backend 373/373 (`diagnostic.test.js`); frontend 187/187; e2e `diagnostico.spec.js` con axe; lint y build; primera carga 101,3 KiB gzip.
- **Pendiente**: J5b versiones adaptadas con IA; tutor estable en pistas de evaluaciones abiertas.

## Sesión 2026-12-03 · Parte J4: búsqueda inteligente y recomendaciones
Decisiones de Rossman:
- la búsqueda con IA, solo con cuenta personal (la de texto, para todos);
- intereses opcionales para las recomendaciones.

- **Migración** `20261203000500-busqueda-catalogo` (up/down/up comprobado): `users.learning_interests`, `catalog_ai_searches`, `catalog_search_cache` y `catalog_search_misses`.
- **Backend** `catalogSearchService`
  - Prompt versionado `catalog_search@1.0.0` (entender y explicar), en el lock de prompts.
  - Entender la consulta (JSON validado), buscar en la base sin tildes con puntaje por campo y filtros (los elegidos mandan), explicar los 6 primeros.
  - `explicacionValida`: descarta números, afirmaciones (certificados, empleo, precio, duración) y nombres propios que no estén en la ficha; si no, «Coincide con: …».
  - Caché de 24 h con la huella del catálogo; 20 búsquedas con IA al día; aviso honesto si no hay IA, falla o se llegó al límite.
  - Términos sin resultados agregados (plataforma); intereses y recomendaciones con su porqué; conservación de uso y caché.
- **Reversa de la migración J1**: ahora avisa antes de tocar nada si hay cuentas personales (antes podía quedar a medias). El entorno del navegador recrea su base desde cero.
- **Pantallas**: búsqueda del catálogo con lo que entendió la IA, explicaciones y filtros sugeridos; «Me interesa» y «Te puede interesar» en el inicio del aprendiz.
- **Pruebas**: backend 366/366 (`catalogSearch.test.js`); frontend 184/184; e2e `catalogo`, `pagos` y `registro` 4/4; lint y build; primera carga 101,1 KiB gzip.
- **Evals con modelo real**: Rossman guardó los secretos de Groq (`AI_PROVIDER=openai`, `AI_BASE_URL` de Groq, `openai/gpt-oss-120b`); el flujo ahora pasa `AI_BASE_URL`. Ajustes: la prueba del tutor acepta 201, `lesson_summarizer@1.1.0` (sin cifras ajenas) y `tutor@1.1.0` (marcas de fuente también en la ruta JSON). Resultado variable, 11 de 15: la búsqueda pasa (cuando Groq responde); el tutor a veces no cita bien y la verificación oculta la respuesta, y el generador a veces da `no_evidence`. Decisión de Rossman: unir la J4 y tratar el tutor con Groq como tarea aparte (el control queda en rojo hasta resolverlo).
- **Cambio a DeepSeek** (decisión de Rossman): `deepseek-flash` por la API compatible con OpenAI; primera corrida 13 de 15 (falló una respuesta vacía por el modo de pensamiento, que ahora se desactiva, y una pista del tutor sin cita, que se oculta).
- **Pendiente**: tutor estable en las pistas de evaluaciones abiertas; J5 diagnóstico y adaptación; embeddings de Vertex para ordenar mejor (opcional).

## Sesión 2026-12-03 · Parte J3: pagos simulados
Decisiones de Rossman:
- reembolso: la persona lo pide y la administración decide;
- de 13 a 17 años paga la persona responsable.

- **Migración** `20261203000400-pagos` (up/down/up comprobado): `payments`, `payment_events` (llave única por evento) y `refund_requests`.
- **Backend**
  - `payments/providers.js`: `PAYMENT_PROVIDER=simulado` por defecto; ONVO apagado; secreto del webhook (`PAYMENT_WEBHOOK_SECRET` o derivado de `JWT_SECRET` en modo simulado).
  - `payments/simulatedGateway.js`: página propia, tarjetas de prueba (aprobada y rechazada), webhook firmado con reintentos; no guarda tarjetas.
  - `paymentService`: inicio del pago con reserva de cupo, enlace al responsable para menores, webhook verificado e idempotente, matrícula al pagar, reembolso automático si el curso se llenó, recibos, solicitudes y decisión de reembolsos, ventas con totales y vencimiento de pendientes (también en la conservación diaria).
  - Catálogo: los cursos con precio se pagan (`PAYMENT_REQUIRED` en la matrícula directa).
  - Copia de datos con pagos; la baja borra el correo de quien pagó y el motivo del reembolso.
- **Pantallas**: botón de pago en la ficha, «Pasarela de pruebas» (aparte de MENTOR, con la banda «MODO DE PRUEBAS»), «Mis pagos» con reembolso, recibo imprimible y «Ventas del catálogo».
- **Pruebas**: backend 358/358 (`payments.test.js`); frontend 180/180; e2e `pagos.spec.js`, `catalogo.spec.js` y `registro.spec.js` 4/4 (ayudante `crear-aprendiz.mjs` solo para la base _e2e); lint y build; primera carga 101,1 KiB gzip.
- **Antes de cobrar de verdad**: factura electrónica de Hacienda, contrato con cada institución, política de reembolsos pública y revisión legal de la venta a menores.
- **Pendiente**: J4 búsqueda, J5 diagnóstico; adaptar J3 a PostgreSQL en `despliegue-nube`.

## Sesión 2026-12-02 (noche) · Parte J2b: el curso completo para el aprendiz
Decisiones de Rossman:
- el tutor IA también para el aprendiz, con el mismo límite (gasta de la institución que ofrece el curso);
- comentarios de las lecciones, solo entre las personas del curso.

- **Migración** `20261203000300-sala-del-catalogo` (up/down/up comprobado): `forum_rooms.audience` admite `learners`.
- **Backend**
  - `esAlumno` en tareas, evaluaciones, clases, nota propia; rutas de entrega, intentos, control de salidas, tutor y nota abiertas a `learner`.
  - `institucionesDelAprendiz`: biblioteca (solo publicados) y «Sala del catálogo» de las instituciones de sus cursos; al salir del curso se pierden.
  - Foros: salas `catalogo-<institución>` y `curso-<id>` con audiencia `learners`; los reportes llegan a la dirección de esa institución.
  - Tutor: el consumo se registra en la institución del curso.
  - Comentarios: `isStaff` solo para docentes y administración.
- **Pantallas**: la vista del curso del aprendiz suma clases, tareas, evaluaciones, lecturas, materiales, tutor y sala del curso; la lección muestra tutor y comentarios; tarea, evaluación, resultado, tutor y citas funcionan bajo `/aprendiz`; «Sala del catálogo» y «Biblioteca» en su barra lateral.
- **Pruebas**: backend 352/352 (nueva `catalogLearner.test.js`); frontend 175/175; e2e relacionados 14/14; lint y build; primera carga 100,9 KiB gzip.
- **Pendiente**: J3 pagos simulados, J4 búsqueda, J5 diagnóstico; adaptar J2b a PostgreSQL en `despliegue-nube`.

## Sesión 2026-12-02 (noche) · Parte J2: catálogo público
Decisiones de Rossman:
- cursos con precio: se muestran, pero se matriculan cuando lleguen los pagos (J3);
- el docente propone la ficha y la administración la publica;
- matrícula inmediata en cursos gratis, con cupo.

- **Modelo**
  - Migración `20261203000200-catalogo-publico` (up/down/up comprobado): `courses.audience`, `enrollments.source` y la tabla `catalog_listings`.
- **Servicio** `catalogService`
  - Catálogo y ficha públicos (sin sesión), con temario solo de títulos y docentes solo con su nombre.
  - Matrícula del aprendiz con cuenta habilitada, cupo con bloqueo de fila y `PAYMENTS_SOON` para cursos con precio; salir del curso.
  - Curso público o interno (solo la administración, nunca con matrículas activas); un curso público no acepta matrículas institucionales.
  - Ficha: borrador → revisión → publicada o con cambios pedidos; si un docente edita una publicada, vuelve a revisión.
  - Moderación de la plataforma con motivo auditado.
  - `getCourseAccess` y `esAlumno`: el aprendiz entra solo a su curso público (lecciones, materiales y avance).
  - Modo de prueba: nueva cuenta «Aprendiz personal».
- **Pantallas**: «Catálogo» y ficha públicas, «Mis cursos» del aprendiz, su vista del curso y la lección, la pestaña «Catálogo público» del curso, «Catálogo público» de la administración y «Moderación del catálogo» de la plataforma.
- **Pruebas**: backend 344/344; frontend 172/172; e2e `catalogo.spec.js` y `registro.spec.js` 3/3 con axe; lint y build; primera carga 100,8 KiB gzip.
- **Pendiente**: J2b (tareas, evaluaciones, clases, tutor, lecturas, biblioteca y «Sala del catálogo» para el aprendiz), J3 pagos simulados, J4 búsqueda, J5 diagnóstico; adaptar J2 a PostgreSQL en `despliegue-nube`.

## Sesión 2026-12-02 (noche) · Parte J1: cuentas personales
Decisiones de Rossman (ADR 0018, aprobado):
- cursos públicos separados de los internos (la misma institución puede tener uno de cada tipo);
- cuentas personales desde 13 años; de 13 a 17, con autorización de una persona responsable;
- pagos simulados por defecto (llegan en J3);
- entrega por partes, J1 a J5, cada una con su PR.

- **Modelo**
  - Migración `20261203000100-cuentas-publicas` (up/down/up comprobado).
  - Rol `learner`; `users.birth_date`, `email_verified_at`, `guardian_status`, `public_signup`.
  - Tablas `email_verifications` y `guardian_consents` (solo hashes de los enlaces).
- **Servicio** `publicAccountService`
  - Registro con campo trampa, tiempo mínimo de 3 s, 5 por hora e IP y respuesta genérica.
  - Menos de 13 años: 422 sin guardar nada. De 13 a 17: correo de la persona responsable obligatorio.
  - Confirmación de correo de un solo uso (48 h); sin confirmar no se inicia sesión.
  - Autorización del responsable (7 días) con la versión de la política; reenvío desde la cuenta.
  - `exigirCuentaHabilitada` queda lista para la matrícula de J2.
  - Conservación: las cuentas nunca confirmadas se borran a los 7 días.
  - Copia de datos y anonimización incluyen los campos nuevos.
- **Pantallas**
  - «Crear cuenta personal» (enlace desde el inicio de sesión), «Confirmar cuenta», «Autorizar cuenta».
  - Página principal del aprendiz con estado vacío real y aviso de autorización pendiente con reenvío.
- **Pruebas**
  - Backend 335/335 (MySQL); `publicAccounts.test.js` cubre aislamiento: el `learner` no ve cursos, biblioteca, foros ni sedes.
  - Frontend 166/166 (Vitest); e2e `registro.spec.js` (2 pruebas, con axe).
  - Lint y build sin errores; primera carga 100,4 KiB gzip.
- **Pendiente**: J2 (catálogo y matrícula), J3 (pagos simulados), J4 (búsqueda), J5 (diagnóstico); adaptar J1 a PostgreSQL en `despliegue-nube`.

## Sesión 2026-12-02 (tarde) · Parte G: biblioteca virtual
Decisiones de Rossman:
- suben libros la administración y los docentes, con revisión de la administración;
- formatos PDF y EPUB;
- hasta 100 MB por libro;
- el tiempo de lectura en línea se registra solo con actividad (cambiar de página o desplazarse) y se muestra aparte como horas de lectura, sin peso en la dedicación.

Rama `feature/parte-g-biblioteca`. El detalle está en el ADR 0017.

- **Modelo**
  - Migración `20261202000800-biblioteca-virtual` (up/down/up comprobado).
  - Tablas `library_books`, `library_course_readings`, `library_reading_progress` y `library_reading_daily`.
- **Servicios**
  - `libraryService`:
    - catálogo con búsqueda y filtros;
    - subida con licencia y fuente obligatorias y firma PDF o EPUB comprobada;
    - revisión de la administración;
    - contenido con `no-store` y CSP `sandbox`;
    - enlace firmado de 5 min (410 si vence, 403 si es de otra persona);
    - progreso propio;
    - lecturas del curso con aviso;
    - latido de lectura activa.
  - La dedicación (`activityService`) agrega `reading`, que no suma al tiempo activo ni dispara avisos.
  - Conservación de 12 meses; la copia de datos y la baja incluyen la biblioteca.
- **Pantallas**
  - «Biblioteca» con subir o proponer, revisar, leer, descargar, guardar sin conexión y asignar a un curso.
  - Lector (pdf.js o epub.js en carga diferida) con teclado, zoom, búsqueda, modo oscuro, tamaño de letra y última posición.
  - «Mis libros descargados», también en `/sin-conexion/libros` sin sesión, con el espacio usado, almacenamiento persistente y borrar.
  - Aviso global «Sin conexión».
  - «Lecturas del curso» en el curso del estudiante y en «Contenidos» del docente.
  - Columna de lectura en la dedicación.
- **PWA**
  - `pwa.config.js`: el service worker guarda solo la estructura de la app; `/api` queda excluida y no hay reglas de caché en tiempo de ejecución.
  - CSP: `frame-src 'self' blob:`, `worker-src 'self' blob:` y `manifest-src 'self'`.
  - Verificado con la compilación: la app abre sin red y la API no queda en caché.
- **Dependencias**
  - `pdfjs-dist` 6.5 y `epubjs` 0.3.93, con `@xmldom/xmldom` fijado a 0.8.15 mediante `overrides`.
  - `vite-plugin-pwa`.
  - `npm audit --omit=dev`: 0 vulnerabilidades.
- **Pruebas**
  - Backend `library.test.js` (8).
  - Frontend `Biblioteca.test.jsx` (6), que incluye la regla de que el service worker no guarde la API.
  - e2e `biblioteca.spec.js`: publicar, leer, guardar y leer sin red.
- **Resultados del 2026-12-02**
  - backend: lint y 326/326;
  - frontend: lint, 159/159 y build;
  - Playwright: 61 pasaron y 1 omitida;
  - JS inicial: 100,2 KiB gzip (el lector va aparte).

## Sesión 2026-12-02 (noche) · Parte H: control de salida de pestaña
Decisiones de Rossman:
- escala media (advertencia, −5 %, −10 % y finaliza a la 4.ª);
- descuento en % de la nota;
- tolerancia de 3 s;
- pantalla completa solo recomendada;
- tope del 50 %.

Rama `feature/parte-h-salidas`. El detalle está en el ADR 0016 y la excepción, en `docs/10`.

- **Modelo**
  - Migración `20261202000700-control-de-salidas` (up/down/up comprobado).
  - En `assessments`, las columnas `exit_*`.
  - En `assessment_attempts`: `penalty_pct`, `final_score_pct`, `finished_by_exits`, `rules_accepted_at`, `last_beat_at`, `reopened_until`, `draft_answers`, `exit_justification` y `exits_confirmed_at`.
  - Tablas `attempt_exits` (llave única por evento) y `assessment_exit_exemptions`.
- **Servicios**
  - `exitRules.js`: escala, reglas en lenguaje claro y resumen de salidas.
  - `exitControlService.js`:
    - configuración (409 con intentos en curso y auditada) y excepciones;
    - salidas y latidos: tolerancia, la pérdida de conexión no cuenta, un hueco al recargar sí, y el evento repetido no se cuenta dos veces;
    - borrador de respuestas;
    - finalización con lo respondido;
    - revisión del docente: anular, reabrir y confirmar, con motivo y auditado.
  - `assessmentService.calificarIntento` se comparte con la entrega normal.
  - La nota final (`notaFinal`) se usa en el libro de calificaciones, la analítica y «Mis intentos».
  - Avisos: al estudiante (finalizado, penalización anulada) y a los docentes al cerrar (`staff: true`).
- **Pantallas**
  - El examen muestra las reglas y la aceptación obligatoria. Durante el intento hay un indicador «Salidas: n de N» y un diálogo accesible al volver; las respuestas se guardan solas y no aparecen avisos ni mascotas.
  - En «Evaluaciones» el docente tiene «Control de salida de pestaña» (modo, escala, tolerancia, tope, pantalla completa y excepciones) y «Revisar salidas de pestaña».
  - En el resultado, el estudiante ve sus salidas y puede escribir una justificación.
- **Pruebas**
  - Backend `exitControl.test.js` (8).
  - Frontend `ControlSalidas.test.jsx` (3).
  - e2e `salidas.spec.js`: advertencia, −5 %, −10 %, finalización y anulación por el docente.
- **Resultados del 2026-12-02**
  - backend: lint y 318/318;
  - frontend: lint, 153/153 y build;
  - Playwright: 60 pasaron y 1 omitida;
  - JS inicial: 98,7 KiB gzip.

## Sesión 2026-12-02 (noche) · Parte E: sedes y clases presenciales
Decisiones de Rossman:
- mapas de OpenStreetMap;
- «Cómo llegar» con Google Maps y Waze;
- sedes, edificios y aulas con foto opcional (sin plano interno);
- sin «estás a X km».

Rama `feature/parte-e-sedes`. El detalle está en el ADR 0015.

- **Modelo**
  - Migración `20261202000600-sedes-y-clases-presenciales` (up/down/up comprobado).
  - Tablas `campuses`, `campus_buildings` y `classrooms`.
  - En `class_sessions`: `modality` y `classroom_id` nuevos, y `meeting_url` opcional.
- **Servicios**
  - `campusService`: CRUD solo para la administración, lectura para la institución, fotos con firma comprobada en el área `places`, y no se borra un lugar con clases próximas.
  - `sessionService`:
    - reglas de modalidad (la presencial exige aula y no tiene enlace; la híbrida, ambos);
    - aviso `session.place_changed` al cambiar de aula o de modalidad;
    - una clase presencial no tiene «Entrar».
  - El calendario muestra el lugar.
- **Pantallas**
  - «Sedes» (`/sedes`) para todos. La administración crea y edita sedes (coordenadas escritas o con un clic en el mapa), edificios con accesibilidad, aulas y fotos.
  - En «Clases en vivo» el docente elige la modalidad y el aula, y puede «Cambiar aula o modalidad» con aviso.
  - El estudiante ve el modo y el lugar en la tarjeta. Con «Ver lugar y cómo llegar» aparecen las indicaciones en texto, el mapa y los botones de Google Maps y Waze.
  - Leaflet se carga aparte (unos 44 KiB gzip), solo al abrir un mapa.
  - CSP: `img-src` agrega solo `https://tile.openstreetmap.org`.
- **Gobernanza**: inventario, riesgos R72 y R73, `docs/07`, diccionario de datos y avisos de terceros (Leaflet y OSM).
- **Pruebas**
  - Backend `campus.test.js` (5): permisos, aislamiento, coordenadas, fotos, reglas de modalidad, calendario, aviso y borrado protegido.
  - Frontend `Sedes.test.jsx` (5): enlaces, texto sin mapa, carga diferida y estado vacío.
  - e2e `sedes.spec.js`.
- **Resultados del 2026-12-02**
  - backend: lint y 310/310;
  - frontend: lint, 150/150 y build;
  - Playwright: 59 pasaron y 1 omitida;
  - JS inicial: 98,6 KiB gzip.

## Sesión 2026-12-02 (noche) · Parte C: retroalimentación, foros y alertas
Decisiones de Rossman: foros por institución y por curso, nombre visible dentro de la sala, moderadores designados por la dirección y sin IA por ahora. El acceso de la dirección es el «intermedio» recomendado. Rama `feature/parte-c-retro-foros`; el detalle está en el ADR 0014.

- **Modelo**
  - Migración `20261202000500-retroalimentacion-y-foros` (up/down/up comprobado).
  - Tablas: `class_feedback` (sin autor), `class_feedback_authors` (protegida), `forum_rooms`, `forum_topics`, `forum_posts`, `forum_reactions`, `forum_moderators`, `forum_sanctions` y `safety_alerts`.
  - Columnas `user_preferences.forum_rules_accepted_at` e `institutions.safety_protocol`.
- **Servicios**
  - `feedbackService`: quién puede opinar, una por clase, 48 h para editar o borrar, panel del docente sin autor y sin estadísticas con menos de 3 respuestas, reporte del docente y conservación.
  - `forumService`: la sala sale del rol (404 si no es la propia), reglas, filtro, 5 publicaciones por minuto contadas en la base, reacciones, búsqueda, reportes y moderación.
  - `safetyService`: bandeja sin contenido, apertura con motivo auditada (mensaje, 3 antes y 3 después, identidad solo si se pide), acciones auditadas, aviso urgente sin contenido y protocolo.
  - `utils/communityFilter.js`: filtro determinista que bloquea datos personales, insultos y enlaces sospechosos, y solo marca señales graves.
- **Pantallas**
  - «Dar retroalimentación» en las clases terminadas (si asististe o hay grabación) y en las lecciones con video, con el minuto exacto.
  - Pestaña «Retroalimentación» del curso, solo para el docente, con «Responder a la clase» (anuncio con título sugerido) y «Crear material de repaso».
  - «Sala de estudiantes» o «Sala de docentes» (`/foros`), con reglas, temas, búsqueda, reacciones, editar y borrar lo propio, «Reportar» y «Ocultar (moderación)».
  - «Alertas de convivencia» (`/admin/alertas`; `/auditoria/alertas` en solo lectura), con el protocolo y los moderadores.
- **Gobernanza**: conservación (vínculo de autoría 90 días, retroalimentación 12 meses, alertas cerradas 24 meses), copia de datos y baja de la cuenta; inventario, riesgos R69–R71, `docs/07` y diccionario de datos (módulo `er-8-comunidad`).
- **Pruebas**
  - Backend `community.test.js` (10): separación de salas e instituciones, la dirección, la auditoría y platform_admin sin lectura libre, apertura auditada, anonimato ante el docente, sin estadísticas con menos de 3, filtro, límite por minuto, reporte, urgencias, moderación y conservación.
  - Frontend `Comunidad.test.jsx` (7).
  - e2e `comunidad.spec.js` (2): retroalimentación sin nombre y reporte con apertura auditada.
- **Resultados del 2026-12-02**
  - backend: lint y 305/305;
  - frontend: lint, 145/145 y build;
  - Playwright: 57 pasaron y 1 omitida. `crm.spec.js` (aprobar borrador tras cambio de ficha) falló una vez en la corrida completa y pasó sola: queda anotada como inestable;
  - JS inicial: 98,5 KiB gzip.
- **Pendiente**
  - Un rol de orientación o psicología que reciba alertas.
  - Revisar con orientación la lista de frases del filtro.

## Sesión 2026-12-02 (tarde) · Parte B: indicadores de dedicación
Decisiones de Rossman: 2 minutos de inactividad, guardar los datos **mientras dure el curso**, aviso al entrar más «Mi actividad», y las dos alertas. Rama `feature/parte-b-dedicacion`. El detalle está en el ADR 0013.

- **Modelo**
  - Migración `20261202000400-indicadores-de-dedicacion` (up/down/up comprobado).
  - Tablas nuevas `learning_activity_daily` y `lesson_activity_daily`: actividad agregada por día, no eventos crudos.
  - Columna nueva `user_preferences.activity_notice_seen_at`.
  - Lo demás se deriva de lo que ya existía: práctica diaria, quizzes, Parejas, intentos de evaluación, repaso, progreso de lecciones, rachas, mensajes del tutor (solo se cuentan) y entregas.
- **Latidos** (`hooks/useLatidoActividad.js`)
  - Cuentan cuando la pestaña está visible y hubo interacción en los últimos 2 minutos. Envía un latido por minuto y, al ocultar la pestaña, lo que tenga pendiente si lleva 5 s o más.
  - Tocar a las mascotas no cuenta.
  - Está en el curso, las lecciones, los quizzes, la práctica diaria y Parejas.
  - El servidor (`services/activityService.js`) nunca cuenta más que el tiempo real transcurrido, descarta los latidos repetidos, pone un tope de 16 h por día y acepta 6 envíos por minuto.
- **Cálculo único**: la misma función `calcular` sirve al estudiante, al docente y a los agregados. Así lo que ve cada uno coincide; una prueba lo verifica.
  - Ventana de 7 días comparada con los 7 anteriores.
  - Alertas:
    - «Sin actividad de aprendizaje en los últimos 7 días», solo si la persona lleva 7 días o más matriculada;
    - «Varios intentos sin mejora en …: podría necesitar ayuda» (3 intentos o más y el último no supera al primero).
- **Pantallas**
  - «Mi actividad» (`/estudiante/actividad`), con la explicación de qué se mide y para qué.
  - Aviso único que no bloquea la página, con «Entendido».
  - Pestaña «Dedicación» del curso, solo para el docente: tabla alfabética sin ranking, detalle individual (queda en la bitácora) y CSV.
  - «Ver indicadores de dedicación» junto a la nota al calificar, con el recordatorio «Estos indicadores no miden el aprendizaje por sí solos».
  - Página «Dedicación» con solo agregados para la administración y la auditoría. La administración de plataforma no tiene acceso.
  - Cada gráfico tiene su tabla alternativa.
- **Gobernanza**: los datos entran en la copia de datos, se borran con la baja de la cuenta y al archivar el curso; inventario de datos actualizado, riesgos R67 y R68, y contrato de API en `docs/07`.
- **Pruebas**
  - Backend `activity.test.js` (5): tiempo real, latidos repetidos o inválidos, que el estudiante y el docente vean lo mismo, auditoría, permisos por rol, alerta y retención.
  - Frontend `Dedicacion.test.jsx` (7).
  - e2e `dedicacion.spec.js`.
- **Resultados del 2026-12-02**
  - backend: lint y 295/295;
  - frontend: lint, 138/138 y build;
  - Playwright: 56 pasaron y 1 omitida;
  - JS inicial: 98,1 KiB gzip (el aviso se carga aparte).

## Sesión 2026-12-02 · Parte I: asistencia, tardías y justificaciones
Con permiso total de Rossman (dormido), se usaron las opciones recomendadas del prompt. Rama `feature/parte-i-asistencia`.

**Decisiones tomadas**
- El plazo para justificar lo configura cada institución; por defecto son 5 días hábiles.
- Tras un rechazo se permite **un** reenvío dentro del plazo.
- **No** se puede justificar por adelantado: solo después de que se pasó lista.
- La asistencia es informativa: el rubro opcional en la nota (I5) **no** se implementó, así que la nota, la racha y los bonos no cambian.
- La administración ve los totales y el CSV, pero **no** los comprobantes.

**Modelo**
- Migración `20261202000300-asistencia-y-justificaciones`, comprobada en ambos sentidos (up/down/up).
- `attendance_records`: un registro por estudiante y clase, con índice único `(course_id, roll_key, student_id)`. `roll_key` vale `s:<clase>` o, si no hay clase programada, `d:<fecha>`.
- `attendance_justifications`: motivo, comprobante, estado (en revisión, aceptada o rechazada), fechas, quién revisó y motivo del rechazo.
- `institutions.justification_days`: los días hábiles de plazo.
- Los comprobantes se guardan en un área propia del almacén de archivos (`proofs`, `middlewares/upload.js` + `fileStore`). Así la reconciliación de materiales no los toca.

**Reglas** (`services/attendanceService.js`)
- El estado que cuenta lo decide la última justificación:
  - en revisión o aceptada: deja de contar al instante;
  - rechazada: vuelve a contar.
- El porcentaje de asistencia es (clases − ausencias que cuentan) ÷ clases.
- La sugerencia desde el enlace de la clase:
  - nunca se guarda sola;
  - cuenta como tardía si la persona entró más de 10 min después del inicio (`ATTENDANCE_LATE_TOLERANCE_MINUTES`).
- Cada cambio de lista queda en `audit_logs` con el estado anterior.
- El comprobante:
  - se valida por firma (PDF, PNG o JPG, hasta 5 MB);
  - se muestra en línea con `private, no-store`;
  - solo lo abren el estudiante y el docente asignado.
- Al revisar una justificación, el estudiante recibe un aviso por correo (Parte F, categoría «Clases en vivo y asistencia»). El correo no dice el resultado ni el motivo: eso se ve en MENTOR.

**Pantallas**
- **Docente** (`Pages/CursoAsistencia.jsx`, pestaña «Asistencia» del curso):
  - «Pasar lista» por clase o por fecha, con tres botones grandes (radio), «Marcar todos presentes», minutos de atraso, nota corta, sugerencia marcada y fechas de cuándo se pasó o editó la lista;
  - teclado: flechas arriba y abajo para cambiar de estudiante, izquierda y derecha para cambiar el estado, y P, T y A;
  - «Justificaciones»: bandeja con filtros, el comprobante visible dentro de MENTOR, «Aceptar» y «Rechazar» con motivo obligatorio;
  - «Resumen»: totales por estudiante, detalle de cada clase, filtro por fechas y CSV.
  - El resumen también aparece en Calificaciones.
- **Estudiante**: pestaña «Mi asistencia» con los totales y cada clase (fecha, estado, atraso, justificación, fechas y motivo del rechazo), más «Justificar» o «Enviar otro comprobante» con motivo y archivo. En «Calificaciones» se ve el resumen.

**Gobernanza**
- La asistencia entra en la copia de datos.
- Con la baja de la cuenta se borran el motivo y el comprobante; el registro de asistencia queda.
- Los comprobantes se borran 180 días después de revisarse (`ATTENDANCE_PROOF_KEEP_DAYS`).
- Inventario de datos actualizado; riesgos nuevos R65 y R66; contrato de API en `docs/07`.

**Pruebas**
- Backend: `attendance.test.js`, 7 pruebas:
  - plazo en días hábiles y totales;
  - la sugerencia no se guarda sola;
  - solo el docente pasa lista, un registro por clase y la corrección queda auditada;
  - justificar, rechazar con motivo, el reenvío y la aceptación definitiva;
  - comprobante falso y permisos del comprobante;
  - fuera de plazo;
  - bandeja, CSV y aislamiento por institución;
  - plazo configurable.
- Frontend: `Asistencia.test.jsx`, 5 pruebas.
- e2e: `asistencia.spec.js` (escritorio, con revisión axe) cubre el flujo completo pedido.

**Arreglo de paso**: al probar en PostgreSQL se vio que corregir una nota de trabajo en clase no se guardaba en esa base (el `upsert` de Sequelize no usaba el índice único `(item_id, student_id)`). Ahora se busca y se actualiza o crea, igual en MySQL y PostgreSQL.

**Resultados del 2026-12-02**
- Backend: lint y 290/290.
- Frontend: lint, 131/131 y build.
- Playwright: 55 pasaron y 1 omitida.
- JS inicial: 97,9 KiB gzip.

## Sesión 2026-12-02 · Parte F: avisos por correo de cambios del docente
Rossman durmiendo, con permiso total: se usaron las opciones recomendadas del prompt. Rama `feature/parte-f-avisos-correo`.

- **Qué avisa** (`services/notificationService.js`):
  - publicaciones (una sola vez): anuncio, material (si su lección está publicada), lección, tarea, evaluación, quiz y grabación de clase;
  - cambios de una tarea publicada: fecha de entrega o instrucciones (cambiar solo el título no avisa);
  - clases: nueva, reprogramada o cancelada;
  - calificaciones de tareas y de trabajo en clase, solo a quien se calificó y **sin la nota** («Tienes una nueva calificación en «…». Ingresa para verla»). En trabajo en clase solo avisa a quien tiene una nota nueva o cambiada.
  - Aún no hay sedes y aulas (Parte E) ni libros (Parte G): se sumarán al hacerlas.
- **Cola** `notification_outbox` (migración `20261202000200-avisos-por-correo`, up/down/up comprobado): se encola dentro de la misma transacción del cambio. Tiene una llave única por evento, versión y persona, así que guardar el mismo cambio dos veces o reintentar no duplica. La tarea periódica `avisos` (cada minuto, `runExclusive`):
  - agrupa por persona y curso los cambios de los últimos 10 min en un solo correo;
  - arma un resumen diario a las 18:00 locales;
  - omite cuentas inactivas, cursos sin publicar y categorías en «nunca»;
  - reintenta a los 2, 4, 8 y 16 min y luego marca «fallido»;
  - sin SMTP marca «no configurado» y no falla;
  - envía como máximo 30 correos por revisión.
- **Correos**:
  - texto simple en español;
  - asunto «[Curso] Nueva tarea: …» o «[Curso] 3 novedades: …», o «Resumen diario de MENTOR IA…»;
  - enlace directo a la app, enlace a Configuración y una baja con un clic por cada categoría del correo;
  - el enlace de baja es de un solo uso: se guarda solo su hash y vence a los 60 días.
- **Preferencias** (Configuración → «Avisos por correo», solo estudiantes):
  - por defecto, publicaciones en resumen diario; fechas, calificaciones y clases al momento;
  - `emailReminders` (el recordatorio diario de n8n) no cambia;
  - la página `/baja-avisos` pide un clic, como «Confirmar correo», porque algunos filtros abren los enlaces solos.
- **Casilla «Avisar»** (`Componentes/CasillaAviso.jsx`):
  - nuevo formulario «Editar tarea» con título, fecha e instrucciones; la casilla se marca sola si cambia la fecha o las instrucciones y queda desmarcada si solo se corrige el título;
  - «Reprogramar» en las clases próximas (marcada);
  - al calificar entregas y trabajo en clase (marcada).
  - Para la API, `notify` es `true` por defecto.
- **Gobernanza**:
  - los avisos entran en la copia de datos y se borran con la baja de la cuenta;
  - retención de 90 días para lo ya resuelto;
  - inventario de datos y riesgos R61 a R64;
  - variables `NOTIFY_*` en `.env.example`;
  - contrato en `docs/07`.
- **No se hizo (opcional del prompt)**: la campana de avisos dentro de MENTOR.
- **Pruebas**:
  - backend `notifications.test.js` (9): destinatarios correctos (nunca otro curso ni otra institución), calificación sin nota, casilla desmarcada, sin duplicados, agrupación, preferencias, resumen diario, baja de un solo uso, sin SMTP, clases, reintentos y trabajo en clase;
  - frontend `AvisosCorreo.test.jsx` (5).
- **Resultados del 2026-12-02**:
  - backend: lint y 283/283;
  - frontend: lint, 126/126 y build;
  - Playwright: 54 pasaron y 1 omitida;
  - JS inicial: 97,8 KiB gzip.

## Sesión 2026-12-02 · Parte D: búsqueda del curso y publicaciones en el calendario
Rossman dejó trabajar a Claude por su cuenta (de noche) con permiso total. Decisiones suyas de antes: buscar también dentro del texto de los documentos indexados, con fragmento y respetando permisos; **sin** búsqueda global. Rama `feature/parte-d-busqueda-calendario-v2`.

- **Qué se busca**: anuncios, materiales (título, enlace y nombre del archivo), lecciones, tareas, clases en vivo, grabaciones, evaluaciones, quizzes y, con dos letras o más, el texto de los documentos ya indexados de los materiales. Sin tildes ni mayúsculas («funcion» encuentra «Función»).
- **Técnica**: el contenido de un curso es acotado, así que título, descripción y nombre de archivo se comparan en memoria con la misma normalización que usa el resaltado del navegador (igual en MySQL y PostgreSQL). El texto de los documentos puede ser largo: se filtra en la base con `LIKE` (comodines escapados, cotejamiento `utf8mb4_0900_ai_ci`, que ya ignora tildes) y solo se leen hasta 40 coincidencias para armar el fragmento. No se usó FULLTEXT porque no existe igual en PostgreSQL (rama de la nube) y no ignora tildes ni encuentra palabras parciales. Índices nuevos `(course_id, published_at)` y `(course_id, created_at)` para el calendario.
- **Fechas de publicación**: migración `20261202000100-fechas-de-publicacion` (up/down/up comprobado). `published_at` en lecciones, tareas, evaluaciones y quizzes, y `recording_published_at` en clases; lo ya publicado toma su `created_at`. Se fija con un *hook* del modelo la primera vez que algo pasa a visible y no cambia al editar (`models/publicacion.js`). Anuncios y materiales se publican al crearse: usan `created_at`.
- **API**: `GET /courses/:courseId/search` (Zod, `getCourseAccess`, 60 por minuto por cuenta, hasta 50 por página) y `GET /me/calendar` con eventos `published`. Contrato en `docs/07`.
- **Barra** (`Componentes/BuscadorCurso.jsx`): arriba de la página del curso del estudiante y en el encabezado de todas las páginas del curso del docente. `role="search"` con etiqueta visible, atajo «/», espera de 300 ms, chips de tipo combinables, «Más filtros» (módulo, tema, desde y hasta, «Lo de una clase», «Publicado por», solo con archivo, orden) y atajos «Esta semana», «Este mes» e «Inicio del curso». Todo queda en la URL (`bq`, `btipos`, `bdesde`…), así que cambiar de pestaña del curso no la borra. Resultados agrupados por tipo, con el término marcado (sin HTML: React escapa todo), fecha de publicación, «Actualizado el…» si se editó, módulo y tema, autor y enlace directo. Conteo en `aria-live`.
- **Calendario**: vista Semana y Mes, flechas por semana y por mes, «Hoy», «Ir a fecha», «Inicio del curso» (al elegir una clase) y casillas para mostrar u ocultar entregas, clases, publicaciones y (para el personal) admisiones. Las publicaciones llevan ícono, etiqueta de texto «Publicado · Material» y borde punteado (no solo color), con el mismo enlace que la búsqueda (`utils/enlacesCurso.js`).
- **Límite conocido**: «Publicado por» solo aplica a lo que guarda su autor (anuncios, materiales, quizzes y clases); lecciones, tareas y evaluaciones no lo guardan y se ocultan con ese filtro. En la rama de la nube (PostgreSQL) la búsqueda dentro de documentos distingue tildes.
- **Pruebas**: backend `courseSearch.test.js` (10: tildes y mayúsculas, cada filtro, borradores, cursos ajenos y otra institución, paginación, inyección SQL y comodines, documentos, fecha que no cambia al editar, calendario). Frontend `BuscadorCurso.test.jsx` (6) y `CalendarioPublicaciones.test.jsx` (4). e2e `busqueda.spec.js` (escritorio y móvil, con revisión axe). Se corrigió un detalle: dos cambios de filtro seguidos se pisaban en la URL; ahora se guarda el último valor conocido.
- Resultados del 2026-12-02: backend lint y 274/274; frontend lint, 121/121 y build; Playwright 54 pasaron y 1 omitida. JS inicial 97,7 KiB gzip (antes 97,6). Diccionario de datos y entregables regenerados.

## Sesión 2026-12-02 · Recorrido guiado en cada entrada de prueba (retoma el PR #23)
Rossman pidió probar el PR #23 (`fix/recorrido-cada-entrada`, abierto el 2026-11-27 contra `main`) y llevarlo a `main` y a la nube. Se rehízo en la rama `fix/recorrido-demo-cada-entrada` desde `develop`, con el mismo cambio y estos ajustes:

- **Comportamiento**: al entrar con una cuenta de prueba (`abrirSesion`, sea con el acceso rápido o con correo y contraseña) se olvidan los recorridos vistos, así el de cada página vuelve a abrirse solo. Al cerrarlo se recuerda hasta la siguiente entrada; recargar la página no lo reabre, porque la sesión restaurada con `/auth/me` no pasa por `abrirSesion`. Las cuentas reales no cambian.
- **Sin importación circular**: el PR hacía que `SesionContext.jsx` importara `hooks/useRecorrido.js`, que a su vez importa `SesionContext.jsx`. Ahora `reiniciarRecorridos` y la llave viven en `utils/recorridos.js`.
- **Pruebas nuevas** (`tests/RecorridoCadaEntrada.test.jsx`, 4): borra solo las llaves de recorridos; la cuenta de prueba lo ve otra vez en cada entrada; recargar no lo reabre; la cuenta real no lo reinicia. Se comprobó que la segunda falla si se quita el cambio.
- **En navegador** (Chrome, `DEMO_MODE=on`, prueba temporal que no se versiona): entrar como estudiante de prueba abre el recorrido; «Saltar recorrido» lo cierra y al recargar sigue cerrado; al cerrar sesión y volver a entrar aparece otra vez («Paso 1 de 3»).
- Frontend: lint limpio, Vitest 111/111 y build correcto. ADR 0011 actualizado (viene del PR).
- **CI inestable**: en la primera corrida fallaron en GitHub la caricia de Pausa (escritorio) y `platform-crm` (móvil), y Parejas pasó al reintentar; en local la suite completa dio 52/52 + 1 omitida y al relanzar en GitHub pasaron. Se reforzaron:
  - **CRM**: la lista va por nombre y de 20 en 20, así que la institución nueva podía quedar en la página 2. Ahora la prueba la busca con «Buscar institución» y reintenta abrir el menú móvil hasta que cambie la ruta.
  - **Caricia de Pausa**: el componente mide la velocidad del puntero con la hora del evento (`evento.timeStamp`) y no con la hora en que se procesa; en equipos lentos los movimientos llegaban juntos y parecían rápidos. La prueba espera a que Pausa deje de moverse y repite el roce suave hasta que reacciona.

## Sesión 2026-11-27 · Asistentes de IA: otra pestaña y más color
Rossman pidió (video) que «Usar» abra otra pestaña en vez de mostrar el formulario abajo, y que la página tenga más color porque casi todo quedaba en dos colores. Rama `feature/asistentes-pestana-color`.

- **Página propia por asistente**: nueva ruta `/asistentes/:clave` (`Pages/Asistente.jsx`, carga diferida). «Usar» es un enlace con `target="_blank"` y `rel="noopener"`, con texto para lector de pantalla «(se abre en otra pestaña)». La sesión va en cookie, así que la pestaña nueva entra sin volver a iniciar sesión. Formulario a la izquierda, resultado a la derecha (una columna en móvil), con estado vacío y los últimos 5 usos de ese asistente. Si la clave no existe o no es del rol: aviso y enlace de regreso. El tutor y el redactor de admisiones siguen abriendo su sección en la misma pestaña.
- **Color**: cada asistente tiene acento, ícono y categoría (`utils/asistentesVisual.js`, `Componentes/IconoAsistente.jsx`; los íconos viven fuera de `Iconos.jsx` para no pesar en la carga inicial). Los tonos suaves salen de `color-mix` con `--panel`, así sirven en claro, oscuro y alto contraste. Contraste medido: blanco sobre cada acento ≥ 4,98:1; texto de acento sobre su fondo suave ≥ 6,7:1 en claro y ≥ 6,0:1 en oscuro. El color nunca va solo: siempre con nombre e ícono.
- La lista tiene portada con degradado de colores, chips de datos, tarjetas tintadas y el historial con un chip de color por asistente; el historial se recarga al volver a la pestaña (`visibilitychange`).
- Pruebas: `tests/Asistentes.test.jsx` (3) y e2e `gobernanza-agentes` adaptada a la pestaña nueva (8/8 en escritorio y móvil). Frontend: lint limpio, Vitest 107/107, build bien; JS inicial 97,6 KiB gzip (antes 97,5).
- Pendiente opcional: llevar la misma paleta de acentos a otras pantallas si Rossman la aprueba.

## Sesión 2026-11-28 · Activar la IA: `npm run ia:verificar`
Rossman pidió «habilitar todas las funciones de la IA que no funcionan». Las 9 funciones (el tutor y 8 asistentes) ya están programadas. No funcionan solo porque falta configurar la clave del proveedor: sin ella responden `AI_NOT_CONFIGURED` y nunca inventan contenido. La clave la pone Rossman en su `backend/.env`; el agente no maneja claves. Rama `feature/verificar-ia`, desde `develop`.
- `src/services/aiDiagnostics.js` y `npm run ia:verificar`:
  - revisa la configuración de los niveles rápido y avanzado;
  - hace una llamada mínima real por modelo (5 tokens; una sola si los dos niveles usan el mismo modelo);
  - explica en español el fallo: clave inválida, sin saldo, modelo inexistente, límite, saturación o sin conexión;
  - avisa si `AI_BASE_URL` apunta a un servidor de prueba local o si la clave parece incompleta;
  - lista las 9 funciones con su estado. Nunca imprime la clave.
- `buildRequest` de `aiProvider.js` ahora se exporta, para que la verificación arme la solicitud igual que la app.
- Documentación: el README (sección 2) explica cómo activarla paso a paso y `.env.example` remite al comando.
- Pruebas: `aiDiagnostics.test.js` (6, con un proveedor simulado; nunca llama al real). Backend completo: lint y 263/263.
## Sesión 2026-11-28 · Paquete de comunidad y dedicación · Parte A: Pausa paseante
Rossman entregó un prompt con 10 partes (A–J). Aprobó el plan con este orden: A → D → F → I → B → C → E → H → G. La Parte J va al final, con su ADR primero y dividida en J1–J5 en otras sesiones. Pidió un PR por parte y actualizar la regla de la ficha de marca que prohibía los bucles. Rama `feature/paquete-comunidad-y-dedicacion`, desde `develop`.

Decisiones de Rossman para la Parte A:
- 20 frases de curiosidad aprobadas (perezosos, Costa Rica y consejos de estudio), con la fuente de cada una.
- Voz neutral.
- En el nivel 3 de molestia se tapa la cara y se aleja.
- Tres caricias seguidas lo duermen.

| Pieza | Dónde | Cómo se comprobó |
| --- | --- | --- |
| Migración `20261128000100-pausa-paseante` (`pausa_walks`, `pausa_hidden_on`) | `backend/database/migrations/` | Subir, bajar y volver a subir en una base aislada |
| `pausaWalks` y `pausaHiddenToday` (el servidor guarda el día local; no acepta fechas del navegador) | `preferenceService.js`, `schemas.js`, `Personalization.js`, `governanceService.js` (copia de datos) | `mapaParejas.test.js`, `personalization.test.js` |
| 6 expresiones nuevas de Pausa (curioso, molesto, enojado, tapado, feliz, bostezo) y agarre con las dos manos | `Componentes/Pausa.jsx`, `docs/marca/mascotas/estados/pausa-paseante-*` | `PausaPaseante.test.jsx`, revisión visual |
| Reglas puras de reacción (molestia por niveles que baja sola, caricia con espera, siesta, baraja sin repetir, destino que esquiva) | `utils/pausaPaseante.js`, `utils/frasesPausa.js`, `utils/rutasPausa.js` | `PausaPaseante.test.jsx` |
| Pausa paseante: capa fija que no recibe clics, mano tras mano, esquiva cada 2 s, se detiene si el puntero se acerca o la pestaña se oculta, quieto con «Menos movimiento» | `Componentes/PausaPaseante.jsx`, `Layout.jsx` (con `lazy`), `Recorrido.css` | Unitarias y e2e `pausa.spec.js` (escritorio y móvil, axe sin fallos) |
| «Pausa puede pasear por la pantalla» y «Esconder a Pausa por hoy» | `Pages/Configuracion.jsx` | Unitarias |
| Documentación | Anexo de ADR 0010, ficha de marca (la regla de bucles cambió), `AGENTS.md` regla 14, contrato `/me/preferences`, inventario de datos, diccionario de datos y entregables regenerados | — |

Ejecutado el 2026-11-28:
- Backend: lint y 258/258.
- Frontend: lint, 104/104 y build.
- Playwright: 52 pasaron y 1 se omitió (la caricia con puntero no aplica en móvil).
- Capturas y mockups regenerados.
- JS inicial: 97,3 KiB comprimidos antes y 97,5 KiB después. Las frases y el componente se cargan aparte.

Pendiente: las partes D, F, I, B, C, E, H y G. La J va en otra sesión, con su ADR primero.

## Sesión 2026-11-27 · Configuración, logo «MENTOR IA», mapa con más diseño y mascotas interactivas
Rama `feature/configuracion-mentor-ia` (desde `develop`).
- **Cerrar sesión, Privacidad y Términos** salen de la barra superior y del menú lateral; viven en Configuración, sección «Documentos y sesión».
- **Logo «MENTOR IA»** (juego de palabras con «mentoría»): en los cuatro SVG de `public/marca` se intercambiaron las letras de la insignia (mismos trazos, sin redibujar). El nombre visible pasó a «MENTOR IA» en la interfaz, el título de la página y los correos. Los prompts del tutor y la documentación histórica conservan «MENTOR AI».
- **Mapa del curso:** resumen con barra de avance y leyenda; zonas de color por módulo con adornos (destellos, planetas y nubes); senda ancha con línea punteada; carteles «Módulo N» con mini barra y estrella al completar; hitos de inicio y meta; halo giratorio en la parada siguiente.
- **Orbi y Pausa interactivos** (`hooks/useMascotaViva.js`): las pupilas siguen al puntero, en reposo Orbi flota y Pausa se balancea, y al tocarlos reaccionan y dicen una frase de `FRASES_TOQUE` (región viva, botón con nombre «Saludar a …»). En el mapa, tocar a Orbi lleva el foco a la parada siguiente. Con «Menos movimiento» no se mueven.
- **Ajuste a pedido de Rossman:** el camino del mapa vuelve a ser el de antes (línea punteada y avance en lima). Lo nuevo está en el fondo y en Orbi:
  - **Fondo del mapa:** cielo degradado con tres capas de estrellas de colores de la marca. Cada módulo tiene colinas con su propia silueta, una constelación punteada, destellos que titilan, nubes que flotan despacio y un planeta que se mece. Todo es `aria-hidden` y se detiene con «Menos movimiento».
  - **Orbi con el mapa:** cuando se señala una parada, con el puntero o con el teclado, Orbi se inclina hacia ella, la ilumina y la comenta («¡Esa ya la hiciste!», «¡Esa es la que sigue!»…). Esa burbuja es solo visual, porque el enlace ya dice su estado. A veces Orbi saluda, y si la parada es la siguiente da un saltito. Al pasar sobre Orbi aparece «¿Te llevo a la siguiente parada?», y al tocarlo anuncia a dónde sigue y lleva el foco a esa parada.
- Verificación: frontend 92/92 + lint + build; backend 257/257; Playwright 47/47 (la prueba del mapa ahora toca a Orbi); capturas y mockups regenerados.

## Sesión 2026-11-26 · Modo de prueba: cuentas por rol y acceso rápido
Rama `feature/cuentas-de-prueba` desde `main` (1234bcd). Rossman pidió quitar la regla que prohibía las cuentas de prueba y tener un botón discreto para entrar rápido. Decisiones en `docs/adr/0011-modo-de-prueba.md`; la regla 4 de `CLAUDE.md`, `AGENTS.md`, los documentos 00, 01, 12 y 15, el README y `despliegue.md` quedaron actualizados.

| Pieza | Dónde | Cómo se comprobó |
| --- | --- | --- |
| Migración `20261127000100-cuentas-de-prueba` (`users.is_demo`) | `backend/database/migrations/` | Subir, bajar y volver a subir en una base aislada; también en el e2e, que recrea la base desde cero |
| Interruptor `DEMO_MODE` y `DEMO_PASSWORD` | `utils/demo.js`, `.env.example` | `tests/demo.test.js` |
| Cuentas por rol en «Institución de prueba», sin duplicar y sin tomar cuentas reales; se crean al arrancar o con `npm run demo:cuentas` | `services/demoService.js`, `server.js`, `scripts/createDemoAccounts.js` | `demo.test.js` |
| Con el modo apagado no entran (ni con contraseña) y sus sesiones caen; `admin:create` ignora el admin. de prueba | `authService.js`, `createPlatformAdmin.js` | `demo.test.js` |
| `GET/POST /auth/demo` | `authRoutes.js`, `authController.js`, `schemas.js` | `demo.test.js` |
| Enlace plegado «Acceso rápido de prueba» con un botón por rol | `Componentes/AccesoRapido.jsx`, `Login.jsx`, `SesionContext.jsx` | `AccesoRapido.test.jsx`; recorrido en navegador con `DEMO_MODE=on` (claro y oscuro, axe sin fallos, entra como docente) |

Ejecutado el 2026-11-26:
- Backend: lint y 257/257 (7 nuevas en `demo.test.js`).
- Frontend: lint, 89/89 (4 nuevas) y build; JS inicial comprimido 99 310 bytes.
- Playwright: 47/47 con el modo apagado (el uso normal no cambia).
- Modelo de datos (76 tablas, con `users.is_demo`) y entregables en Word y PDF regenerados.

Ampliación del mismo día (Rossman pidió un curso de ejemplo con «simulaciones de cómo las funciones ayudan a estudiar», y eligió las dos opciones: historial simulado y recorrido guiado):

| Pieza | Dónde | Cómo se comprobó |
| --- | --- | --- |
| Curso «Matemática 7° · curso de prueba» con actividad simulada, hecho con los servicios reales; reloj movido solo para los días pasados; `--reiniciar` archiva el anterior | `services/demoCourseService.js`, `services/demoContent.js`, `server.js`, `scripts/createDemoAccounts.js` | `demo.test.js`: rango Luz 45 %, racha 4 en riesgo, 6 parejas, tarea con 88, analítica con 3 estudiantes, sin duplicar y con archivo al reiniciar |
| Compañeros simulados Sofía y Diego (sin acceso rápido) | `demoService.js` | `demo.test.js` |
| `isDemo` en el usuario público | `authService.js` | Recorrido automático en el navegador |
| Recorrido guiado: 3 pasos en inicio y 10 en el curso, con cambio de pestaña, portal, teclado, foco y menos movimiento | `RecorridoGuiado.jsx`, `BotonRecorrido.jsx`, `hooks/useRecorrido.js`, `utils/pasosRecorrido.js`, `EstudianteInicio.jsx`, `EstudianteCurso.jsx` | `Recorrido.test.jsx`; recorrido completo en escritorio y móvil con `DEMO_MODE=on`, axe sin fallos y capturas revisadas |

Corrección encontrada en la revisión visual: el resaltado salía corrido porque el contenedor de la página tiene `transform` por la animación de entrada; el recorrido ahora va en un portal sobre `<body>`.

Pendiente:
- El tutor IA del curso de prueba necesita una clave de IA real; no se simulan respuestas.

## Sesión 2026-11-25 · Mapa del curso, rango, mascotas y Parejas
Rama `feature/mapa-mascota-parejas` desde `main` (04af749). Reúne tres encargos aprobados: mapa con rango y Parejas, mascotas oficiales Orbi y Pausa, y animaciones de papel del sticker de Orbi. Decisiones en `docs/adr/0010-mapa-rango-mascotas-parejas.md`; contrato en `docs/07_CONTRATOS_API.md`; ficha de marca en `docs/marca/mascotas/`.

| Pieza | Dónde | Cómo se comprobó |
| --- | --- | --- |
| Migración `20261125000100-mascotas-y-parejas` (`show_mascots`, `show_big_celebrations`, tabla `memory_games`) | `backend/database/migrations/` | Subir, bajar y volver a subir en una base aislada |
| Rango de avance (Destello, Brillo, Luz, Estrella, Constelación) calculado al consultar; antes y después en completar lección y entregar tarea; avance del módulo con `justCompleted` | `progressRankService.js`, `courseService`, `homeService`, `analyticsService`, `contentService`, `assignmentService` | `tests/mapaParejas.test.js` |
| Última actividad real y días sin actividad (`/me/home`) | `homeService.js` | `mapaParejas.test.js` |
| Parejas: fuente segura (claves ya visibles), tablero en el servidor, tiempo con `clock.js`, sin bono ni racha; copia de datos y baja | `memoryGameService.js`, `gamificationRoutes.js`, `governanceService.js` | `mapaParejas.test.js`, `Parejas.test.jsx`, e2e `recorrido.spec.js` |
| Tema opcional de una tarea (ubicación en el mapa) | `CursoTareas.jsx` | Unitarias y e2e |
| Orbi, Pausa y `Mascota` (estados por partes del mismo SVG, burbuja de texto, preferencia de ocultar) y mensajes centralizados | `Componentes/Orbi.jsx`, `Pausa.jsx`, `Mascota.jsx`, `utils/mensajesMascota.js` | `Mascotas.test.jsx`, `Preferencias.test.jsx` |
| Mapa del curso: paradas reales (lecciones, tareas, Parejas, «Tareas del curso»), camino SVG en zigzag o vertical, Orbi con `MotionPathPlugin` | `RutaLecciones.jsx`, `utils/caminoMapa.js`, `utils/avanceMapa.js`, `utils/gsapMapa.js`, `Recorrido.css` | `Mapa.test.jsx`, e2e con axe |
| Rango en el encabezado (sticker que se despega con el mouse o el foco), inicio y analítica; celebración (pegar, doblar, volar) | `RangoAvance.jsx`, `Celebracion.jsx` | Unitarias, e2e y revisión visual |
| Bienvenida de Pausa (7 días), estados vacíos y aviso junto a «Menos movimiento»; «Mostrar mascotas» y «Celebraciones grandes» en Configuración | `BienvenidaRegreso.jsx`, `EstadoVacio.jsx`, `Configuracion.jsx` | Unitarias y revisión visual |
| `OrbiSticker`: pegar, despegar, soltar, doblar, desdoblar, arrugar, alisar, saltar y volar | `OrbiSticker.jsx` | `OrbiSticker.test.jsx`; medición con CPU 4× |

Pulido después de la revisión visual (escritorio y móvil, claro y oscuro, con y sin mascotas):
- Contraste del encabezado del curso. Con el color verde azulado, morado o azul medio, el texto lavanda quedaba bajo 4.5:1. Ahora el texto es blanco y la caja del rango usa un velo oscuro.
- Nombres accesibles de las tarjetas del mapa y de las cartas. axe pega las partes del texto visible sin espacios, así que ahora llevan un espacio real entre ellas (WCAG 2.5.3).
- Foco en la primera carta al empezar Parejas, sin depender del orden de pintado.
- Tarjetas del mapa con ancho parejo; «0 de 1 parada» en singular; «Continúa aquí» legible en oscuro cuando el tema sigue al sistema.
- El mapa se acerca antes del viaje de Orbi; el confeti queda dentro de la tarjeta; ícono del rango sin duplicar cuando las mascotas están ocultas.
- Cartas más bajas (el tablero de 12 cabe en escritorio); el sticker se pega al completar el tablero.
- `MotionPathPlugin` en su propio bloque (`vendor-gsap-camino`, 9,35 kB comprimidos): el bloque común de GSAP vuelve a medir lo mismo que en `main`.
- El e2e de accesibilidad de las pantallas públicas mide con «menos movimiento» para no evaluar a mitad de un fundido.

Ejecutado el 2026-11-25:
- Backend: lint y 250/250.
- Frontend: lint, 85/85 y build.
- Playwright: 47/47 (también 30/30 al repetir dos veces `recorrido` y `accesibilidad`).
- Peso del JS inicial (comprimido): 97 983 bytes en `main` frente a 98 314 en esta rama.
- Sticker con la CPU reducida 4× (Chrome sin pantalla, servidor de desarrollo): todas las animaciones a 55–61 cuadros por segundo y menos de 1 s; el peor cuadro fue de 33 ms, en «pegar».
- Mockups regenerados: 49 por formato, con el mapa (13b), Parejas (18b) y la celebración de rango (27b).
- Modelo de datos: 76 tablas, 765 columnas y 159 llaves foráneas; entregables en Word y PDF regenerados.

Después del PR #19 (mismo día):
- Pausa saluda en la portada pública (iniciar sesión, recuperar y activar). Se agarra con una mano del borde inferior de la barra del logo, sin su rama (`Pausa rama={false}`, con palma y garras sobre el borde), saluda una vez con la otra mano y dice «¡Hola! Qué bueno verte por aquí.».
- Se carga aparte con `lazy`, así que el formulario no espera a GSAP. Carga inicial comprimida: 99 009 bytes.
- Se revisó en 1440, 1000 y 390 px, en claro y oscuro. Al lado del título dejaba el título en una columna demasiado angosta a 1000 px; por eso cuelga de la barra, sobre la columna del formulario.
- Lint; frontend 85/85; Playwright `accesibilidad` y `acceso` 15/15; mockups 01–03 regenerados.

Pendiente:
- La bienvenida de Pausa no está en los mockups, porque necesita 7 días sin actividad. Se revisó en una base efímera con fechas movidas.
- El estado «descanso» de Orbi está dibujado pero todavía no tiene una pantalla.
- Validar con estudiantes que las mascotas no distraen.

## Sesión 2026-11-24 · Las 8 capas de la IA
Rama `feature/capas-ia` (desde `main`; luego se integró el PR #13 del CRM y el agente `admissions_writer` pasó también por las capas: prompt versionado, nivel rápido y guardrails de datos personales, enlaces y cifras). Decisiones en `docs/adr/0009-capas-ia.md`; guía en `docs/agentes-ia.md`.

| Capa | Cambio (dónde) | Cómo se comprobó |
| --- | --- | --- |
| 1 Prompt | `src/prompts/` (tutor, comunes y 7 agentes) con `version`; `prompts.lock.json`; `npm run prompts:lock`; `prompt_version` en `agent_runs` y `ai_usage_events` (migración `20261124000300-ai-layers`) | `tests/evals/prompts.test.js` (huella por versión, textos usados por los agentes, reglas de seguridad) |
| 2 RAG | Sin cambio de diseño; la consulta al buscador sale sin datos personales (`searchQuery`) | `tests/evals/agentes.test.js` (sin evidencia, cero llamadas; citas reales del curso; pregunta con datos encuentra la lección) |
| 3 Herramientas | Sin tool use; contexto solo de `buildContext` | Evals por agente |
| 4 Accesos | Sin cambios de código | Evals: otra institución (404), otro docente (403), compañero (403), curso sin matrícula (403/404), lección sin publicar (403), preguntas por datos ajenos |
| 5 Guardrails | `src/utils/outputGuard.js`; guard por agente en `agentRegistry.js`; tutor con pista y bloqueo de clave de evaluación abierta; `claimCheck` más preciso en negaciones; lección enviada sin datos personales | `tests/evals/guardrails.test.js`, `agentes.test.js`, `drive.test.js` (inyección en material, Drive y entregas), `claimCheck.test.js` |
| 6 Caché | `ai_response_cache` y `services/agents/responseCache.js` (solo el resumen de lección); invalidación en `contentService`; purga en retención; `AI_PROMPT_CACHE` con `cache_control` | `agentes.test.js` (segunda persona sin llamada, sin cuota, no entre instituciones, invalidación al editar, nunca el tutor), `router.test.js` |
| 7 Router | `modelForTier`, `readAiConfig({ tier })`, `tierFor` con `AI_TIER_<AGENTE>`; `.env.example`, `render.yaml`, `docs/despliegue.md` | `router.test.js` y evals por agente (`model_tier` y `model` en la bitácora) |
| 8 Observabilidad y evals | Columnas `model_tier`, `cache_hit`, `guard_outcome`, `cache_read_tokens` y `cache_write_tokens`; resultado `guard_blocked`; `tests/evals/` y `tests/evals-real/`; `npm run evals`; `.github/workflows/evals.yml` | Suite completa |

Ejecutado el 2026-11-24:
- Migraciones up, down y up en la base de pruebas.
- Backend: lint y 209/209.
- Frontend: lint, 58/58 y build.
- Playwright: 38/38.
- Prueba de la auditoría anterior: 4/4.

Después de integrar `main` (PR #13, CRM), el 2026-11-24:
- Backend: lint y 241/241.
- Frontend: lint, 65/65 y build.
- Playwright: 44/44.
- La migración de capas de IA se renombró a `20261124000300-ai-layers.js` para no compartir fecha con `20261124000100-platform-crm.js`.
- `crmMigrations.test.js` necesita que el usuario de pruebas pueda crear su base temporal; en CI corre como root.

Evals con modelo real: **no se ejecutaron**. El `.env` local apunta `AI_BASE_URL` al doble de Playwright (`127.0.0.1:4599`) y no tiene una clave real. El runner ahora lo detecta y omite los 13 casos.
Entregables regenerados: modelo de datos con 75 tablas en 7 módulos (se agregó «CRM de admisiones y plataforma»).

Pendiente:
- Correr `npm run evals` con una clave real.
- Cargar los secretos y marcar la revisión requerida en GitHub.
- Medir `cache_read_tokens` con `AI_PROMPT_CACHE=on`.
- Validación docente de las respuestas del tutor.

## Integración de auditoría de main en feature-CRM

Se integraron los cambios de seguridad y producción con admisiones y el CRM de plataforma. La copia de datos mantiene la información de admisiones y excluye respuestas de evaluaciones pendientes; se conserva la anonimización y la retención de CRM. El diccionario y los diagramas se regeneraron a partir de una base MySQL temporal migrada (74 tablas), que se eliminó después. Frontend: lint y build correctos; 65 pruebas correctas al repetir con dos procesos tras agotarse tiempos en una primera ejecución bajo carga. Backend: lint correcto y 57 pruebas específicas de agentes, admisiones, gobernanza, integraciones, seguridad y CRM de plataforma correctas con MySQL temporal. El Node local es 24.14.0, inferior al mínimo 24.15.0 indicado por la versión integrada. No se ejecutó la suite completa del backend ni pruebas en navegador y no se aplicaron migraciones a la base de uso.

## Integración de main en feature-CRM

Se conservaron los antecedentes de ambas ramas y se combinaron los estilos accesibles del CRM con los colores de marca, GSAP y animaciones limitadas de `main`. Frontend: `npm run lint`, `npm test` (57 pruebas) y `npm run build` correctos. La prueba de navegador no se ejecutó: la revisión automática de permisos no pudo completarse por el límite de uso. El servidor frontend volvió a iniciarse.

## Sesión 2026-11-24 · CRM de instituciones de plataforma, avance parcial

Se añadió una ficha separada del CRM de admisiones: lista de instituciones con búsqueda y paginación, creación explícita idempotente de ficha, edición versionada y registro de contactos con clave de reintento. Acceso y auditoría son de plataforma. Se agregaron la migración aditiva `20261124000100`, modelos, servicio, rutas, pantalla y pruebas. No se ha migrado la base de uso. La implementación sigue incompleta: faltan tareas, casos, actividades, pasos verificables, panel, edición/supresión de contactos y conservación; no introducir contactos reales mientras falten controles de privacidad. Detalles en `docs/adr/0007-crm-instituciones.md`.

Verificación: lint de ambos proyectos; frontend 53 pruebas y build correctos. Suite backend completa: 170 pruebas correctas con MySQL local y base temporal descartable (`NODE_ENV=test node --test --test-concurrency=1 tests/**/*.test.js`), incluidas las pruebas de admisiones y del nuevo módulo. Navegador: `playwright test e2e/platform-crm.spec.js`, 2 pruebas correctas en escritorio y móvil, con base descartable. La primera corrida del módulo usó un esquema anterior porque la migración se editó durante esa ejecución; la repetición aislada con esquema definitivo pasó. Las primeras corridas de navegador fallaron por el consentimiento inicial de la cuenta temporal y se corrigió su preparación; la repetición pasó. No se ejecutaron todas las pruebas de navegador ni comparación visual de capturas.

## Sesión 2026-11-24 · Seguridad Express complementaria, avance parcial

Se revisó la presentación de 27 diapositivas y el estado actual. Se exige vencimiento, sujeto e identificador en JWT; el login de cuenta inexistente verifica un hash ficticio representativo; bcrypt no acepta costes menores a 10 fuera de test (valor inválido vuelve a 12). Lint en ambos proyectos, tres pruebas unitarias nuevas, 51 pruebas frontend y build pasaron. La matriz y sus pendientes están en `docs/seguridad/SEGURIDAD_EXPRESS_COMPLEMENTARIA.md`. MFA, validación de correo y política de contraseñas del encargo siguen pendientes. No se cambió el diseño ni se añadieron migraciones.

Suite completa backend: 166 pruebas correctas con MySQL local en base temporal creada y eliminada para esta corrida. Playwright `e2e/acceso.spec.js`: 3 pruebas correctas con otra base temporal eliminada y proveedores dobles; no se ejecutó toda la suite e2e.

## Sesión 2026-11-24 · Seguridad OWASP, avance parcial

Se añadieron bloqueos transaccionales a recuperación y activación, límite de 72 bytes UTF-8 para nuevas contraseñas y rechazo de propiedades heredadas como agentes. El scrypt largo no se migra automáticamente a bcrypt. La revisión, riesgos pendientes y resultados de auditoría están en `docs/seguridad/REVISION_OWASP_2025.md`. No se cambiaron estilos ni navegación. La revisión de las diez categorías no está terminada; Drive y OOXML requieren atención prioritaria.

Verificación: lint backend y frontend correctos; suite backend MySQL 162 pruebas correctas (incluye recuperación concurrente); frontend 51 pruebas y build correctos; Playwright `e2e/acceso.spec.js` 3 pruebas correctas en escritorio/móvil con servicios locales y base `_e2e`. No se ejecutó toda la suite e2e ni se probó Google real. La prueba de activación concurrente se agregó después de iniciar la suite completa y pasó en una ejecución separada de `tests/security.test.js` (9 pruebas).

**Antecedentes** — 2026-11-23. Logo «M con birrete» en la página; GSAP y microinteracciones; antes, logo oficial y requisitos del Proyecto Final FWD: bcrypt y JWT, gobernanza (Ley 8968) y rol auditor, 8 agentes de IA, APIs externas y n8n, catálogo de roles, configuración de despliegue, nueva identidad visual y documentos entregables.
**Última actualización** — 2026-11-23. Correcciones de la auditoría de salida a producción (rama `fix/auditoria-produccion`); antes, correcciones de la revisión independiente (rama `fix/revision-independiente`); antes, asignación de seguridad web (rama `feature/seguridad-web`); antes, correcciones de la auditoría técnica (rama `fix/auditoria`); antes, logo «M con birrete» en la página; GSAP y microinteracciones; antes, logo oficial y requisitos del Proyecto Final FWD: bcrypt y JWT, gobernanza (Ley 8968) y rol auditor, 8 agentes de IA, APIs externas y n8n, catálogo de roles, configuración de despliegue, nueva identidad visual y documentos entregables.

## Sesión 2026-11-23 (noche) · Auditoría de salida a producción
Rama `fix/auditoria-produccion` (sobre `fix/revision-independiente`). Decisiones en `docs/adr/0008-auditoria-produccion.md`.

| Hallazgo | Cambio | Prueba |
| --- | --- | --- |
| H-01 validador del tutor | `claimCheck.js`: contexto de cada número, negaciones contra la oración más parecida, «por ciento»; texto de la interfaz sin prometer corrección | `claimCheck.test.js` (los 4 casos de la auditoría y paráfrasis que no deben rechazarse) |
| H-02 baja pendiente | Baja en el servidor antes de responder; n8n solo avisa; `reconcilePendingDeletions` en la retención | `integrations.test.js` (webhook 200, webhook caído, pendiente conciliada) |
| H-03 sesión cerrada antes de tiempo | `PrivacidadDatos.jsx` distingue `completed` | `PrivacidadDatos.test.jsx` |
| H-04 recordatorios truncados | Cursor `after`/`limit`, `reminder_deliveries` (migración `20261123000300`), `POST /integrations/daily-reminders/deliveries`, preferencia `emailReminders`, workflow 02 con paginación y registro | `integrations.test.js` |
| H-05 copia incompleta | `exportMyData` con 19 secciones de aprendizaje y `scope` | `integrations.test.js` |
| H-06 IP falsa | `limiter({ key })` por correo y por cuenta | `coordination.test.js` |
| H-08 migraciones | Regla ampliar y luego contraer; sin `undo` en producción; `preDeployCommand` documentado | — |
| H-09 observabilidad | `requestLog` JSON, `utils/requestMetrics.js`, `GET /ops/metrics` | `observability.test.js` |
| H-10 Vercel | 120 s para el primer byte en guía y Plan de Producción | — |

Ejecutado el 2026-11-23: backend lint + 176/176, frontend lint + 58/58 + build, Playwright 38/38. Prueba de la auditoría: 4/4. Entregables regenerados (modelo de datos con 64 tablas).
Pendiente: H-07 (servicio sin suspensión y cola), H-11 (staging con TiDB y servicios reales), prueba de `TRUST_PROXY` en el despliegue, H-12 (inventario por campo y aprobación institucional), validación docente del tutor con el modelo real.

## Sesión 2026-11-23 (noche) · Correcciones de la revisión independiente
Rama `fix/revision-independiente` (sobre `feature/seguridad-web`). Decisiones en `docs/adr/0007-revision-independiente.md`.

| Hallazgo | Cambio | Prueba |
| --- | --- | --- |
| P1 OOXML | `utils/ooxml.js`: directorio central, partes obligatorias, rutas seguras, sin cifrado ni anidados, límites de entradas, tamaño y razón; usado en `fileSignature.js` y antes de `mammoth` | `ooxml.test.js` (válidos reales, ZIP renombrado, truncado, bomba de 30 MB, anidado, `..`, tamaño falsificado) |
| P2 fechas | `utils/dates.js` en esquemas, tipo de cambio, feriados y `clock.addDays` | `dates.test.js` |
| P2 Coach | `fitPlanToBudget` recorta el plan al presupuesto; la interfaz muestra el total | `agents.test.js` |
| P2 tareas de fondo | `runExclusive` con renovación del turno y cancelación; un turno por tarea | `coordination.test.js` (tarea lenta, turno perdido) |
| P2 despliegue | README «Despliegue: pendiente de verificar»; registro de aceptación en `docs/despliegue.md` §6 | — |
| P3 correo | `email_changes` (migración `20261123000200`), `emailChangeService.js`, `POST /auth/email/confirm`, página `/confirmar-correo`, avisos a la dirección anterior | `profile.test.js` (pendiente hasta confirmar, enlace reemplazado, usado, vencido, dirección tomada), `Perfil.test.jsx` |

Ejecutado el 2026-11-23: backend lint + 167/167, frontend lint + 56/56 + build, Playwright 38/38.
Pendiente: despliegue real con su registro de aceptación, pruebas con docentes y estudiantes, mejoras de experiencia (código del curso, inicio con tres acciones, recorrido guiado, explicación de recomendaciones), lector de pantalla y validación institucional de datos de menores.

## Sesión 2026-11-23 (tarde) · Asignación de seguridad: SQL, XSS, CSRF y CORS
Rama `feature/seguridad-web` (sobre `fix/auditoria`). Todo en `docs/seguridad/`.

| Paso | Cambio | Prueba o evidencia |
| --- | --- | --- |
| SQL | Búsqueda de Usuarios (`GET /users?q=`) con `Op.like` y comodines escapados; `consentSummary` sin fragmentos de SQL; interfaz con buscador | `webSecurity.test.js`, `e2e/seguridad.spec.js` |
| XSS | CSP estricta en `vercel.json` (también en `vite preview`); prueba de `Markdown` con etiquetas | `Markdown.test.jsx`, `frontend/scripts/verificar-csp.mjs`, `evidencias/csp.txt` |
| CSRF | Sin cambios de código (token por sesión, SameSite=Lax, Origin); pruebas nuevas | `webSecurity.test.js`, `evidencias/csrf-cors.txt` |
| CORS | `config/cors.js`: lista de orígenes, 403 `ORIGIN_NOT_ALLOWED`, métodos y encabezados limitados | `webSecurity.test.js` |
| Investigación | `investigacion-inyeccion-sql.md` con fuentes | — |
| Simulación | `backend/laboratorio/inyeccion-sql/` (`npm run lab:sqli`): solo 127.0.0.1, base `_lab`, datos efímeros; versión vulnerable solo ahí | Capturas 01–07 y `demostracion-inyeccion-sql.mp4` |
| Presentación | `Presentacion_Seguridad_MENTOR_AI.pptx` (23 diapositivas con notas del orador, estilo de la clase, IBM Plex) | Validada y revisada visualmente |

Ejecutado el 2026-11-23: backend 156/156 y lint, frontend lint + 54/54 + build, Playwright 38/38.

## Sesión 2026-11-23 (tarde) · Correcciones de la auditoría técnica
La auditoría externa (`Auditoria_tecnica_MENTOR_AI.pdf`) se atendió en la rama `fix/auditoria`. Decisiones en `docs/adr/0006-correcciones-auditoria.md`.

| Hallazgo | Cambio | Prueba |
| --- | --- | --- |
| M01 originales en disco temporal | `services/fileStore.js` (`STORAGE_DRIVER=local\|gcs`), materiales y avatares en Cloud Storage, `materials.content_sha256` (migración `20261123000100`), descarga con `X-Content-SHA256`; guía en `docs/despliegue.md` §2 | `storage.test.js`: original binario, borrado del disco y descarga con la misma huella |
| M02 migrador ausente en producción | `sequelize-cli` en `dependencies` | `NODE_ENV=production npm ci` en directorio limpio: `sequelize-cli --version` responde |
| M03 fila con archivo borrado | Carga en tres pasos; fila y auditoría en una transacción; la indexación fallida no borra | `storage.test.js`: bitácora caída → 0 filas y 0 objetos; indexación fallida → material descargable |
| M04 notas infladas | Máximo bloqueado con entregas calificadas (409), cambio auditado, bloqueo al calificar, tope de 100 % por entrega | `classroom.test.js` |
| M05 falsedad con cita real | Texto retenido hasta validar (`progress` en lugar de `delta`); `utils/claimCheck.js` compara números y términos por oración | `claimCheck.test.js`, `stream.test.js`, `useChatTutor.test.jsx`, `MensajeTutor.test.jsx` |
| M06 datos hacia la IA | `utils/personalData.js` oculta cédulas, teléfonos, correos y enlaces en tutor, entregas, cumplimiento y anuncios; aviso de privacidad 2026-11-23 con tabla por asistente | `agents.test.js` |
| M07 aceptación solo en la interfaz | `middlewares/consent.js`: escrituras con documentos pendientes → 403 `CONSENT_REQUIRED`; la interfaz reabre el diálogo | `governance.test.js`, `api.test.js` |
| M08 tokens no atómicos | Recuperación y activación con bloqueo y actualización condicionada | `security.test.js`: dos peticiones simultáneas, una gana |
| M10 `agent_runs` sin purga | `purgeOldAgentRuns` a los 90 días | `coordination.test.js` |
| M12 Node/jsdom | `engines` `^22.22.2 \|\| >=24.15.0`; Node 22.22.2 en Render y CI | — |
| M13 citas S0/S01 | IDs exactos; todo descartado → `no_evidence` (cuenta para la cuota) | `agents.test.js` |
| M14 401 distinto en SSE | `errorDeRespuesta` compartido; error de proxy → «El servicio no está disponible» | `api.test.js` |
| M16 objetivo táctil | `.enlace-tactil` (24 px) en acceso y recuperación; logo móvil a 38 px (≥ 160 px de ancho) | `e2e/accesibilidad.spec.js` con axe-core en 390, 768 y 1280 |
| M18 residuos en el ZIP | `scripts/empaquetar.sh` (solo archivos versionados) | — |
| M19 teardown ruidoso | `stream.test.js` cierra solo lo que abrió | — |

Documentación: portadas con grupo 67, Rossman Rivera y Erian Fallas, profesor Steven Ledezma; sin la nota de «Actualizar campo». Mockups (92) regenerados, modelo de datos (62 tablas, 579 columnas, 123 FK), plan de producción (Cloud Storage, P-11) y riesgos R29–R32.

Ejecutado el 2026-11-23 con Node 22.23.4 y MySQL 8.0: backend 149/149, frontend lint + 53/53 + build, Playwright 36/36, capturas 10/10.

Pendiente: M09 (OOXML), M11 (paginación de recordatorios), M15 (sinónimos y números en la búsqueda local), M17 (`uuid` de Sequelize), restauración conjunta con acta, lectores de pantalla, pruebas con usuarios y validación con la institución.

## Sesión 2026-11-23 · Logo «M con birrete»
- La cabecera usa la opción 1: la «M» con birrete oficial ocupa el lugar de la M de «MENTOR» (sin órbita ni estrella). Archivos en `frontend/public/marca/logo-horizontal-*.svg`; las cuatro opciones y la nota de cómo se rellenaron los huecos de la órbita están en `docs/marca/m-birrete/`.
- Alto del logo: 44 px (50 px en la portada, 36 px en móvil).
- Ejecutado: lint limpio, 50/50 pruebas de frontend, build correcto y captura de `/login` en tema claro y oscuro. No se volvieron a correr las e2e.
- Documentación actualizada: 46 mockups en escritorio y 46 en móvil regenerados (`npx playwright test -c playwright.capturas.config.js`, 10/10), láminas de marca, paleta con el naranja botón `#C2410C`, libro de marca, anteproyecto, modelo de datos y plan de producción en Word y PDF (portada con el logo nuevo y fila del cronograma del 23/11).

## Sesión 2026-11-20 · GSAP, microinteracciones y accesibilidad

| Cambio | Dónde | Cómo se comprobó |
| --- | --- | --- |
| GSAP es el motor de `Animaciones.jsx` (Revelar, Contador, AnilloPuntaje, TarjetaInteractiva) con la misma API: React pinta el estado final y GSAP anima «desde»; con movimiento reducido no hay animación | `utils/gsap.js`, `Componentes/Animaciones.jsx`, `hooks/useMovimiento.js` | `tests/Animaciones.test.jsx` (4 pruebas) |
| Revelar usa solo opacidad (no `visibility`) para que el contenido siga alcanzable con el teclado; opción `inmediato` para respuestas a una acción | `Animaciones.jsx`, `Asistentes.jsx` | Playwright 24/24 (detectó y se corrigió un resultado oculto) |
| Se quitó el CSS que competía con GSAP (`.revelar`, transform de `.tarjeta-enlace`, transición del anillo); la tarjeta sube también con el foco | `styles.css` | Revisión y Vitest |
| Rejilla de la portada cargada con `React.lazy` solo cuando entra en pantalla; chunk `vendor-gsap` | `Portada.jsx`, `RejillaRasgos.jsx`, `vite.config.js` | Medición con el build |
| Anunciador global (`aria-live`) para guardados, resultados, cambios de sección y retroalimentación de quizzes y práctica; el foco pasa al botón «Siguiente» | `Anunciador.jsx`, `Estados.jsx`, `OpcionesQuiz.jsx`, `JugarQuiz.jsx`, `PracticaDiaria.jsx`, `EstudianteCurso.jsx`, `Pendientes.jsx` | Vitest y Playwright |
| Esqueletos de carga con forma de contenido y textos concretos; botones con `aria-busy` y «Guardando…»; aviso de éxito con ✓; fila nueva o guardada resaltada; panel de sección con entrada suave; racha que «salta» al subir | `Estados.jsx`, `Asistentes.jsx`, `AdminUsuarios.jsx`, `CursoCalificaciones.jsx`, `EstudianteTarea.jsx`, `styles.css` | Vitest y Playwright |
| Accesibilidad: naranja de botones `#c2410c` (5,2:1 con blanco); efectos de hover también con `:focus-visible`; animaciones infinitas limitadas a una entrada o 3 ciclos; `.boton-texto` de 24 × 24 px como mínimo | `styles.css` | Revisión |

### Peso del JavaScript inicial
- Carga inicial de `index.html` (entrada + precargas): antes **297,1 kB (95,5 kB gzip)**, después **296,2 kB (95,1 kB gzip)**.
- Todo lo que descarga `/login` al abrir: antes **310,2 kB (100,9 kB gzip)**, después **309,3 kB (100,6 kB gzip)**. GSAP no se descarga hasta que la rejilla de la portada entra en pantalla.
- `vendor-gsap`: 115,3 kB (45,7 kB gzip), solo en las páginas que lo usan.

### Resultados
- Frontend: `npm run lint` sin errores; `npm test` **50 de 50**; `npm run build` compila; `npm run test:e2e` **24 de 24**.
- Backend: `npm run lint` sin errores; `npm test` **139 de 139** (sin cambios en el backend).

### Pendiente
- Probar con NVDA o VoiceOver los anuncios del anunciador global (se revisaron en el árbol de accesibilidad, no con un lector real).
- Revisar en un navegador real la vista 390 × 844 y 1280 × 900 en modo oscuro y alto contraste.

## Sesión 2026-11-20 · CRM de admisiones y mejoras obligatorias

Encargo contrastado con `PROMPT_CODEX_CRM_Y_MEJORAS_MENTOR_AI.md` y texto del taller original. Implementación local; guía, contratos, supuestos, matriz de requisitos y backlog en [CRM.md](CRM.md). No se publicaron cambios, enviaron mensajes reales ni cargaron registros de evaluación en bases compartidas.

| Cambio | Archivos relevantes | Evidencia |
| --- | --- | --- |
| Convocatorias por curso, fichas mínimas, solicitudes independientes y nueve etapas | `models/Crm.js`, migraciones `20261122000100`/`20261122000200`, `crmSchemas`, `crmService`, `crmAccessService` | Permisos cruzados, correspondencia prospecto/solicitud, duplicados, versiones concurrentes, requisitos/retrocesos y fechas futuras |
| Ficha, historial, tablero/lista, filtros, atención, responsables y seguimientos | `Pages/Crm*`, `Componentes/Crm/*`, `crmRoutes`, `crmController` | Integración, componentes y navegador escritorio/móvil; historial y listas paginados, sin búsqueda personal persistida en la dirección |
| Embudo histórico y cohorte madura | `crmMetricsService`, snapshots de configuración/procedencia, ADR 0006 | Prueba 120/26; ventanas completas, cero/última etapa, cortes y configuración histórica; cerrar convocatoria no cambia la versión métrica |
| Matrícula atómica | `crmConversionService`, `enrollmentMutationService`, `userService`, `courseService` | Nueva/invitada/compatible/inhabilitada/otra institución/rol, vinculación, reintegro, doble petición simultánea y rollback con fallo de evento |
| Redactor de admisiones y revisión humana | `agents/admissionsAgent`, registro/runner, `crmDraftService`, `crmContextService` | Contexto sin contactos, JSON validado, sin clave/caído/inválido, edición/aprobación/contexto obsoleto, cuota simultánea. Solo doble de proveedor |
| Consentimientos, derechos y conservación | `crmPrivacyService`, `governanceService`, retención por leases, casos de verificación | Copia/corrección/supresión sin cuenta, exportación propia y anonimización de cuenta vinculada, cierre independiente y excepción de conservación |
| Privacidad efectiva y costos | `personalData`, compliance checker, `agentRunner`, `usageService`, `costService` | Payload enmascarado antes del proveedor; límites persona/institución con reservas y orden institución→usuario; tutor excluido de cuota de asistentes; tarifas por modelo y desconocidos nulos |
| Formularios e invitaciones | `useEnvio`, `useDatos`, `Campo`, `AdminUsuarios`, `EnlaceInvitacion` | Bloqueo sincrónico de dobles clics, cancelación/respuestas obsoletas, errores ligados al control, enlaces vencidos/renovación explícita, texto preservado ante conflicto |
| Accesibilidad | `styles.css`, diálogos nativos, lista/columna móvil | 12 estados medidos por dispositivo: botón mínimo 5,178:1, campo 3,929:1, texto seleccionado 8,584:1, indicador 4,792:1, foco 5,660:1; teclado, retorno de foco y reflujo a 360px/200 % |
| Regresión de práctica diaria | `streakService`, `gamification.test` | La segunda lectura tras bloquear matrícula ahora es una lectura actual; REPEATABLE READ conservaba una ausencia inicial en aperturas simultáneas. No cambió la fórmula de notas ni bonos |
| Documentación y fuentes generadas | `CRM.md`, contratos, ADR, agentes, APIs, inventario/riesgos, `docs/datos`, `docs/mockups` | Modelo desde esquema aislado: **70 tablas, 689 columnas, 148 FKs**. Capturas inspeccionadas, SVG/PNG de CRM y general generados |

### Validación real de la sesión

- Entorno: Windows, Node **24.14.0**, MySQL local **8.0**, Vite 7, Chromium de Playwright. No se cambió el stack.
- Backend: `npm run lint` sin errores; `npm test` **159/159**. Incluye **18 pruebas CRM** y una prueba de migraciones que crea/elimina una base descartable, verifica esquema sin contenido, preserva un registro previo y ejecuta down/up. Repetición final focalizada: **18/18** CRM.
- Frontend: `npm run lint` sin errores; `npm test` **51/51**; `npm run build` compila.
- Navegador: `npm run test:e2e` **28/28** en escritorio/móvil, con backend/MySQL reales aislados y proveedores falsos. Subconjunto CRM tras la mejora de conservación de texto en conflictos: **4/4**; lint, 51 pruebas de componentes y compilación repetidos con éxito.
- Escenario CRM40: **40** solicitudes con distribución actual **6/5/5/5/5/4/4/3/3**; agenda→asiste **24/29 = 82,7586 %**, brecha frente a meta de prueba 75 % **−7,7586 pp**, **3 matrículas nuevas**. Reloj simulado, todas las escrituras por la API, limpieza al terminar; no es dataset entregado para producción.
- Bases separadas de `mentor`; limpieza de registros de integración y navegador al terminar. El catálogo `roles` y `SequelizeMeta` se preservan. La prueba de migraciones elimina exclusivamente su base recién creada.
- MySQL local `mentor`: se aplicaron las dos migraciones aditivas, **8 tablas CRM y 0 filas CRM**. API reiniciada y `/api/v1/health` confirmó conexión. Frontend local devuelve HTTP 200 en `127.0.0.1:5173`.
- IA, SMTP, Hacienda, feriados y nube se prueban con dobles; **ningún proveedor real de pago o correo real fue usado**. IA local sigue sin configurar. Configuración/conectividad se distinguen en Consumo.
- Advertencias observadas: jsdom informa `scrollTo` no implementado en pruebas existentes; una conexión cancelada produjo aviso de express-rate-limit por IP no disponible, sin fallar la prueba. No se ocultan como pruebas fallidas ni se confunden con conectividad de servicios reales.

### Pendiente comprobado

- Word/PDF de `docs/entregables`: fuentes actualizadas, **binarios sin regenerar**. No hay Python instalado (`py -0p`), LibreOffice ni cargador de dependencias de documentos accesible para el renderer. Alcance exacto y pasos de render/inspección en `entregables/ACTUALIZACION_CRM.md`.
- Evaluación manual con NVDA/VoiceOver y auditoría integral de accesibilidad; no se afirma conformidad integral WCAG ni cumplimiento legal certificado.
- Verificación con proveedor IA real y MySQL 8.4, activación de integraciones, revisión institucional de políticas/plazos, respaldos/exportaciones y tarifas; no forman parte de las llamadas automáticas de prueba.
- Formulario público, campañas/gastos/atribución, bonus social, WhatsApp, publicación y automatizaciones externas/programas multicurso permanecen en el backlog opcional descrito en `CRM.md`.

El acceso de plataforma se mantiene operativo sin acceso automático al CRM personal. Para usar Admisiones, crear una institución e invitar a su administración mediante el flujo habitual. No se crearon cuentas ficticias ni contenido académico en desarrollo.

## Sesión 2026-11-20 · Requisitos FWD y entregables

| Cambio | Dónde | Cómo se comprobó |
| --- | --- | --- |
| Contraseñas con bcrypt (12 rondas, rehash de scrypt), sesión JWT HS256 en cookie httpOnly revocable, recuperación de contraseña por correo (PR #1) | `utils/security.js`, `utils/jwt.js`, `authService`, `passwordResetService`, `RecuperarClave.jsx`, `RestablecerClave.jsx` | `security.test.js` |
| Gobernanza: consentimientos versionados, copia de datos, baja con anonimización y aviso, rol auditor de solo lectura, páginas de privacidad y términos (PR #2) | `consentService`, `governanceService`, `Privacidad.jsx`, `Terminos.jsx`, `PrivacidadDatos.jsx`, `Gobernanza.jsx` | `governance.test.js`, Playwright |
| 8 agentes de IA con permisos por rol, salida validada, cuota diaria y bitácora `agent_runs` (PR #3) | `services/agents/`, `Asistentes.jsx`, `docs/agentes-ia.md` | `agents.test.js` con proveedor simulado |
| APIs externas (tipo de cambio de Hacienda, feriados de Nager.Date) y endpoints para 3 workflows de n8n (PR #4) | `services/external/`, `integrationService`, `n8n/*.json` | `integrations.test.js` con respuestas simuladas |
| Configuración de despliegue: Render (Virginia), Vercel con reescritura `/api`, TiDB Cloud con TLS (PR #5) | `render.yaml`, `frontend/vercel.json`, `docs/despliegue.md` | Revisión; **no desplegado todavía** |
| Catálogo `roles` con FK desde `users.role` (PR #6) | migración `20261121000500` | Migraciones up/down/up; suite completa |
| Set de íconos propios y primer logotipo (PR #8; el logotipo lo reemplaza el logo oficial) | `Logo.jsx`, `Iconos.jsx`, `public/` | Vitest y Playwright |
| Logo oficial (entregado por la estudiante en SVG, sin redibujar): «M» con birrete, órbita y estrella; versiones horizontal y vertical, claro y oscuro; favicon e ícono de app. Colores de la interfaz alineados: `#181B3E`, `#3452E1`, `#C5EF6A` (y `#6F86FF` para la órbita en fondo oscuro) | `Logo.jsx`, `public/marca/`, `favicon.png`, `icono-192.png`, `apple-touch-icon.png`, `icono-512.png`, `docs/marca/oficial/`, libro de marca | Vitest 46/46, Playwright 24/24, capturas en escritorio y móvil |
| Modelo de datos (ER general y 6 por módulo, diccionario), mockups de 46 pantallas en escritorio y móvil, libro de marca, anteproyecto, plan de producción en Word y PDF | `docs/datos/`, `docs/mockups/`, `docs/marca/`, `docs/produccion/`, `docs/entregables/`, `frontend/capturas/` | PDF renderizados y revisados página por página |

### Resultados
- Backend: `npm run lint` sin errores; `npm test` **139 de 139**.
- Frontend: `npm run lint` sin errores; `npm test` **46 de 46**; `npm run build` compila.
- Navegador: `npm run test:e2e` **24 de 24**; capturas de mockups 10 de 10.
- Todo lo anterior usa dobles para la IA, Hacienda y Nager.Date: **ninguna integración se probó todavía contra el servicio real.**

### Pendiente
- Desplegar (TiDB, Render, Vercel, n8n), confirmar las URLs y tomar las capturas de las pruebas posteriores para el Plan de Producción.
- Verificar en vivo el formato de la API de Hacienda y la importación de los tres workflows en n8n.
- Crear desde la aplicación las cuentas de prueba por rol para el profesor (no se versionan).
- Completar grupo y profesor en las portadas de los documentos.

## Sesión 2026-11-20 · Personalización

| Cambio | Dónde | Cómo se comprobó |
| --- | --- | --- |
| Migración `20261120000100`: `user_preferences`, `topic_reviews`, `topic_review_logs`, `study_plans`, `study_plan_items` | `database/migrations`, `models/Personalization.js` | Pruebas sobre base nueva; aplicada en desarrollo |
| Preferencias en la cuenta (tema, tamaño de texto, alto contraste, menos movimiento, espaciado de lectura, subrayar enlaces, zona horaria, metas) | `preferenceService.js`, `GET/PATCH /me/preferences`, `Configuracion.jsx`, `services/preferencias.js` | `personalization.test.js`, `Preferencias.test.jsx`, capturas en Chrome |
| Tema oscuro y alto contraste: los colores fijos de `styles.css` pasaron a variables; el texto escala con `%` | `styles.css` | Capturas claro, oscuro, alto contraste y móvil (sin desborde horizontal) |
| Repaso espaciado FSRS-4.5 por tema: se programa en la transacción del envío; autoevaluación solo cuando toca | `utils/spacedRepetition.js`, `reviewService.js`, `assessmentService.js` | `personalizationUnits.test.js` (valores calculados), `personalization.test.js` (reloj simulado) |
| Plan de estudio determinista (`planner-1`): prioriza brechas, respeta prerrequisitos, no supera los minutos y avisa lo que no cabe | `utils/studyPlanner.js`, `studyPlanService.js`, `EstudiantePlan.jsx` (ruta `/estudiante/plan`) | Pruebas unitarias e integración; plan creado en Chrome |
| Práctica diaria de 5, 10 o 15 preguntas (el mínimo de la racha sigue en 5) | `streakService.js` | Suite completa sin cambios en `gamification.test.js` |
| ADR 0005, gobernanza (R21 a R23) y `docs/07` (rutas reales del plan) | `docs/` | Revisión |
| Perfil: foto (validada por contenido, servida con `nosniff` y solo dentro de la institución), nombres, apellidos, teléfono, presentación, cambio de correo y de contraseña con la contraseña actual (mismo bloqueo que el inicio de sesión; cierra las demás sesiones). Migración `20261120000200` | `profileService.js`, `profileRoutes.js`, `EditorPerfil.jsx`, `Avatar.jsx` | `profile.test.js`, `Perfil.test.jsx`, captura en Chrome |
| Reintegrar estudiantes retirados: botón en Matrículas que reactiva la misma matrícula (conserva el historial); auditoría `enrollment.reinstated`; con la cuenta deshabilitada se explica por qué no se puede | `courseService.enrollStudent`, `CursoMatriculas.jsx` | `enrollment.test.js`, `Matriculas.test.jsx` |
| Correcciones encontradas al verificar: `cleanDatabase` vaciaba `SequelizeMeta` en Windows (nombre en minúsculas); el arranque e2e no corría en Windows (`npx` y `import()` de ruta); el aviso «Calificaciones guardadas» se borraba al recargar | `tests/helpers.js`, `e2e/support/start-backend.mjs`, `CursoCalificaciones.jsx` | La suite completa ahora corre en Windows |

### Resultados
- Backend: `npm run lint` sin errores; `npm test` **113 de 113**.
- Frontend: `npm run lint` sin errores; `npm test` **46 de 46**; `npm run build` compila.
- Navegador: `npm run test:e2e` **16 de 16** (con `E2E_CHROME_PATH` y la base vacía `mentor_ai_e2e`).

### Pendiente
- Probar el modo oscuro y el alto contraste con NVDA/VoiceOver y medir contraste con una herramienta (se revisó a ojo en capturas).
- Las preguntas no tienen dificultad ni los quizzes tema: la práctica no se adapta por dificultad y los repasos solo nacen de evaluaciones.
- Ajustar los parámetros de FSRS con `topic_review_logs` cuando haya datos reales.
- El naranja de los botones principales (`#f0591a`) tiene 3,3:1 con texto blanco en el tema normal; solo el alto contraste lo corrige. Decidir si se oscurece para todos.

## Sesión 2026-11-19 · Aula, quizzes, racha y nota

| Cambio | Dónde | Cómo se comprobó |
| --- | --- | --- |
| Migración `20261119000100`: pesos de nota, trabajo en clase, quizzes, partidas, práctica diaria, racha y eventos de bono | `database/migrations`, `models/Gamification.js` | Pruebas sobre base nueva |
| Quiz con tiempo medido por el servidor, clave protegida, bono de 0,1 una vez por quiz y tabla de posiciones | `quickQuizService.js` | `gamification.test.js` (reloj simulado) y Playwright |
| Práctica diaria de 5 preguntas, racha que avanza, se pone en riesgo y se reinicia; +0,09 por día | `streakService.js`, `utils/clock.js` | Prueba de cuatro días simulados y Playwright |
| Nota de 0 a 10: evaluaciones, tareas y trabajo en clase con pesos; bono con tope; reparte el peso de lo no calificado | `gradeService.js`, `classWorkService.js` | Prueba con valores exactos (8,05) y Playwright (8,19) |
| Personas sin correos para el alumno, calendario semanal, pendientes / por revisar y perfil | `workspaceService.js` | `gamification.test.js` |
| Barra lateral con clases, pestañas tipo aula, calendario, pendientes y configuración | `Layout.jsx`, `BarraLateral.jsx`, `EstudianteCurso.jsx`, `EncabezadoCurso.jsx`, `Pages/*` | Capturas de escritorio y móvil |
| Juego con figuras y colores, cuenta regresiva, puntos animados, confeti y llama de racha (todo se apaga con «menos movimiento») | `JugarQuiz.jsx`, `PracticaDiaria.jsx`, `OpcionesQuiz.jsx`, `TarjetaRacha.jsx`, `styles.css` | `Juego.test.jsx` y Playwright |
| ADR 0004 y gobernanza (R18 a R20) | `docs/` | Revisión |

### Resultados
- Backend: `npm run lint` sin errores; `npm test` **89 de 89**.
- Frontend: `npm run lint` sin errores; `npm test` **34 de 34**; `npm run build` compila.
- Navegador: `npm run test:e2e` **16 de 16** (escritorio y móvil).

### Pendiente
- Que la institución confirme la escala (0 a 10) y los valores del bono, que se pueden cambiar por curso.
- Clases archivadas en la barra lateral, notificaciones por correo y comentarios privados en tareas (vistos en la referencia de aula, no incluidos todavía).

## Sesión 2026-11-17 · Pulido de interfaz y accesibilidad

| Cambio | Dónde | Cómo se comprobó |
| --- | --- | --- |
| Ícono propio (`favicon.svg`), descripción, `theme-color` y aviso `noscript` | `frontend/public`, `frontend/index.html` | Compilación |
| Ilustraciones SVG propias por tema (libro, calendario, tarea, gráfica, chat, búsqueda), con flotación suave que respeta «menos movimiento» | `Componentes/Ilustracion.jsx`, `EstadoVacio.jsx`, `Portada.jsx` | Capturas en navegador |
| Página «no encontrada» dentro del diseño (antes redirigía en silencio al inicio) | `Pages/NoEncontrada.jsx`, `Rutas.jsx` | Vitest y Playwright |
| Límite de errores: si una página falla o no se descarga tras publicar otra versión, aparece un aviso con «Recargar» en vez de una pantalla en blanco | `Componentes/LimiteErrores.jsx`, `App.jsx`, `Layout.jsx` | Vitest (error común y descarga fallida) |
| Título de pestaña por sección y foco al contenido al cambiar de página; enlace «Saltar al contenido» | `utils/titulos.js`, `Layout.jsx`, `Portada.jsx` | Vitest y Playwright |
| `actions/checkout`, `setup-node` y `upload-artifact` en v5 (Node 24) | `.github/workflows/ci.yml` | Corrida de GitHub Actions |

### Resultados
- Frontend: `npm run lint` sin errores; `npm test` **31 de 31**; `npm run build` compila.
- Navegador: `npm run test:e2e` **12 de 12** (escritorio y móvil).
- Backend sin cambios en esta sesión (80 de 80 en la corrida anterior de CI).

## Sesión 2026-11-16 · Las 15 mejoras de la revisión

| # | Mejora | Dónde | Cómo se comprobó |
| --- | --- | --- | --- |
| 1 | `<` y `>` del texto de fuentes, preguntas e historial se neutralizan (`asData`); la pregunta va en `<pregunta>` | `tutorService.js` | Prueba con documento hostil que intenta cerrar su fuente y fingir la pregunta |
| 2 | `TRUST_PROXY` configurable (rechaza `true`) | `config/proxy.js`, `app.js` | Prueba unitaria y prueba con dos IP distintas detrás del proxy |
| 3 | Primeros bytes del archivo (PDF, ZIP de Office, PNG, JPEG, texto UTF-8 sin NUL) | `utils/fileSignature.js`, `courseBoardService.js` | Prueba con cuatro archivos renombrados (422, no quedan en disco) y prueba en navegador |
| 4 | El historial que recibe el modelo va sin marcas `[S#]` | `tutorService.js` | Prueba de historial |
| 5 | «Entrar» se activa con un temporizador al instante exacto de apertura, inicio y fin | `hooks/useEstadoClase.js`, `utils/clases.js` | Pruebas con reloj simulado y prueba en navegador (ventana que se abre a los 6 s) |
| 6 | Números escritos con letras como palabras vacías (también tras quitar el plural) | `utils/textChunks.js` | Prueba de términos |
| 7 | Comentario SSE `: ping` cada `SSE_PING_MS`; los errores rápidos siguen como JSON | `knowledgeController.js` | Prueba de streaming con pings y prueba del cliente que los ignora |
| 8 | Caché por id de versión; se piden metadatos y el texto solo de lo que falta | `retrievalService.js`, `knowledgeService.js` | Prueba: tres preguntas leen el texto de MySQL una sola vez |
| 9 | Una lectura del corpus por curso y ronda para confirmar importaciones y limpiezas | `vertexRagClient.js`, `knowledgeService.js` | Prueba: tres importaciones confirmadas con una sola lectura |
| 10 | Turno de tareas en MySQL (`job_leases`) y límites compartidos (`RATE_LIMIT_STORE=mysql`); liberación del turno al apagar | `coordination.js`, `rateLimitStore.js`, `backgroundJobs.js`, `server.js` | Pruebas de turno entre dos instancias y de límite compartido entre dos apps |
| 11 | Retención: texto de versiones sin citas (30 días), consumo resumido por mes (90), chats sin actividad (365) | `retentionService.js`, migración `20261116000500` | Prueba que respeta la versión citada y la vigente |
| 12 | El borrador deja de ser región viva; un aviso único anuncia «Respuesta lista con N fuentes» | `TutorCurso.jsx`, `useChatTutor.js` | Prueba del hook y prueba en navegador. **Pendiente: NVDA y VoiceOver reales** |
| 13 | Pruebas Playwright en `frontend/e2e` (escritorio y móvil) y GitHub Actions con MySQL 8.4 | `frontend/e2e`, `.github/workflows/ci.yml` | 11 de 11 en local |
| 14 | `/health` informa tutor, modo de búsqueda y Google Cloud sin datos sensibles | `healthController.js` | Prueba de flujo |
| 15 | Pruebas de `CargaArchivo` (rechazos, una petición, reintento) y `CursoFuentes` | `frontend/tests` | 5 pruebas nuevas |

### Resultados (Node 22, MySQL 8.0.46)
- Backend: `npm run lint` sin errores; `npm test` **80 de 80**.
- Frontend: `npm run lint` sin errores; `npm test` **27 de 27**; `npm run build` compila.
- Navegador: `npm run test:e2e` **11 de 11** (escritorio 1280 px y Pixel 7).
- Migraciones: base nueva sin filas de contenido; las migraciones nuevas se revierten y se vuelven a aplicar.
- MySQL 8.4: confirmado por GitHub Actions (servidor 8.4.13): backend **80 de 80**.

## Sesión 2026-11-16 · Optimización de rendimiento

### Cambios realizados

- `utils/textChunks.js` conserva rangos exactos del original y solapamiento entre fragmentos. Corrige la pérdida del final del pasaje cuando hay varias líneas en blanco, reconoce siglas cortas y exige que el pasaje remoto completo exista en el texto guardado. La normalización mantiene las posiciones de Unicode.
- `retrievalService.js` reutiliza fragmentos y conjuntos de términos en una caché acotada a 128 textos y 4.000.000 de caracteres. La autorización se consulta en MySQL en cada pregunta. En modo Vertex se leen primero metadatos y después el texto de las versiones recuperadas.
- `homeService.js` calcula avance mediante agregados, filtra la asistencia por estudiante y usa columnas explícitas y resultados planos. `courseBoardService.js` aplica el mismo criterio a anuncios y materiales. `analyticsService.js` agrupa respuestas y dominio antes de unirlos a los temas.
- La migración `20261116000400-optimize-read-indexes.js` añade índices en `class_sessions(course_id, status, starts_at)`, `assessment_attempts(assessment_id, status, student_id)`, `attempt_answers(question_id, is_correct)` y `ai_threads(user_id, course_id, id)`. Permite reanudar una aplicación parcial y revertirla conservando los índices que necesitan las claves foráneas. Se mantienen los índices previos de progreso y consumo.
- `app.js` negocia compresión HTTP con `compression`. El filtro omite `text/event-stream` para que los eventos lleguen de inmediato.
- `useChatTutor.js` mantiene el borrador fuera del historial, agrupa deltas cada 32 ms y cancela las cargas al salir. `TutorCurso.jsx` y `MensajeTutor.jsx` evitan renderizar mensajes anteriores durante el streaming. El lector SSE libera sus recursos ante cancelaciones y errores, y admite UTF-8 y CRLF entre paquetes.
- `useAhora.js` detiene los relojes al ocultar la pestaña. La ventana de acceso a las clases se revisa cada 15 segundos y al volver a la pestaña. La cuenta regresiva conserva su actualización por segundo. `ShapeGrid.jsx` atiende cambios de movimiento reducido durante la sesión.
- `Rutas.jsx` difiere 26 de las 27 páginas. El formulario de ingreso está en la entrada principal. `vite.config.js` separa React, Motion y React Spring en archivos con hash de contenido.

### Mediciones

| Comprobación | Versión recibida | Versión optimizada |
| --- | --- | --- |
| Búsqueda local con 100 documentos, mediana de 15 ejecuciones tras preparar la caché | 62,85 ms | 1,74 ms |
| JavaScript inicial completo, con dependencias estáticas | 283,15 kB | 282,50 kB |
| JavaScript inicial completo con gzip | 90,59 kB | 90,71 kB |

Los documentos de la medición son sintéticos, de unos 17.000 caracteres cada uno. El tiempo medido corresponde a la selección en memoria de fragmentos. El tiempo completo de una pregunta incluye además MySQL, red y generación. La mejora de empaquetado permite reutilizar las dependencias entre versiones. El tamaño gzip inicial aumenta 125 bytes.

### Validación de esta sesión

- Node.js 24.22.1 y MySQL 8.0.46 en una instancia aislada de pruebas.
- `npm run lint` pasa en `backend/` y `frontend/`.
- `npm test` en `backend/` pasa con **68 pruebas**. Incluyen los casos anteriores, rangos exactos, siglas, coincidencias parciales rechazadas, citas completas, avance por estudiante, compresión JSON y SSE sin compresión.
- `npm test` en `frontend/` pasa con **17 pruebas**. Incluyen citas, dominio, historial estable durante los deltas, cancelación, nueva conversación, UTF-8, cierre del lector SSE y reloj al volver a la pestaña.
- `npm run build` en `frontend/` pasa.
- Tras cambiar el texto de la página de ingreso y recompilar, los archivos de React, Motion y React Spring conservaron sus hashes. El cambio temporal se revirtió antes de empaquetar.
- Las migraciones se aplican sobre una base nueva y dejan **35 tablas de aplicación y cero filas de contenido**. La nueva migración se revierte y reaplica. Ejecutar su `up` dos veces mantiene un solo índice de cada nombre.
- Recorrido con Chromium Headless en 1280 × 900 y 390 × 844. Se comprobaron acceso, carga diferida de animaciones, pregunta sobre IA, tres citas desplegables con teclado, apertura del pasaje completo, detener la generación, nueva conversación, cambio de curso, aviso sin evidencia y ruta de activación. Se registraron dos cancelaciones en el generador de prueba y cero errores JavaScript. La vista móvil se mantiene dentro del ancho disponible.
- El recorrido usa el backend y MySQL reales con un generador de pruebas. Las pruebas de Vertex y Drive usan dobles. La llamada a Google Cloud, Drive y al proveedor con credenciales reales, junto con MySQL 8.4, sigue pendiente.

## Versión recibida · Tutor con fuentes, RAG Engine, Drive, streaming y consumo

### Entrega 1 · Tutor y aula
- `utils/textChunks.js`: fragmenta sin perder texto (párrafos largos por oraciones, con posiciones exactas) y exige un mínimo de coincidencias. Sin evidencia hay aviso `NO_EVIDENCE`, cero citas y ninguna llamada al modelo.
- «Dame una pista» y «Explica diferente» envían `intent`: la búsqueda usa la pregunta anterior del mismo hilo.
- La respuesta del proveedor se valida con Zod (`AI_INVALID_FORMAT`, 502). Las citas se contrastan con los fragmentos entregados; sin ninguna válida, aviso `NO_VALID_CITATIONS` en vez de la respuesta.
- `TutorCurso.jsx` + `hooks/useChatTutor.js`: el chat se monta con `key={courseId}`, «Nueva conversación» queda en estado explícito (`null`) y cada turno se cancela o descarta si cambia el hilo o el curso.
- `ClasesEnVivo.jsx` y `EstudianteInicio.jsx` calculan la ventana de 15 minutos con un reloj local (`utils/clases.js`, `hooks/useAhora.js`). El servidor sigue validando.
- `assessmentService.submitAttempt` bloquea la evaluación y rechaza un intento pendiente si ya está cerrada (`ASSESSMENT_CLOSED`); cerrar espera a la entrega en curso.

### Entrega 2 · RAG Engine de extremo a extremo
- Migración `20261116000200`: `course_rag_corpora` (un corpus por curso), `knowledge_sources`, `source_versions` (texto extraído, URI de Cloud Storage, archivo del corpus, operación), `ai_message_sources` y topes por institución.
- `knowledgeService.js`: lecciones publicadas, materiales PDF/DOCX/TXT (incluidos los existentes con «Indexar ahora») y Drive. Cada versión: objeto privado `mentor-ai/i{inst}/c{curso}/s{fuente}/v{versión}.txt` → `ragFiles.import` → se confirma el archivo en el corpus (`fileStatus`) antes de marcarla lista. Una sola versión activa; la anterior pasa a limpieza.
- `retrievalService.js`: autoriza en MySQL, llama a `retrieveContexts` solo con los `ragFileIds` activos, descarta resultados de origen desconocido o retirado y verifica el pasaje dentro de la versión publicada. Sin fuentes autorizadas no se consulta Google. `RAG_UNAVAILABLE` (falla) es distinto de `NO_EVIDENCE` (sin coincidencias).
- Cita protegida `GET /tutor/messages/:id/citations/:n` y página `CitaTutor.jsx`: pasaje, título, página o sección, versión y aviso si hay una más nueva. La URI interna nunca sale del servidor.
- Retiro inmediato (docente, borrador, borrado). El historial marca «fuente retirada» y el modelo no recibe esos turnos. Al borrar una lección se reconcilian el archivo local, el objeto privado y el archivo del corpus, con reintentos y solo sobre recursos administrados.
- Pantalla docente `CursoFuentes.jsx`: estado, motivo, reintento, retiro, versiones y uso en respuestas.

### Entrega 3 · Drive, chat y consumo
- Migración `20261116000300`: carpetas habilitadas por la institución, vínculo por curso con sincronización reanudable y `ai_usage_events`.
- `driveSyncService.js`: recorre todas las páginas, exporta Google Docs a texto, descarga PDF/DOCX/TXT, no reindexa lo que no cambió, reanuda desde la página guardada sin declarar borrados, retira lo que salió de la carpeta y desactiva todo si se pierde el acceso (404). Solo lectura.
- `aiProvider.streamWithProvider` con el SDK oficial de Anthropic; SSE en `POST /tutor/threads/:id/messages/stream`; cancelación al salir o con «Detener». Un flujo interrumpido no se guarda. OpenAI conserva su ruta JSON.
- `usageService.js`: reserva atómica con bloqueo de fila (institución y luego usuario). Límite por persona (`RATE_LIMITED`) y por institución (`INSTITUTION_QUOTA`), ambos 429. Tope de documentos (`DOCUMENT_LIMIT`). Registro de modelo, latencia y tokens sin contenido. Pantalla `AdminConsumo.jsx` (sin costos: no hay tarifas verificadas).
- Tareas periódicas (`backgroundJobs.js`): revisión de importaciones, limpieza remota, reconciliación de archivos y sincronización de Drive opcional.

### Mejoras de interfaz
| Biblioteca | Archivo | Resultado observado en el navegador |
| --- | --- | --- |
| Motion (`motion/react`, `LazyMotion` + `m`) | `Componentes/MensajeTutor.jsx` | Primera cita visible; «Ver 2 fuentes más» con `aria-expanded` y `aria-controls`; se abre con Enter. Las citas aparecen al llegar la respuesta validada; el texto en curso usa el mismo formato que el final |
| React Bits · Shape Grid (JS + CSS desde el repositorio oficial) | `Componentes/Portada.jsx`, `Componentes/ShapeGrid.jsx` | Se carga aparte; el formulario acepta escritura de inmediato; capa `aria-hidden` sin eventos de puntero; 0 cuadros de animación después de la entrada y con la pestaña oculta; estática con movimiento reducido |
| Aceternity UI · File Upload (adaptado) + `react-dropzone` | `Componentes/CargaArchivo.jsx`, `Componentes/Materiales.jsx` | Arrastrar o elegir; nombre y tamaño; «Cambiar archivo»; rechazo de más de 10 MB; doble clic produce 1 petición; error del servidor visible y «Reintentar subida»; estado de indexación cuando la API lo informa |
| React Spring (`useSpring`, `animated.div`) | `Componentes/MedidorDominio.jsx` | Texto 67 % desde el inicio y barra que llega a 67 %; inmediata con movimiento reducido; se quitaron el contador y la transición CSS de la barra |

JavaScript inicial: **353,08 kB (105,37 kB gzip) antes → 283,15 kB (90,59 kB gzip) después**, gracias a la carga de páginas por ruta y a `LazyMotion`.

### Pruebas ejecutadas (2026-11-16, Node 22.23, MySQL 8.0.46)
Todas con **dobles** (Google Cloud en memoria y generador de prueba); ninguna con servicios reales.
- `backend: npm test` → **59 de 59**: las 28 anteriores, 7 del tutor y el cierre (`tutor.test.js`), 11 de RAG (`rag.test.js`: dos cursos y dos instituciones con plazos distintos y sinónimos, citas protegidas, versión usada visible para el docente, sin respaldo sin generador, falla de Google distinta, reimportación idempotente, retiro con limpieza fallida y reintento, PDF con y sin texto, DOCX, borrado de lección, permisos de carga), 6 de Drive (`drive.test.js`) y 7 de streaming y consumo (`stream.test.js`: SSE, cancelación, cuota concurrente 3 de 6, tope institucional 429, registro sin contenido).
- `backend: npm run lint`, `frontend: npm run lint` → sin errores.
- `frontend: npm test` → 10 de 10 (Vitest + jsdom: medidor 0,72 → 72 %, 0 → 0 %, null → n/a, movimiento reducido, límites; citas con 3, 1 y 0 fuentes, texto en curso y fuente retirada).
- `frontend: npm run build` → compila.
- Migraciones: base nueva → 35 tablas y **0 filas**; revertir las tres migraciones nuevas y volver a aplicarlas funciona.
- Navegador (Chrome headless, escritorio 1280 px y móvil 390 px, teclado y movimiento reducido), modo local, con un doble local del API de Anthropic con streaming: recorridos de las entregas 1, 2 y 3 y de las cuatro mejoras sin errores de consola (solo los 401 esperados antes de iniciar sesión).

### Comprobaciones pendientes con servicios reales
- **MySQL 8.4:** no se pudo descargar en el entorno (Docker Hub y repo.mysql.com bloqueados). Comprobación: `npm run db:migrate` y `npm test` contra 8.4.
- **Google Cloud (modo vertex):** con un proyecto de prueba en `europe-west4`: crear un corpus, importar un TXT, comprobar `fileStatus.state = ACTIVE`, recuperar con `retrieveContexts` filtrando por `ragFileIds`, confirmar que `sourceUri` coincide con `gs://…` y calibrar `RAG_VECTOR_DISTANCE_THRESHOLD`. Verificar que `roles/aiplatform.user` alcanza para `ragCorpora.*` y `ragFiles.*`.
- **Drive real:** compartir una carpeta con la cuenta de servicio, exportar un Google Doc y comprobar ADC con alcance `drive.readonly` (suplantación de cuenta de servicio).
- **Proveedor real:** streaming con una clave de Anthropic y el modelo vigente; uso real de tokens.
- **Interfaz con datos reales en modo vertex** (solo se probó en modo local).
- `npm audit` (backend, producción): 2 avisos moderados heredados de `sequelize` (`uuid`). Frontend: 0.
- No existe `CONTEXTO_CHAT_MENTOR_AI.md` en el ZIP recibido; el historial se contrastó con este archivo y con el código.
- React Bits Background Studio y el registro de Aceternity no fueron accesibles desde el entorno: los parámetros de Shape Grid se ajustaron a mano y File Upload se adaptó a partir de su estructura publicada.

## Checklist
- [x] Estructura React `Componentes / Pages / Rutas / App.jsx / main.jsx / index.html`
- [x] Backend Node/Express en capas
- [x] Conexión Sequelize a MySQL y migraciones de esquema
- [x] MySQL sin datos precargados ni usuarios demo
- [x] Provisionamiento seguro de primer administrador (`npm run admin:create`)
- [x] Auth + roles + aislamiento institucional
- [x] Cursos, módulos, temas, lecciones, matrículas y evaluaciones
- [x] Tutor IA real con errores explícitos sin configuración (ver "Sin verificar")
- [x] Progreso y recomendaciones con evidencia
- [x] Tests, lint, build, documentación
- [x] Aula: clases en vivo con asistencia, video en lecciones, materiales, anuncios, preguntas por lección, tareas con nota, inicio del estudiante
- [x] Tutor con fuentes: RAG Engine (Google Cloud) o búsqueda local, citas protegidas, Drive, streaming, cuota y consumo
- [x] Planificador de estudio (`study_plans`), repaso espaciado y preferencias de accesibilidad
- [ ] Borradores de preguntas generados por IA con aprobación docente
- [ ] Restablecimiento de contraseña, MFA, notificaciones por correo, entrega de tareas con archivo

## Decisiones (2026-11-10)
- **Correo único en toda la plataforma** (no por institución) para iniciar sesión sin elegir institución.
- **Cuentas por invitación:** quien administra crea la cuenta y recibe un enlace de un solo uso (72 h); la persona define su contraseña. No hay envío de correo todavía.
- **Sesión** con cookie httpOnly + token CSRF en cabecera `x-csrf-token`; se guarda solo el hash del token. Bloqueo de 15 min tras 5 intentos fallidos.
- **Contraseñas** con scrypt (módulo `crypto` de Node), sin dependencias extra.
- **Validación** con zod en `src/validators/schemas.js`.
- `topics` y `lessons` guardan `course_id` para validar el acceso por curso en cada consulta.
- **Evaluaciones:** las preguntas solo se editan en borrador; al publicar quedan bloqueadas. La clave se muestra al estudiante cuando agota sus intentos o la evaluación se cierra.
- **Dominio:** fórmula `baseline-1` de `docs/08` en `src/utils/mastery.js`; se recalcula dentro de la misma transacción del envío.
- **Tutor:** recuperación por coincidencia de palabras sobre lecciones publicadas (sin embeddings); el modelo debe responder JSON y las citas se validan contra las fuentes enviadas. Límite diario por usuario (`AI_DAILY_LIMIT_PER_USER`).
- El administrador de plataforma no accede a contenido académico.

## Aula de clases (2026-11-13)
Migración `20261113000100-create-classroom.js`: columna `lessons.video_url` y tablas `class_sessions`, `session_attendance`, `announcements`, `materials`, `lesson_comments`, `assignments`, `assignment_submissions`.

Endpoints nuevos (`src/routes/classroomRoutes.js`):
- Clases: `GET/POST /courses/:id/sessions`, `PATCH/DELETE /sessions/:id`, `POST /sessions/:id/join`, `GET /sessions/:id/attendance`.
- Anuncios: `GET/POST /courses/:id/announcements`, `DELETE /announcements/:id`.
- Materiales: `GET/POST /courses/:id/materials`, `POST /courses/:id/materials/upload`, `GET /materials/:id/download`, `DELETE /materials/:id`.
- Preguntas: `GET/POST /lessons/:id/comments`, `DELETE /comments/:id`.
- Tareas: `GET/POST /courses/:id/assignments`, `GET/PATCH/DELETE /assignments/:id`, `POST /assignments/:id/submission`, `PATCH /submissions/:id/grade`.
- Inicio del estudiante: `GET /me/home`.

Decisiones:
- La videollamada ocurre en Meet/Zoom/Teams; MENTOR guarda el enlace, lo entrega al pulsar "Entrar" (desde 15 min antes) y ahí registra la asistencia. El listado para estudiantes no incluye el enlace.
- Video de lección solo de YouTube o Vimeo; el backend calcula la dirección para incrustar (`src/utils/links.js`).
- Archivos en `backend/storage/uploads` (fuera de Git), nombre aleatorio, máximo 10 MB, tipos: pdf, docx, pptx, xlsx, png, jpg, txt. La descarga pasa por un endpoint que valida el acceso al curso.
- Todos los enlaces guardados deben ser `https://`.
- Una entrega se puede corregir hasta que el docente la califica.
- Al borrar una lección se borran los registros de sus materiales, pero el archivo queda en disco (pendiente de limpieza).

## Rediseño (2026-11-13)
- Sistema de color con un papel por color: azul para estructura, naranja solo para la acción principal, lima para avance y completado, tinta oscura para texto y bloques destacados.
- Tipografías instaladas con el proyecto (ya no dependen de internet): Bricolage Grotesque en títulos y Figtree en texto (`@fontsource-variable/*`, importadas en `src/main.jsx`).
- Inicio del estudiante: la próxima clase es el bloque principal, con cuenta regresiva y botón para entrar.
- Curso del estudiante: las lecciones se muestran como una ruta numerada que se llena con el avance (`Componentes/RutaLecciones.jsx`).
- Páginas del docente: los formularios de creación se abren bajo un botón (`Componentes/Desplegable.jsx`) y se muestran solos cuando la lista está vacía; primero se ve el contenido.
- Menos tarjetas idénticas y menos animaciones automáticas; se conservan las que responden a una acción.

## Estilo y animaciones (2026-11-10)
- Rediseño visual: navegación superior, azul intenso con botones naranja tipo píldora, tarjetas redondeadas y banners; tipografía Poppins desde Google Fonts (con fuente del sistema como respaldo).
- Animaciones sin librerías: `src/hooks/useMovimiento.js` y `src/Componentes/Animaciones.jsx` (aparición al hacer scroll, contadores, anillo de puntaje, tarjetas que se inclinan con el cursor) y `Portada.jsx` (fichas flotantes que siguen al cursor).
- Todas se desactivan con `prefers-reduced-motion`.
- Se usó como referencia de estilo un sitio externo; no se copiaron su marca, imágenes ni textos.

## Archivos principales
- Migraciones: `backend/database/migrations/2026111000010x..0400`.
- Modelos: `backend/src/models/*` (asociaciones en `index.js`).
- Servicios: `auth`, `user`, `institution`, `access`, `course`, `content`, `assessment`, `mastery`, `analytics`, `tutor`, `aiProvider`, `audit`.
- Rutas: `authRoutes`, `adminRoutes`, `courseRoutes`, `learningRoutes`.
- Frontend: 23 páginas en `src/Pages`, componentes en `src/Componentes`, sesión en `src/context`, hooks en `src/hooks`.

## Pruebas ejecutadas (2026-11-13)
- `backend: npm test` → 28 de 28 (las 20 anteriores + 8 del aula: video, clases y asistencia, anuncios, subida y descarga de archivos, comentarios, tareas y notas, inicio del estudiante, aislamiento).
- Lint de backend y frontend sin errores; el frontend compila.
- Recorrido del aula en navegador con docente y estudiante sin errores de consola.
- Sin verificar: reproducción real del video (el entorno de prueba no tiene internet) y apertura de una reunión real de Meet/Zoom.

## Pruebas ejecutadas (2026-11-10, MySQL 8.0.46, Node 22)
- `backend: npm run db:migrate` sobre base vacía → 21 tablas, 0 filas de contenido.
- `backend: npm test` → 20 de 20 pruebas pasan (5 unitarias de dominio, 15 de integración: sesión, CSRF, invitaciones, permisos, aislamiento entre instituciones, clave oculta, corrección, idempotencia, intentos, analítica, tutor sin configurar, citas, auditoría, bloqueo).
- `backend: npm run lint` y `frontend: npm run lint` → sin errores.
- `frontend: npm run build` → compila.
- Recorrido completo en navegador (plataforma → institución → docente → estudiante → analítica) sin errores de consola.

## Sin verificar
- **Llamada real al proveedor de IA:** no se probó con una clave real. Se probó el error `AI_NOT_CONFIGURED`, la selección de fuentes y la validación de citas con la llamada externa sustituida dentro de la prueba.
- Ocultamiento de la contraseña al escribirla en `admin:create` en una terminal de Windows.
- MySQL 8.4 (se probó en 8.0).
- `npm audit` reporta 2 avisos moderados heredados de `sequelize` (dependencia `uuid`).

## Próximo paso
1. Ejecutar las comprobaciones pendientes con servicios reales (arriba).
2. Borradores de preguntas con IA revisados por el docente (Fase 4).
3. Política de retención y borrado de conversaciones; OCR para PDF escaneados; restablecimiento de contraseña y envío de invitaciones por correo.
