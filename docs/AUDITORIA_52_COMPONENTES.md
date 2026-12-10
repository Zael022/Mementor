# Auditoría inicial (fase 0): 52 componentes de MENTOR IA

- **Fecha:** 9 de diciembre de 2026.
- **Rama auditada:** `despliegue-nube`, commit `8fcc723` («feat: agregar paneles por rol y centro de notificaciones»).
- **Rama de trabajo local:** `auditoria-52`. Todavía no se ha subido ni se ha cambiado código.
- **Fuente de los requisitos:** el paquete `MENTOR_IA_Contexto_y_Prompt_Maestro` (documentos 01 a 05 y referencias).

## 1. Arquitectura real (lo que condiciona el plan)

| Tema | Lo que hay en el código | Consecuencia para el paquete |
|---|---|---|
| Frontend | React 19 + Vite, solo JSX, CSS propio (`styles.css` e `InterfazCompacta.css`), React Router 7. Ya están instalados `motion` (v14, sucesor de Framer Motion), `gsap` y `@react-spring/web`. | No hace falta TypeScript, Tailwind ni shadcn. Las animaciones con `layoutId`, `LayoutGroup` y `AnimatePresence` se hacen con `motion/react`, que ya está instalado. Los ejemplos `.tsx` se adaptan a JSX. |
| Estructura | `src/Componentes`, `src/Pages` y `src/Rutas` son obligatorias (CLAUDE.md). | Los componentes nuevos van en `src/Componentes`. |
| Autenticación | Es propia: bcrypt, cookie httpOnly con JWT de sesión, CSRF y bloqueo tras 5 intentos (`authService.js`). **No se usa Supabase Auth.** | El login con partículas se engancha a la respuesta `401` real de `/auth/login`, sin cambiar el flujo. |
| Autorización | Está en el backend: `requireRole`, `getCourseAccess`, aislamiento por institución y auditoría en `AuditLog`. | **Las políticas RLS no son el mecanismo de este proyecto.** Supabase solo da PostgreSQL y Storage, y únicamente los usa la API de Render: la Data API está apagada y RLS niega todo. Los «RLS» del paquete se cumplen con validación en el backend más pruebas de API directas. |
| Base de datos | Hay 48 migraciones Sequelize. MySQL es el motor de referencia y PostgreSQL (Supabase) la nube; el CI prueba los dos. | Toda migración nueva debe funcionar en los dos motores y tener `down`. |
| Archivos | Supabase Storage tiene un bucket privado y las descargas pasan por la API; la biblioteca usa enlaces firmados de un solo uso. | Sirve de base para el componente 11 (descargas autorizadas). |
| Clases en vivo | `ClassSession` guarda `meetingUrl` (enlace externo de Meet, Zoom u otro), `recordingUrl` y asistencia. **No hay video dentro de la app.** | Los componentes 14, 16, 17, 18 y 19 necesitan un proveedor de medios (ver §4). |
| IA | Hay 8 agentes en `agentRegistry.js`: tutor, generador de preguntas, retroalimentación, analista de curso, cumplimiento, anuncios, coach y resumen de lección. El tutor usa RAG por curso con citas verificadas, DeepSeek como modelo, cuotas por institución y bitácora `AgentRun`. | Los componentes de IA nuevos (39 a 42, 46 a 48) se agregan como agentes del mismo registro, con sus guardas, cuotas y bitácora. |
| Pruebas | El backend tiene unas 400 pruebas con `node:test` en MySQL y PostgreSQL. El frontend tiene 58 archivos de Vitest. E2E con Playwright más axe. | En `despliegue-nube`, **la prueba de Playwright ya falla** desde el commit `29aaa4f` (es anterior a este trabajo). |

## 2. Conflictos con el paquete que hay que decidir

1. **Centro de notificaciones (exclusión explícita).** El commit `8fcc723` de hoy agregó `Pages/Notificaciones.jsx`, `NotificacionesContext.jsx`, `EnlaceNotificaciones.jsx` (campana en la cabecera) y una ruta de lectura en el backend. El paquete dice que no se implemente un centro nuevo, pero también que no se borre lo existente. Hay que decidir: ¿se conserva tal cual, se oculta con un flag o se revierte?
2. **«Datos ficticios solo en entornos aislados».** Hoy solo existe la base de producción (Supabase) y las bases efímeras del CI. Para el componente 22 (semillas de tres instituciones y seis roles) hace falta **un entorno de pruebas separado**, por ejemplo un segundo proyecto de Supabase con un servicio de Render de pruebas. Sin ese entorno, las semillas solo pueden correr en local y en el CI.
3. **Regla de CLAUDE.md: «No se precargan cursos».** Ya hay dos excepciones aprobadas (`DEMO_MODE` y las cuentas de revisión). Las semillas del 22 serían una tercera, limitada a `NODE_ENV=test` o `DEMO_MODE` y con una protección contra producción.
4. **Rama de entrega.** `despliegue-nube` publica a producción en cuanto recibe un cambio. Propongo una rama por fase (`feature/fase-1-navegacion`, …) con PR hacia `develop`, y de ahí a `main` y `despliegue-nube`. La alternativa es PR directo a `despliegue-nube`, siempre revisando antes de unir.

## 3. Matriz de brechas

Leyenda: **E** existe · **P** parcial (se reutiliza y amplía) · **A** ausente · **B** bloqueado por una decisión de proveedor, costo o entorno.

| Nº | Componente | Estado | Qué hay hoy (dónde) | Qué falta |
|---:|---|:---:|---|---|
| 01 | Sidebar híbrida | P | `BarraLateral.jsx`: grupos por rol (Principal, Gestión, Recursos, IA) y lista de clases | Diseño en dos barras, navegación contextual y submenús |
| 02 | Indicador de hover | A | Fondo CSS por enlace (`.barra-lateral a:hover`) | Indicador compartido que se desliza |
| 03 | Indicador activo | P | `NavLink` con `.active` en cada enlace | Indicador compartido independiente, ligado a la ruta |
| 04 | Navegación anidada | A | Grupos planos y lista de clases | Submenús animados, chevrons y líneas de jerarquía |
| 05 | Ocultamiento completo | P | `barra-reducida` (modo compacto) en `Layout.jsx`, sin guardar la preferencia | Ocultar del todo, invertir la animación, `inert` y preferencia por usuario |
| 06 | Login con partículas | A | `Login.jsx` con error genérico | Capa Canvas que reacciona solo a un `401` real |
| 07 | Buscador expandible | A | — | Lupa que se expande (spring y blur) |
| 08 | Barra de acciones | P | `BuscadorCurso.jsx` (búsqueda dentro de un curso, con atajo de teclado) y `courseSearchService`; búsqueda del catálogo | Buscador global con acciones por rol y resultados remotos autorizados |
| 09 | Selector de permisos | A | `CourseTeacher` sin rol; `Material` sin permisos | Owner, Editor, Commenter y Viewer por material (migración) |
| 10 | Permisos de comentarios | P | `LessonComment`; moderación de foros (ocultar y reportar) | Comentarios en materiales y restricciones por publicación, grupo y estudiante |
| 11 | Acceso y descarga | P | `GET /materials/:id/download` con control de matrícula; enlaces firmados en la biblioteca | Aplicar la regla «Viewer siempre lee y descarga», revocación y pruebas |
| 12 | Dropdown con morphing | A | `Desplegable.jsx` es un acordeón, no un menú | Componente nuevo reutilizable |
| 13 | Cabecera y doble barra | P | Cabecera con logo, perfil, rol e institución | Atrás y adelante reales, barra de iconos y barra contextual |
| 14 | Espacio de videollamada | B | Enlace externo (`meetingUrl`) | Proveedor de medios dentro de la app |
| 15 | Apuntes de reunión | A | — | Se puede hacer **sin proveedor**: notas privadas por sesión de clase |
| 16 | Grabación automática | B | `recordingUrl` que el docente pega a mano | Proveedor, consentimiento y almacenamiento |
| 17 | Subtítulos IA en vivo | B | — | Proveedor de voz en streaming |
| 18 | Transcripción IA | B | — | Proveedor de voz a texto (podría procesar grabaciones subidas) |
| 19 | Resumen IA de reunión | B | — | Depende del 18 |
| 20 | Historial de reuniones | P | Lista de sesiones, grabación publicada y asistencia (`CursoClases`) | Biblioteca de reuniones con notas y estados |
| 21 | Herramientas IA en teléfono | A | `Asistentes.jsx` con tarjetas verticales | Fila de iconos solo en teléfono |
| 22 | Datos de prueba por rol | P | `DEMO_MODE` (una cuenta por rol y un curso de ejemplo), cuentas de revisión y ayudantes de prueba | Semillas de varias instituciones con casos cruzados y reinicio protegido |
| 23 | Tutorial interactivo | P | `RecorridoGuiado.jsx` y `BotonRecorrido.jsx` (en páginas de estudiante) | Primer ingreso del aprendiz, con estado y versión guardados en el servidor |
| 24 | Diagnóstico adaptativo | P | Diagnóstico por curso (J5a) con preguntas del docente | Diagnóstico generado por IA según intereses, con «No lo sé» y pausa |
| 25 | Ruta personalizada | P | `/me/recommendations`, plan de estudio y recomendaciones del catálogo (J4) | Ruta editable del aprendiz basada en el diagnóstico |
| 26 | Espacio del estudiante | E | Inicio, cursos, pendientes, plan, progreso, actividad y calendario | Integrarlo en la nueva navegación |
| 27 | Panel de institución | P | Usuarios, cursos, consumo, dedicación, alertas y `PanelPrincipal` (nuevo) | Periodos, grupos, importación CSV y políticas |
| 28 | Centro de auditoría | P | Bitácora, gobernanza y alertas para el auditor | Hallazgos e informes propios y alcance explícito |
| 29 | Panel de plataforma | P | Instituciones, catálogo y CRM | Cuentas globales y soporte |
| 30 | Feature flags | A | — | Tabla, servicio, pantalla e historial |
| 31 | Salud del sistema | P | `/health` y `/ops/metrics` | Pantalla con varios servicios y estado «desconocido» |
| 32 | Navegación por rol | E | `GENERAL[rol]` en `BarraLateral` y `RutaProtegida` | Adaptarla a la nueva distribución |
| 33 | Bitácora de actividad | P | `AuditLog` (solo agregar) y `AdminAuditoria` | Línea de tiempo con filtros y resultado |
| 34 | Uso y recursos de IA | E | `AdminConsumo`, límites por institución, `AgentRun` y `usageService` | Vista global de plataforma |
| 35 | Informes y exportación | P | CSV de asistencia y dedicación; exportación de datos personales | Centro de informes y protección contra fórmulas en CSV |
| 36 | Soporte e incidentes | A | Solo alertas de convivencia | Tickets con responsable y estado |
| 37 | Analítica académica | P | `CursoAnalitica`, agente analista y dedicación | Vista institucional agregada |
| 38 | Espacio del docente | E | Cursos, contenidos, tareas, evaluaciones, calificaciones y asistencia | Integrarlo en la nueva navegación |
| 39 | Generador de exámenes IA | P | Agente `question_generator` | Examen completo como borrador |
| 40 | Planificador de lecciones IA | A | — | Agente nuevo |
| 41 | Generador de materiales IA | P | Resumen de lección y adaptaciones (J5b) | Guías y ejercicios como borrador |
| 42 | Rúbricas y retroalimentación IA | P | Agente `feedback_assistant` | Rúbricas (modelo nuevo) |
| 43 | Asistencia | E | `attendanceService` y `CursoAsistencia` con CSV | — |
| 44 | Calificaciones | E | `gradeService`, política de notas y trabajo en clase | Rúbricas (con el 42) |
| 45 | Espacio del aprendiz | P | `AprendizInicio`, catálogo, pagos y foros | Notas, metas, rutas y biblioteca personal |
| 46 | Flashcards IA | A | — | Modelo, agente y repaso (puede reutilizar `TopicReview` y su repaso espaciado) |
| 47 | Base de conocimiento personal (RAG) | A | RAG solo por curso (`knowledgeService`) | RAG privado por usuario |
| 48 | Generador de proyectos IA | A | — | Agente nuevo |
| 49 | Pomodoro | A | — | Temporizador y sesiones |
| 50 | Metas y logros | P | Racha y rango de avance (estudiantes) | Metas del aprendiz |
| 51 | Scrollbar adaptativa | P | `scrollbar-color` básico en `InterfazCompacta.css` | Grosor dinámico y ocultamiento automático |
| 52 | Barra de progreso animada | P | `RangoAvance.jsx` y `EstudiantePlan.jsx` con `role=progressbar` | Componente compartido animado |

**Resumen:** 6 existen, 25 están parciales, 14 faltan y 5 están bloqueados por un proveedor de medios (14, 16, 17, 18 y 19). Además, 2 dependen de otros: el 19 depende del 18 y el 20 de las notas.

## 4. Decisiones de proveedor y costo (componentes 14 a 20)

Hoy las clases son enlaces externos. Para grabar, subtitular y transcribir dentro de la app hace falta un servicio de video. Opciones sin compromiso:

- **LiveKit Cloud o Daily:** salas WebRTC con grabación en el servidor y pistas por participante, que permiten identificar al hablante. Tienen costo por minuto.
- **Jitsi alojado por ustedes:** gratis en licencia, pero requiere un servidor propio. Render gratuito no sirve.
- **Seguir con enlaces externos:** solo se pueden hacer el 15 (apuntes por sesión), el 20 (historial) y una transcripción del archivo de grabación que suba el docente (18 y 19, con un servicio de voz a texto que cobra por minuto).

Todo esto requiere además consentimiento y retención para menores. Sin una decisión, estas fases quedan como «bloqueado», sin simularlas.

## 5. Componentes parecidos que se reutilizan (no se duplican)

| Nuevo | Se construye sobre |
|---|---|
| 01–05, 13, 32 (navegación) | `Layout.jsx`, `BarraLateral.jsx`, `NavegacionInferior.jsx`, `Avatar.jsx`, `Logo.jsx` y `CambiarPerfil.jsx` |
| 08 (acciones) | `BuscadorCurso.jsx` y `courseSearchService` (motor de búsqueda); `utils/busqueda.js` |
| 12 (dropdown) | Reemplaza menús sueltos; `Desplegable.jsx` (acordeón de formularios) **se conserva**, porque es otra cosa |
| 23 (tutorial) | `RecorridoGuiado.jsx` y `BotonRecorrido.jsx` (se amplían para el aprendiz) |
| 24–25 | `diagnosticService` (J5a), `/me/recommendations`, `studyPlanService` y recomendaciones J4 |
| 42 y 44 | `feedback_assistant`, `gradeService` y `CursoCalificaciones` |
| 46 | `TopicReview` (repaso espaciado) y `PracticaDiaria` |
| 50 | `streakService` y `progressRankService` |
| 52 | `RangoAvance.jsx` (se unifica con la barra nueva) |
| 10 | Moderación de foros (`forumService`: ocultar y reportar) |

## 6. Plan por fases (cada fase con su rama, PR y pruebas)

| Fase | Componentes | Contenido | Pruebas de salida |
|---|---|---|---|
| 1 | 51, 52, 12, 01–05, 13, 32 | Scrollbar y barra de progreso; dropdown con morphing; doble barra con indicadores, submenús y ocultamiento; cabecera con historial real | Vitest de componentes, Playwright en 360, 390, 768 y 1280 px, axe y movimiento reducido |
| 2 | 06, 07–08, 21 | Login con partículas, buscador global con acciones y resultados autorizados (endpoint nuevo `/search` que reutiliza los servicios por curso), IA en teléfono | Login válido, inválido, error de red y bloqueo; aislamiento A/B en la búsqueda |
| 3 | 22, 09–11, 33 | Semillas protegidas; permisos por material (migración más servicio), comentarios en materiales y su gestión; bitácora | Pruebas de API: Viewer descarga pero no comenta; Editor sin delegación; aislamiento entre instituciones |
| 4 | 30, 31, 35, 36, 27–29, 37, 49, 50, 45 | Flags, salud, informes con CSV seguro, soporte, paneles por rol, Pomodoro, metas y espacio del aprendiz | Permisos por rol y exportaciones |
| 5 | 23–25, 39–42, 46–48 | Tutorial del aprendiz, diagnóstico por intereses, ruta, agentes nuevos, flashcards y RAG personal | Guardas de IA, cuotas y modelo simulado en pruebas |
| 6 | 15, 20 (y 14, 16–19 si se aprueba un proveedor) | Apuntes por sesión e historial; lo demás según el proveedor elegido | Notas privadas entre dos usuarios y consentimiento |
| 7 | — | Regresión completa, responsive y documentación | Todas las suites |

Cada fase deja migraciones con `down`, pruebas en MySQL y PostgreSQL, y la actualización de `ESTADO_DESARROLLO_PARA_CLAUDE.md`. Nada se despliega sin autorización.

## 7. Fase 1 implementada (rama `feature/fase-1-navegacion`)

| Nº | Qué quedó | Dónde |
|---|---|---|
| 01, 13 | Barra estrecha de módulos (64 px) + barra contextual (248 px) según módulo y rol; cuenta y plegado abajo; cabecera con plegar, **Atrás/Adelante reales** (índice de `history.state` de React Router, sin pila inventada), logo y notificaciones intactas | `Layout.jsx`, `RielModulos.jsx`, `BarraLateral.jsx`, `BotonesHistorial.jsx`, `Navegacion.css` |
| 02, 03 | Dos indicadores compartidos e independientes con `layoutId` y resorte 380/32/0,8: el de puntero/foco se desliza y se desvanece al salir; el activo sigue a la ruta real | `Indicadores.jsx` |
| 04 | Cada clase es un submenú con sus secciones reales (pestañas del docente, `?seccion=` del alumnado), chevron que gira, línea de jerarquía y altura animada; en el teléfono cada módulo es una sección plegable | `BarraLateral.jsx` |
| 05 | Tres estados por persona (`localStorage` con el id de usuario): completa, compacta (solo iconos con nombre al pasar y menú flotante) y oculta (ancho 0, `inert`, sin foco); 350 ms reversibles; el botón para recuperar siempre visible; en el teléfono sigue el cajón con velo | `useNavegacionUI.js`, `Layout.jsx` |
| 12 | `GrupoMenus`: un solo contenedor flotante que cambia posición, ancho, alto y radio entre menús del mismo grupo (resorte 300/30/1); teclado completo, Escape, clic fuera, límites de la ventana y medida del contenido real | `MenuDesplegableAnimado.jsx`, usado en el menú de cuenta y en los módulos compactos |
| 32 | El mapa de navegación por rol vive en un solo archivo; una prueba lee `Rutas.jsx` y falla si un rol recibe un enlace que el enrutador le negaría | `utils/navegacion.js`, `tests/NavegacionRoles.test.js` |
| 51 | Barra nativa sin flechas: 4 px en reposo, 8 px al pasar o arrastrar, más visible mientras se desplaza; nunca se oculta; alto contraste y colores forzados; sin salto de ancho en escritorio | `Desplazamiento.css`, `utils/desplazamiento.js` |
| 52 | `BarraProgreso`: llena desde el valor que se ve (cancela la animación anterior), porcentaje sincronizado, destello de una pasada al subir, resplandor solo la primera vez que llega a 100 %, modo indeterminado con texto, ARIA con el valor real y movimiento reducido | `BarraProgreso.jsx`; usado en `RangoAvance`, Mi plan y el curso del aprendiz |

Sin cambios de backend ni migraciones. El centro de notificaciones y la navegación inferior del teléfono se conservaron tal cual. El buscador global de la cabecera queda para la fase 2 (07–08).

## 8. Fase 2 implementada (rama `feature/fase-2-busqueda-login`)

| Nº | Qué quedó | Dónde |
|---|---|---|
| 06 | Capa Canvas sobre el formulario de acceso: solo con un `401 UNAUTHENTICATED` real se borra la contraseña, se enfoca el campo y caen tantas partículas como caracteres tenía (máx. 24) con gravedad, rebote y choque contra los campos; nunca lee el texto de la clave. Con `429`, `503` o errores de red la contraseña se conserva y no hay animación; con movimiento reducido solo se borra | `ParticulasContrasena.jsx`, `Login.jsx` |
| 07 | Lupa circular de 44 px en la cabecera que se expande (resorte 300/30 y desenfoque 12 px) a una caja de búsqueda; `Ctrl/⌘+K`; Escape devuelve el foco a la lupa; un solo anillo de foco | `BuscadorGlobal.jsx`, `BuscadorGlobal.css` |
| 08 | Combobox con acciones por rol y resultados remotos de `GET /api/v1/search` (cursos e ítems de los cursos que la persona ya puede ver; el estudiante solo ve lo publicado de sus matrículas; aislamiento por institución; 1–100 caracteres; límite 90/min). Sin la búsqueda dentro del curso duplicada: `BuscadorCurso` sigue igual | `globalSearchService.js`, `searchController.js`, `searchRoutes.js`, `utils/enlacesCurso.js` |
| 21 | Solo en teléfono (≤560 px): fila de iconos de las herramientas de IA disponibles para el rol, a la izquierda de un título que cambia con la herramienta activa o señalada; indicador animado con `layoutId`. En tableta y escritorio no se dibuja | `HerramientasTelefono.jsx`, `Asistentes.jsx`, `Asistente.jsx` |

Sin migraciones. El endpoint nuevo solo lee lo que los servicios existentes ya autorizan.

## 9. Fase 3 implementada (rama `feature/fase-3-permisos-materiales`)

Migración `20261209000100-permisos-de-materiales` (con `down` probado en PostgreSQL y en MySQL 8): columna `materials.comment_policy` y tablas `material_permissions` y `material_comments`.

| Nº | Qué quedó | Dónde |
|---|---|---|
| 09 | Rol efectivo por material: **Dueño** (quien lo subió y la dirección), **Editor** (docentes del curso por defecto), **Comentarista** (estudiantado por defecto) y **Lector**. Solo se guardan excepciones por persona, y solo para miembros del curso; un estudiante nunca puede ser editor. **Sin delegación**: el editor ve los permisos pero no los cambia. Ventana «Permisos» en cada material | `materialAccessService.js`, `MaterialPermisos.jsx` |
| 10 | Comentarios en materiales con respuestas de un nivel, filtro de datos personales, insultos y enlaces sospechosos (el mismo de los foros), y política por material: todo el curso, solo personas autorizadas o cerrados. El dueño y los editores moderan (ocultar sin borrar y borrar), con registro en la bitácora | `materialAccessService.js`, `MaterialPermisos.jsx` |
| 11 | «El lector siempre lee y descarga»: la descarga sigue exigiendo solo acceso al curso; revocar devuelve a la persona a su rol por defecto, nunca por debajo de lector. Un docente limitado a lector no puede editar ni quitar el material | `courseBoardService.js` |
| 22 | `npm run semillas` crea tres instituciones ficticias (A y B con el mismo código de curso; C vacía) con todos los roles, estudiante sin matrícula, lección en borrador y materiales con los tres modos de comentarios y permisos explícitos. Protección: solo con `NODE_ENV` test o development, base terminada en `_test`, `_e2e` o `_semillas` y nunca en servidores gestionados (Supabase, Render, RDS); el reinicio exige `--reiniciar --confirmar`. Las cuentas usan `is_demo` y solo entran con `DEMO_MODE=on` | `seedService.js`, `scripts/semillas.js` |
| 33 | Bitácora como línea de tiempo por día con filtros por acción (grupo o exacta), persona, recurso, resultado y fechas; la institución sale siempre de la sesión y los parámetros se validan (sin campos extra). Sigue siendo de solo lectura | `auditService.js`, `AdminAuditoria.jsx` |

Grupos de estudiantes: el proyecto no tiene grupos dentro del curso, así que las restricciones de comentarios quedan por material y por persona.

## 10. Fase 4a implementada (rama `feature/fase-4-paneles`)

Migración `20261210000100-operacion-y-paneles` (con `down` probado en PostgreSQL y en MySQL 8): tablas `feature_flags`, `support_tickets`, `support_ticket_messages`, `audit_findings`, `academic_periods`, `student_groups` y `student_group_members`.

| Nº | Qué quedó | Dónde |
|---|---|---|
| 30 | Flags con valor general y excepciones por institución; cada cambio va a la bitácora con el valor anterior y el nuevo. `GET /me/flags` da los valores efectivos de la sesión | `flagService.js`, `PlataformaBanderas.jsx` (`/plataforma/flags`) |
| 31 | Salud de API, base de datos, IA, búsqueda de fuentes, archivos y correo. IA, fuentes y archivos quedan «sin comprobar» si están configurados, para no gastar cuota; nunca muestra claves | `healthService.js`, `PlataformaSalud.jsx` (`/plataforma/salud`) |
| 35 | Centro de informes por rol (académico, bitácora, hallazgos y soporte) en CSV con BOM y celdas protegidas contra fórmulas | `utils/csv.js`, `reportService.js`, `Informes.jsx` (`/informes`) |
| 36 | Soporte para todos los roles: solicitudes con tema, prioridad, estado, responsable, escalado a la plataforma y notas internas que quien pide ayuda no ve. La dirección atiende su institución; la plataforma, lo escalado o sin institución. No envía avisos: las respuestas se ven en la página, porque el centro de notificaciones se conservó tal cual | `supportService.js`, `Soporte.jsx` (`/soporte`) |
| 27 | Organización: periodos, grupos (solo estudiantes de la institución), importación CSV de hasta 200 personas con revisión previa y confirmación en una sola transacción (invitaciones con enlace, sin correo) y políticas: el plazo de justificación ahora se edita (el endpoint existía sin pantalla) y se muestran los topes de IA vigentes | `institutionSetupService.js`, `AdminOrganizacion.jsx`, `AdminImportar.jsx` |
| 28 | Hallazgos de auditoría con gravedad, alcance comprobado en la institución y evidencia enlazada a la bitácora; la auditoría corrige los suyos mientras están abiertos y la dirección responde y cambia el estado | `findingService.js`, `Hallazgos.jsx` |
| 29 | Cuentas globales de solo lectura para la plataforma, sin datos sensibles, y bandeja de soporte | `platformAccountsService.js`, `PlataformaCuentas.jsx` |
| 37 | Analítica académica institucional en agregado (avance, calificación, asistencia) por curso y por grupo; los cursos con menos de 3 estudiantes en la selección no muestran cifras | `reportService.js`, `AnaliticaInstitucional.jsx` |

Cambios en piezas existentes: entradas nuevas en `utils/navegacion.js` y rutas en `Rutas.jsx`; un enlace a la importación en `AdminUsuarios.jsx`; nombres legibles de las acciones nuevas en `AdminAuditoria.jsx`; el filtro por grupo de acciones de la bitácora ahora escapa `_` y `%` en vez de borrarlos (antes `feature_flag.` no encontraba nada); quitar a alguien de un grupo queda en la bitácora.

### Fase 4b (misma rama)

Migración `20261211000100-espacio-personal` (con `down` probado en PostgreSQL y en MySQL 8): tablas `focus_sessions`, `learner_goals` y `personal_notes`. Todo es privado de cada persona: ninguna consulta del personal lo lee.

| Nº | Qué quedó | Dónde |
|---|---|---|
| 49 | Pomodoro con enfoque de 15 a 50 minutos y descanso de 5 a 15; pausa, terminar antes y saltar el descanso; el reloj usa la hora real (no se atrasa con la pestaña en segundo plano) y retoma un bloque abierto al recargar. El servidor nunca guarda más tiempo que el transcurrido ni que el plan; un bloque olvidado se cierra solo sin minutos; solo hay un bloque abierto a la vez. Se puede apagar con la flag `pomodoro` | `personalSpaceService.js`, `Pomodoro.jsx` |
| 50 | Metas por minutos de enfoque o lecciones completadas (avance calculado, por semana, mes o total, de todos los cursos o de uno propio) o propias con avance a mano; se marcan logradas solas; archivar y borrar | `personalSpaceService.js`, `MiEspacio.jsx` |
| 45 | «Mi espacio» (`/mi-espacio`) para estudiantes y aprendices: temporizador, resumen de enfoque, metas, apuntes privados con búsqueda, fijado y curso opcional, y atajos a lo que ya existía (plan y recomendaciones, progreso, catálogo, biblioteca) | `MiEspacio.jsx` |

No se modificaron `AprendizInicio`, la racha (`streakService`), el rango de avance (`progressRankService`) ni la dedicación (`activityService`): la dedicación es un registro automático que ve el docente; el Pomodoro es voluntario y privado, por eso van aparte.

## 11. Fase 5a implementada (rama `feature/fase-5-ia-aprendiz`)

Migración `20261212000100-aprendiz-ia` (con `down` probado en PostgreSQL y en MySQL 8): tablas `onboarding_states`, `learner_profiles`, `learner_diagnostics`, `learner_diagnostic_items`, `learner_skills`, `learning_routes`, `learning_route_steps`, `flashcard_decks`, `flashcards` y `personal_documents`, y la flag global `personal_rag` apagada.

Los cuatro agentes nuevos (`diagnostic_generator`, `learner_roadmap`, `flashcard_generator`, `personal_tutor`) solo se usan desde su flujo (no salen en el catálogo del panel de IA), tienen instrucción versionada en `prompts/agentes.js` con su hash en `prompts.lock.json`, cuentan contra la cuota diaria por persona y, sin clave de IA, responden con un error claro. Los aprendices sin institución comparten un tope propio (`AGENT_DAILY_LIMIT_INDEPENDENT`, 500 por defecto).

| Nº | Qué quedó | Dónde |
|---|---|---|
| 23 | Recorrido de bienvenida de 9 pasos para aprendices: arranca solo en cuentas de hasta 14 días, guarda el paso en el servidor, se pausa (botón o Escape) y se retoma desde el inicio, se salta o se termina; se reinicia desde Configuración. Se extendió el `RecorridoGuiado` que ya existía (props opcionales; el recorrido de las otras pantallas no cambia) | `onboardingService.js`, `RecorridoGuiado.jsx`, `pasosBienvenida.js`, `AprendizInicio.jsx`, `Configuracion.jsx` |
| 24 | Diagnóstico adaptativo: la IA propone un banco de 12 preguntas (3 niveles, 4 tipos) y el servidor descarta las incoherentes; si no quedan 2 por nivel no se muestra nada y se ofrece declarar el nivel a mano. Una pregunta a la vez, la clave nunca sale antes de responder, «No lo sé», pausa y «dejar para después»; las abiertas muestran una referencia y piden autoevaluación. Resultado por habilidad sin nota | `diagnosticoAdaptativo.js`, `learnerPathService.js`, `AprendizAprendizaje.jsx`, `AprendizDiagnostico.jsx` |
| 25 | Rutas de aprendizaje: la IA solo puede recomendar cursos reales del catálogo (lista C1…Cn; un curso inventado se descarta), marca sus pasos como sugeridos, y la persona edita, reordena, salta, agrega y borra pasos. «Adaptar» reemplaza solo los pasos pendientes sugeridos. Hasta 5 rutas activas | `learnerPathService.js`, `AprendizRuta.jsx` |
| 46 | Tarjetas de estudio con repaso espaciado (FSRS que ya existía): mazos privados, tarjetas a mano o propuestas por la IA desde un apunte, un documento personal o un texto; las que traen cifras o datos que el texto no respalda se descartan y la persona elige cuáles guardar | `flashcardService.js`, `Tarjetas.jsx` (`/tarjetas`) |
| 47 | Base de conocimiento personal detrás de la flag `personal_rag` (apagada): texto o archivo (PDF, DOCX, TXT, MD, 5 MB) del que solo se guarda el texto; preguntas respondidas solo con los documentos propios y con citas comprobadas; la bitácora registra tamaños, no contenido | `personalKnowledgeService.js`, `BaseConocimiento.jsx` (`/mi-conocimiento`) |

Cambios en piezas existentes: `RecorridoGuiado` (props opcionales y elección del primer objetivo visible); tarjeta «Mi aprendizaje» y aviso para retomar el recorrido en `AprendizInicio`; entradas nuevas en `utils/navegacion.js`, rutas en `Rutas.jsx`, dos íconos, atajos en `MiEspacio`; `cursosParaTema` en la búsqueda del catálogo; `catalogFor` ahora oculta los agentes con `catalog: false`.

## 12. Fase 5b implementada (rama `feature/fase-5-ia-aprendiz`)

Migración `20261213000100-docente-ia` (con `down` probado en PostgreSQL y en MySQL 8):
- `assessments` gana `ai_generated`, `ai_reviewed_at` y `ai_reviewed_by`; `questions` gana `citations_json`.
- `lesson_adaptations.kind` admite `study_guide` y `exercises`.
- Tablas nuevas `lesson_plans`, `rubrics` (una por tarea) y `learner_projects`.

Agentes nuevos, solo de flujo y con instrucción versionada (hash en `prompts.lock.json`): `exam_generator`, `lesson_planner`, `rubric_generator` y `project_generator`. `feedback_assistant` sube a 1.1.0 y `adaptacion` a 1.1.0. Sin clave de IA responden con un error claro, y sin material suficiente no se llama al modelo.

| Nº | Qué quedó | Dónde |
|---|---|---|
| 39 | **Examen completo con IA.** Se arma solo con el material del curso: hacen falta al menos 2 fragmentos. Cada pregunta cita su fuente; el servidor descarta las preguntas sin cita válida, repetidas o con explicaciones que la fuente no respalda. Queda en borrador y no se puede publicar (409 `AI_REVIEW_REQUIRED`) hasta que el docente confirme la revisión. Las fuentes y la revisión solo las ve el personal | `teachingAgents.js`, `teachingService.js`, `assessmentService.js`, `GenerarExamen.jsx`, `EditorEvaluacion.jsx`, `CursoEvaluaciones.jsx` |
| 40 | **Planificador de clases.** Plan con objetivos, secuencia inicio/desarrollo/cierre y una forma de comprobar lo aprendido. Los tiempos deben sumar la duración (el servidor los cuadra y valida). Los recursos solo pueden ser lecciones o materiales reales del curso (M1…Mn); uno inventado se descarta. Se edita a mano y se convierte en una lección en borrador, una sola vez | `teachingAgents.js`, `teachingService.js`, `CursoPlanificacion.jsx`, `PlanClase.jsx` (pestaña «Planificación») |
| 41 | **Guía de estudio y ejercicios con soluciones** como dos tipos nuevos de versión de la lección. Usan el mismo servicio de adaptación con citas verificadas | `adaptationService.js`, `prompts/adaptacion.js`, `VersionesLeccion.jsx` |
| 42 | **Rúbricas analíticas por tarea.** La IA propone y el docente edita. La suma de los máximos debe igualar el puntaje de la tarea, y la propuesta se escala a ese puntaje. Cualquier edición la devuelve a borrador; el estudiante solo ve la rúbrica aprobada de una tarea publicada. Con rúbrica aprobada, el asistente de retroalimentación sugiere un nivel por criterio y los puntos salen de esos niveles; la nota nunca se pone sola | `utils/rubricas.js`, `teachingService.js`, `agentRegistry.js`, `RubricaTarea.jsx`, `CursoTareas.jsx`, `EstudianteTarea.jsx`, `Asistente.jsx` |
| 48 | **Proyectos prácticos del aprendiz.** La IA los propone según su nivel y su tiempo; también se pueden escribir a mano. Hitos que se marcan a mano, con estado automático (en curso o terminado), archivado, y opción de sumarlo como paso de una ruta activa. Son privados de cada aprendiz | `learnerAgents.js`, `learnerProjectService.js`, `ProyectosAprendiz.jsx`, `AprendizProyecto.jsx` (`/aprendiz/proyectos/:id`) |

Cambios en piezas existentes, extendidas en lugar de duplicarlas:
- `assessmentService`: campos de IA y bloqueo de publicación.
- `EditorEvaluacion`: panel de revisión y fuente por pregunta.
- `CursoEvaluaciones`: generador y chip «Propuesto por IA».
- `adaptationService` y `VersionesLeccion`: dos tipos nuevos.
- `feedback_assistant` y `Asistente.jsx`: criterios de la rúbrica.
- `CursoTareas`: desplegable «Rúbrica».
- `EstudianteTarea`: «Cómo se evalúa».
- `AprendizAprendizaje`: sección «Mis proyectos».
- `utils/navegacion.js`: pestaña «Planificación».

## 13. Fase 6 implementada (rama `feature/fase-6-reuniones`)

Migración `20261214000100-reuniones` (con `down` probado en PostgreSQL y en MySQL 8):
- `personal_notes.session_id`, único por persona y clase. Si la clase se borra, el apunte se conserva.
- `class_sessions.video_provider`: `external` o `livekit`.
- La flag global `video_livekit`, apagada.

| Nº | Qué quedó | Dónde |
|---|---|---|
| 15 | **Apuntes de reunión.** Un apunte privado por clase para cualquier persona con acceso al curso: estudiante, aprendiz, docente o administración. Nadie más lo ve, ni el docente ni la administración. Se extendió `PersonalNote` (fase 4b) en lugar de crear otra tabla, así que el apunte también aparece en «Mi espacio» | `meetingService.js`, `ApunteClase.jsx` |
| 20 | **Historial de reuniones** en `/reuniones`. Muestra las clases de mis cursos (según `listCourses`, sin permisos nuevos) con filtros: próximas o pasadas, curso, búsqueda y «solo con mis apuntes». Incluye el estado, la asistencia (propia o el conteo para el docente), la grabación y los apuntes. El enlace externo nunca viaja en el historial: se entrega al pulsar «Entrar», como antes | `meetingService.js`, `Reuniones.jsx`, entrada «Reuniones» en la navegación |
| 14 | **Sala de video propia con LiveKit**, para pruebas. Detrás de la flag `video_livekit` y de tres variables de entorno del servidor. El token lo firma la API y queda limitado a la sala y a la duración de la clase. La interfaz es propia y en español: cámara y micrófono apagados por defecto, compartir pantalla, aviso si el navegador bloquea el sonido y apuntes al costado. Sin grabación. Guía en `docs/VIDEO_LIVEKIT.md` | `videoService.js`, `sessionService.js`, `SalaClase.jsx`, `CursoClases.jsx`, `ClasesEnVivo.jsx` |

Cambios en piezas existentes:
- `sessionService`: proveedor de video y token al entrar.
- `ClasesEnVivo`: «Entrar a la sala» navega dentro de la app.
- `CursoClases`: elección de proveedor y «Abrir la sala».
- `personalSpaceService`: `sessionId` en el apunte.
- `vercel.json`: cámara, micrófono y pantalla solo en el propio sitio, y `connect-src` a `*.livekit.cloud`. **Este cambio requiere autorización antes de publicarse.**
- `pwa.config.js`: la sala no se precarga sin conexión.

Siguen bloqueados el 16 (grabación), el 17 (subtítulos), el 18 (transcripción) y el 19 (resumen). Necesitan consentimiento, almacenamiento y voz a texto con costo propio. Los costos están en la sección 4 y en `docs/VIDEO_LIVEKIT.md`.
