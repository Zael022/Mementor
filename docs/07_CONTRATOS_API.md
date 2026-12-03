# Contrato API REST MVP

Prefijo: `/api/v1`. JSON: `{ "data": ... , "meta": ... }` éxito; `{ "error": {"code":"...","message":"...","details":...}, "requestId":"..." }` error. Fechas ISO8601 UTC. Sesión preferible con cookie httpOnly + CSRF para mutaciones; permisos backend obligatorios.

## Salud y sesión
| Método | Ruta | Acceso | Operación |
|---|---|---|---|
| GET | `/health` | Público | API+DB salud sin credenciales |
| GET | `/ops/metrics` | Cuenta de la plataforma | Latencia p50/p95/p99, errores 4xx/5xx y rutas más lentas de la instancia |
| GET | `/integrations/daily-reminders?after=&limit=` | n8n (`x-integration-key`) | Página de recordatorios; `meta.nextCursor` hasta `null`; excluye enviados hoy y a quien los apagó |
| POST | `/integrations/daily-reminders/deliveries` | n8n (`x-integration-key`) | `{ day, results: [{ userId, status }] }`; un enviado no vuelve a fallido |
| POST | `/auth/login` | Público | Crear sesión |
| POST | `/auth/logout` | Autenticado | Cerrar sesión |
| GET | `/auth/me` | Autenticado | Perfil y rol actuales |
| GET | `/auth/csrf` | Público/session | Token CSRF si aplica |

## Instituciones / cursos
| Método | Ruta | Acceso |
|---|---|---|
| GET | `/courses` | Cursos propios/autorizados |
| POST | `/courses` | Teacher permitido / admin institución |
| GET | `/courses/:courseId` | Matriculado/teacher/admin |
| PATCH | `/courses/:courseId` | Teacher asignado/admin |
| POST | `/courses/:courseId/enrollments` | Admin / docente permitido |
| GET | `/courses/:courseId/enrollments` | Docente asignado/admin |
| POST | `/courses/:courseId/modules` | Docente asignado |
| POST | `/topics/:topicId/lessons` | Docente asignado |
| GET | `/topics/:topicId/lessons` | Participante autorizado |

## Exámenes
| Método | Ruta | Acceso |
|---|---|---|
| POST | `/courses/:courseId/assessments` | Docente asignado |
| POST | `/assessments/:id/questions` | Docente asignado |
| POST | `/assessments/:id/publish` | Docente asignado |
| GET | `/assessments/:id` | Participante autorizado, sin claves para alumno |
| POST | `/assessments/:id/attempts` | Estudiante matriculado |
| POST | `/attempts/:id/submit` | Estudiante propietario (transacción e idempotencia) |
| GET | `/attempts/:id/result` | Propietario / docente asignado |

## IA / progreso / estudio
| Método | Ruta | Acceso |
|---|---|---|
| GET | `/me/mastery?courseId=` | Estudiante propio |
| GET | `/me/recommendations?courseId=` | Estudiante propio |
| POST | `/courses/:courseId/tutor/threads` | Participante autorizado |
| POST | `/tutor/threads/:id/messages` | Dueño y curso autorizado |
| GET | `/tutor/threads/:id/messages` | Dueño |
| GET | `/courses/:courseId/study-plan` | Estudiante matriculado (su plan vigente o `null`) |
| POST | `/courses/:courseId/study-plan` | Estudiante matriculado (archiva el anterior) |
| PATCH | `/study-plan-items/:id` | Dueño del plan |
| DELETE | `/study-plans/:id` | Dueño del plan (archiva) |
| GET | `/me/reviews?courseId=` | Estudiante propio (repaso espaciado) |
| POST | `/topics/:topicId/reviews` | Estudiante matriculado; solo si el repaso ya toca (`409 REVIEW_NOT_DUE`) |
| GET/PATCH | `/me/preferences` | Cualquier cuenta (solo las propias) |
| GET/PATCH | `/me/profile` | Datos personales propios |
| POST | `/me/password` | Propia cuenta, con la contraseña actual |
| POST | `/me/email` | Propia cuenta, con la contraseña actual; responde `{ pending, newEmail, expiresInMinutes }` y envía el enlace a la nueva dirección |
| POST | `/auth/email/confirm` | Público con el token del enlace (un uso, 60 min); `409 EMAIL_IN_USE` si otra cuenta tomó la dirección |
| POST/DELETE | `/me/avatar` | Foto propia (multipart `avatar`) |
| GET | `/users/:id/avatar` | Misma institución o la propia persona |
| GET | `/teacher/courses/:id/analytics` | Docente asignado |
| POST | `/teacher/courses/:id/ai-question-drafts` | Docente asignado |
| POST | `/teacher/ai-question-drafts/:id/approve` | Docente asignado |

## Contrato de respuesta tutor
Retornar `{data: {messageId, answer, citations, grounded, suggestedTopicId}}` con datos **reales**, provenientes del curso autorizado y del proveedor configurado. Si no existe API de IA configurada, retornar `AI_NOT_CONFIGURED (503)`. No precargar respuestas ni mensajes.

## Códigos de error
`UNAUTHENTICATED(401)`, `FORBIDDEN(403)`, `NOT_FOUND(404)`, `VALIDATION_ERROR(422)`, `ALREADY_SUBMITTED(409)`, `RATE_LIMITED(429)`, `AI_UNAVAILABLE(503)`, `AI_NOT_CONFIGURED(503)`. No incluir detalles de SQL, hashes o prompts internos en respuestas.

## Requisitos transversales
Paginación (`page`,`limit`), filtros y ordering allowlist, validaciones de payload, sanitización de material, límites de tamaño, rate limiting para login e IA, requestId y tests de autorización.

El archivo `ejemplos/openapi_minimo.yaml` declara un pequeño subconjunto para orientar la primera implementación. El backend debe mantener el contrato completo actualizado durante desarrollo.

## Fuentes del tutor, RAG, Drive y consumo (2026-11-16)
Todas bajo `/api/v1`, con sesión y CSRF. El curso y su corpus se resuelven en el servidor.

| Método y ruta | Rol | Qué hace |
| --- | --- | --- |
| `GET /courses/:id/knowledge` | docente, admin. institución | Fuentes del curso con estado, versiones, uso en respuestas y lo que falta indexar |
| `POST /courses/:id/knowledge/index-existing` | docente, admin. institución | Indexa lecciones publicadas y archivos existentes |
| `POST /knowledge/versions/:id/retry` | docente, admin. institución | Reintenta una versión con error o actualiza una importación en curso |
| `POST /knowledge/sources/:id/retire` | docente, admin. institución | Retira la fuente de inmediato |
| `POST /tutor/threads/:id/messages` | estudiante, docente | Respuesta completa (JSON): `{ status: answer\|notice, answer, citations[], noticeCode }` |
| `POST /tutor/threads/:id/messages/stream` | estudiante, docente | SSE: `start`, `delta {text}`, `final {…igual que JSON}`, `error {code,message}` |
| `GET /tutor/messages/:id/citations/:n` | dueño del hilo | Pasaje de la cita, título, página o sección y versión; `410 SOURCE_RETIRED` si se retiró |
| `GET/POST /institution/drive-folders`, `POST /institution/drive-folders/:id/disable` | admin. institución | Carpetas de Drive habilitadas (se comprueba el acceso) |
| `GET/PUT/DELETE /courses/:id/drive`, `POST /courses/:id/drive/sync` | docente, admin. institución | Vincular carpeta y sincronizar (202) |
| `GET /institution/ai-usage`, `GET /institution/ai-usage/events` | admin. institución | Consumo por modelo y resultado, sin contenido |
| `PATCH /institutions/:id/limits` | admin. plataforma | `{ maxDocuments, aiDailyQuestionLimit }` (null = valor del servidor) |

Errores nuevos: `NO_EVIDENCE` y `NO_VALID_CITATIONS` (avisos con estado 200/201), `AI_INVALID_FORMAT` (502), `RAG_UNAVAILABLE` y `RAG_NOT_CONFIGURED` (503), `RATE_LIMITED` e `INSTITUTION_QUOTA` (429), `DOCUMENT_LIMIT` (409), `ASSESSMENT_CLOSED` (409, también al entregar un intento pendiente).

## CRM de admisiones (2026-11-20)

Todas las rutas tienen prefijo `/api/v1/crm`. Sesión y CSRF existentes. Cuerpos Zod estrictos: institución, actor, rol, aprobador, cuenta/matrícula creada y consumo nunca se aceptan como controles del cliente. Detalle de reglas, configuración y ejemplos reproducibles en [CRM.md](CRM.md).

| Método/ruta CRM | Acceso | Contrato |
| --- | --- | --- |
| `POST /prospectos` | administración institución | `{convocatoriaId,nombre,correo,telefono?,procedencia,utm?}` → `{prospectoId,solicitudId,version}`; 409 para ficha/solicitud existente |
| `PATCH /prospectos/:id/etapa` | administración institución | `{solicitudId,etapa,versionEsperada,motivo,actividad?,fechaEfectiva?}`; URL y solicitud deben corresponder |
| `GET /embudo` | administración/auditoría | `convocatoriaId` requerido, `desde,hasta,corte,sede,procedencia,configuracionVersion`; `{cohort,cutoff,generatedAt,configVersion,configuration,stages,rankings}` |
| `GET /atencion` | administración/docente asignado | filtros de convocatoria/sede, page/limit; data/meta; motivos y prioridades deterministas |
| `POST /prospectos/:id/mensaje` | administración institución | `{solicitudId,canal,tono,objetivo}` → borrador pendiente y `agentRunId`; nunca envía |
| `GET/POST /convocatorias` | lectura institucional autorizada / administración | lista paginada; alta `{courseId,nombre,sede,inicio,fin,configuracion}` |
| `PATCH /convocatorias/:id` | administración | `{versionEsperada,nombre?,estado?,configuracion?}`; guarda historial de configuración |
| `GET /prospectos` | administración | búsqueda institucional/paginación para selección asistida de ficha existente |
| `GET/POST /solicitudes` | administración; docente solo GET asignadas | lista filtrada; alta `{prospectoId,convocatoriaId}` |
| `GET/PATCH /solicitudes/:id` | GET administración/docente asignado; PATCH administración | detalle; `{versionEsperada,responsableId?,estado?,revisada?,excepcionConservacion?,motivo}` |
| `GET /solicitudes/:id/historial` | administración/docente asignado | historial paginado ordenado por fecha efectiva e ID |
| `POST /solicitudes/:id/actividades` | administración/docente asignado | `{versionEsperada,motivo,actividad:{tipo,programada?,efectiva?,resultado?,evidencia?}}` |
| `POST /solicitudes/:id/seguimientos` | administración/docente asignado | `{versionEsperada,responsableId,vence,tipo,nota?}` |
| `PATCH /solicitudes/:id/seguimientos/:childId` | administración/docente responsable | `{versionEsperada,resultado}`; cierre y último contacto |
| `POST /solicitudes/:id/matricular` | administración | `{versionEsperada,modo:nueva/vincular/reintegrar,motivo,decisionConfirmada:true,excepcional?,actividad?}`; respuesta idempotente sin reemitir invitación |
| `POST /solicitudes/:id/borradores` | administración | `{canal,tono,objetivo,texto}`; redacción manual identificada |
| `PATCH /solicitudes/:id/borradores/:childId` | administración | `{versionEsperada,texto,canal}` invalida aprobación |
| `POST /solicitudes/:id/borradores/:childId/revision` | administración | `{versionEsperada,accion:aprobar/descartar/actualizar_contexto}` |
| `GET /solicitudes/:id/borradores/:childId/copia` | administración | solo versión aprobada y contexto vigente; texto/destinatario/canal; no implica envío |
| `POST /prospectos/:id/consentimientos` | administración | `{finalidad:admisiones/promociones,documentoVersion,evidencia,origen,aceptadoEn}` |
| `POST /prospectos/:id/consentimientos/:childId/revocar` | administración | revocación explícita auditada |
| `POST /prospectos/:id/privacidad` | administración | `{accion:acceso/correccion/supresion,verificacionRef,verificadaEn,motivo,correccion?}`; caso auditado con referencia de identidad verificada |
| `GET /trazabilidad` | administración/auditoría | eventos paginados sin contactos, notas ni motivos libres |

Las primeras cinco equivalen a las rutas del taller `/prospectos`, `/prospectos/:id/etapa`, `/embudo`, `/atencion`, `/prospectos/:id/mensaje`. No existe una implementación paralela.

Las listas usan `page` y `limit` (máximo 100). Solicitudes admiten convocatoria, sede, etapa, estado, responsable, procedencia y fechas de creación; búsqueda en servidor sin persistir contactos en la URL del navegador. Reportes no admiten filtros ambiguos de estado actual, se limitan a una convocatoria/configuración y 366 días. Por transición devuelve `N,A,M,AM,observedPct,maturePct,nonConversionPct,targetPct,gapPoints,openWindows,pendingInTime,pendingOverdue,waiting,closures,meanDays,medianDays,waitingMeanDays`; nulos con motivo cuando no hay base o no aplica. Reporte histórico exige fecha efectiva y de registro al corte.

Errores adicionales: `STALE_VERSION`, `INVALID_TRANSITION`, `PROCESS_CLOSED`, `APPLICATION_EXISTS`, `PROSPECT_EXISTS`, `STALE_CONTEXT`, `REVIEW_REQUIRED`, `CONTACT_UNAVAILABLE`, `ACCOUNT_DISABLED`, `EXISTING_ENROLLMENT`, `WITHDRAWN_ENROLLMENT`, `INVITATION_RECENT` (409); `VALIDATION_ERROR` (422); `AGENT_INVALID_OUTPUT` (502); IA no configurada/indisponible (503). Recurso ajeno 404; rol sin permiso 403; cuota 429.

## Seguimiento institucional de plataforma (parcial)

Exclusivo `platform_admin`, bajo `/api/v1/platform-crm`: `GET /institutions` (búsqueda `search`, `page`, `limit`), `GET /institutions/:institutionId`, `POST /institutions/:institutionId/account` (cuerpo vacío, idempotente), `PATCH /institutions/:institutionId/account` (versión obligatoria, `needs`, `onboardingStatus`, `nextReviewAt`) y `GET/POST /institutions/:institutionId/contacts`. El alta de contacto exige `requestKey` UUID, `name` y opcionalmente `position`, `email`, `phone`; repetir la clave con datos diferentes devuelve 409. Las escrituras usan CSRF. La ficha no se crea con GET. La incorporación completada, contactos editables, tareas, casos y panel aún no están implementados.

## Mapa del curso, rango de avance y Parejas (2026-11-25)

Detalle de las decisiones en [ADR 0010](adr/0010-mapa-rango-mascotas-parejas.md).

**Rango de avance** (objeto `rank`, calculado al consultar; no se guarda): `{ key, name, level, percent, done, total, lessons: { done, total }, assignments: { done, total }, next: { key, name, threshold, remaining } | null }`. Avance = (lecciones completadas + tareas entregadas) ÷ (lecciones publicadas + tareas publicadas). Rangos: Destello 0–19 %, Brillo 20–44 %, Luz 45–69 %, Estrella 70–99 %, Constelación 100 %. Sin lecciones ni tareas publicadas: `name: "Sin rango todavía"`, `percent: null`. Mide avance, no rendimiento: no cambia la nota, el dominio ni la racha.

| Método | Ruta | Acceso | Cambio |
|---|---|---|---|
| GET | `/courses/:courseId` | Matriculado/teacher/admin | El estudiante recibe `rank` propio y `practicePairs` por módulo (0 si no hay al menos 3 parejas) |
| GET | `/me/home` | Estudiante | `courses[].rank` y `activity: { lastActivityAt, daysAway }` (actividad de aprendizaje real, no el inicio de sesión) |
| GET | `/teacher/courses/:id/analytics` | Docente asignado | `students[].rank`, lista en orden alfabético (no es un ranking) |
| POST | `/lessons/:lessonId/complete` | Estudiante matriculado | Además: `rank: { before, after, rankedUp }` y `module: { id, title, done, total, completed, justCompleted }` |
| POST | `/assignments/:assignmentId/submission` | Estudiante matriculado | Igual que arriba; corregir una entrega no suma avance ni repite `justCompleted` |
| POST/PATCH | `/courses/:courseId/assignments`, `/assignments/:id` | Docente asignado | `topicId` opcional ubica la tarea en el mapa (tema del mismo curso) |
| GET/PATCH | `/me/preferences` | Propias | `showMascots` y `showBigCelebrations` (booleanos, por defecto `true`). Pausa paseante: `pausaWalks` (booleano, por defecto `true`) y `pausaHiddenToday` (booleano; al enviarlo en `true` el servidor guarda el día local de la persona y deja de valer al día siguiente; el navegador nunca envía una fecha) |

**Parejas** (práctica del módulo; sin nota, sin bono y sin racha). Solo estudiantes, sobre módulos de cursos donde están matriculados y de su institución. Fuente: preguntas de evaluaciones del módulo cuya clave ya es visible para ese estudiante (evaluación cerrada o intentos agotados), con respuestas distintas entre sí. El tablero vive en el servidor; el cliente nunca recibe qué cartas forman pareja. Límite: 120 solicitudes por minuto.

| Método | Ruta | Cuerpo | Respuesta |
|---|---|---|---|
| POST | `/modules/:moduleId/memory-games` | `{ pairs?: 6 \| 8 }` | Partida nueva `{ id, courseId, moduleId, moduleTitle, status, pairCount, matchedPairs, attempts, elapsedSeconds, startedAt, finishedAt, cards: [{ id, position, matched }] }` (solo las cartas emparejadas traen `kind` y `text`); `409 NOT_ENOUGH_QUESTIONS` con menos de 3 parejas |
| GET | `/memory-games/:gameId` | — | Estado de la partida propia (`404` si es de otra persona) |
| POST | `/memory-games/:gameId/reveal` | `{ cardId }` | `{ id, position, kind: "question" \| "answer", text }` |
| POST | `/memory-games/:gameId/match` | `{ cardIds: [a, b] }` | `{ match, cards, attempts, matchedPairs, pairCount, finished, elapsedSeconds }`; `409 GAME_FINISHED` o `ALREADY_MATCHED` |

## Modo de prueba (2026-11-26)

Detalle en [ADR 0011](adr/0011-modo-de-prueba.md). Todo depende de `DEMO_MODE=on` en el backend.

| Método | Ruta | Cuerpo | Respuesta |
|---|---|---|---|
| GET | `/auth/demo` | — | `{ enabled, accounts: [{ role, label, email }] }`; con el modo apagado `{ enabled: false, accounts: [] }` |
| POST | `/auth/demo` | `{ role: "student" \| "teacher" \| "institution_admin" \| "auditor" \| "platform_admin" }` | Igual que `/auth/login`: cookie de sesión, `{ user, csrfToken, pendingConsents }`. Con el modo apagado responde `404`; rol inválido, `422`; mismo límite de intentos que el inicio de sesión |

Con el modo apagado, `/auth/login` rechaza las cuentas con `users.is_demo` y sus sesiones abiertas dejan de valer (`401`).

## Búsqueda del curso y publicaciones en el calendario (2026-12-02, Parte D)
| Método | Ruta | Acceso | Notas |
|---|---|---|---|
| GET | `/courses/:courseId/search` | Matriculado / docente asignado / admin de la institución (`getCourseAccess`) | Parámetros (Zod): `q` (≤ 100), `types` (lista separada por comas: `announcement, material, lesson, assignment, session, recording, assessment, quiz, document`), `moduleId`, `topicId`, `from`/`to` (AAAA-MM-DD, día local de la persona), `sessionId` («lo de una clase»), `authorId`, `withFile`, `order` (`newest`, `oldest`, `relevance`), `page`, `limit` (≤ 50). Responde `data`, `meta` (paginación), `counts` (por tipo) y `options` (módulos, temas, autores, `courseStart`). El estudiante solo ve lo publicado; el docente también los borradores (`draft: true`, `publishedAt: null`). 60 consultas por minuto por cuenta. |
| GET | `/me/calendar` | Miembro | Además de entregas y clases, devuelve `type: "published"` con `kind` (tipo de contenido), `itemId` y `at` = fecha de publicación (no cambia al editar). `courses[].startedAt` alimenta el botón «Inicio del curso». Rango máximo: 6 semanas (alcanza para la vista mensual). |

## Avisos por correo de cambios del docente (2026-12-02, Parte F)
| Método | Ruta | Acceso | Notas |
|---|---|---|---|
| PATCH | `/me/preferences` | Cuenta propia | Nuevos campos `notifyPublications`, `notifyDates`, `notifyGrades`, `notifyClasses`: `immediate`, `daily` o `never`. Por defecto: publicaciones en resumen diario; lo demás al momento. `emailReminders` (recordatorio diario de n8n) sigue igual. |
| POST | `/notifications/unsubscribe` | Público con el enlace del correo | `{ token }` de un solo uso (se guarda solo su hash, vence a los 60 días); deja esa categoría en `never`. 30 intentos cada 15 min. |
| PATCH | `/assignments/:id`, `/sessions/:id` | Docente asignado | `notify` (boolean, por defecto `true`): avisar a los estudiantes de un cambio de fecha, instrucciones, reprogramación o cancelación. Publicar siempre avisa una vez. |
| PATCH / PUT | `/submissions/:id/grade`, `/class-work/:itemId/grades` | Docente asignado | `notify` (por defecto `true`): aviso solo a quien se calificó, sin la nota. En trabajo en clase solo se avisa a quien tiene una nota nueva o cambiada. |

Eventos: anuncio, material (de lección publicada), lección, tarea, evaluación y quiz publicados (una vez), grabación agregada, cambio de fecha o instrucciones de una tarea publicada, clase nueva, reprogramada o cancelada, y calificaciones. Cola `notification_outbox` con llave única por evento y persona, agrupación por persona y curso (`NOTIFY_GROUP_MINUTES`, 10 por defecto), resumen diario a las 18:00 locales, reintentos 2, 4, 8 y 16 min y estado `not_configured` sin SMTP.

## Asistencia, tardías y justificaciones (2026-12-02, Parte I)
| Método | Ruta | Acceso | Notas |
|---|---|---|---|
| GET | `/courses/:courseId/attendance/roll?sessionId=` o `?date=AAAA-MM-DD` | Docente asignado | Lista con lo guardado (`record`) y la sugerencia desde el enlace de la clase (`suggestion`: entró hasta 10 min después del inicio = asistencia, después = tardía, no entró = ausencia). La sugerencia nunca se guarda sola. |
| PUT | `/courses/:courseId/attendance/roll` | Docente asignado | `{ sessionId | date, entries: [{ studentId, status: present/late/absent, lateMinutes?, note? }] }`. Un registro por estudiante y clase; cada cambio se audita con el estado anterior. |
| GET | `/courses/:courseId/attendance?from&to&studentId` | Estudiante (solo lo suyo), docente asignado, admin | Estudiante: `records` y `summary`. Personal: `students` (totales) y `records`. `effectiveStatus` aplica la última justificación. |
| GET | `/courses/:courseId/attendance.csv` | Docente asignado, admin | CSV con BOM y protección contra fórmulas. |
| POST | `/attendance/:recordId/justifications` | Estudiante dueño | Multipart: `reason` (5 a 500) y `file` (PDF, PNG o JPG ≤ 5 MB, firma verificada). Deja de contar al instante. Plazo: días hábiles de la institución (5 por defecto). Una sola justificación activa; un reenvío tras un rechazo. |
| GET | `/courses/:courseId/justifications?status&studentId&from&to` | Docente asignado | Bandeja de revisión. |
| POST | `/justifications/:id/review` | Docente asignado | `{ decision: accept/reject, reason }`. Rechazar exige motivo; aceptar es definitivo. Avisa al estudiante por correo sin el motivo (Parte F). |
| GET | `/justifications/:id/proof` | Estudiante dueño o docente asignado | Se muestra en línea, `private, no-store`. |
| GET / PATCH | `/institution/attendance-settings` | Lectura: miembros; cambio: admin de la institución | `{ justificationDays }` (1 a 30). |

## Indicadores de dedicación (2026-12-02, Parte B, ADR 0013)
| Método | Ruta | Acceso | Notas |
|---|---|---|---|
| POST | `/activity/heartbeat` | Estudiante matriculado | `{ courseId, lessonId?, seconds (1 a 60), beatId }`. Responde `{ counted }`: nunca más que el tiempo real desde el latido anterior; `beatId` repetido cuenta 0. 6 envíos por minuto por cuenta. |
| GET | `/courses/:courseId/activity/me` | Estudiante | «Mi actividad»: los mismos datos que ve el docente. |
| GET | `/courses/:courseId/activity` | Docente asignado | Una fila por estudiante (orden alfabético). Queda en la bitácora. |
| GET | `/courses/:courseId/activity/students/:studentId` | Docente asignado | Detalle individual. Queda en la bitácora (`activity.viewed`). |
| GET | `/courses/:courseId/activity.csv` | Docente asignado | CSV con BOM y protección contra fórmulas. |
| GET | `/institution/activity` | Admin de institución, auditoría | Solo agregados por curso publicado. |
| PATCH | `/me/preferences` | Estudiante | `activityNoticeSeen: true` marca el aviso como visto (`activityNoticeSeen` en la respuesta). |

## Retroalimentación de clases, foros y alertas (2026-12-02, Parte C, ADR 0014)
| Método | Ruta | Acceso | Notas |
|---|---|---|---|
| GET | `/courses/:courseId/feedback/mine?sessionId\|lessonId` | Estudiante | Su retroalimentación (`canEdit` durante 48 h), si puede darla y si el contenido está grabado. |
| POST | `/courses/:courseId/feedback` | Estudiante que asistió o con acceso a la grabación o lección con video | `{ sessionId \| lessonId, rating?, categories[], videoSecond?, partText?, comment? }`. Una por clase (409). Filtro: 422 con el motivo. Responde `support` si el texto sugiere riesgo de autolesión. |
| PUT / DELETE | `/feedback/:feedbackId` | Su autor, 48 h | No se borra con una alerta abierta (409). |
| GET | `/courses/:courseId/feedback` | Docente asignado | Clases con retroalimentación (solo conteos). |
| GET | `/courses/:courseId/feedback/detail?sessionId\|lessonId` | Docente asignado | Comentarios sin autor ni hora; `stats` (promedio, categorías y línea de tiempo en tramos de 30 s) solo con 3 respuestas o más. |
| POST | `/feedback/:feedbackId/report` | Docente asignado | `{ category, reason? }` → alerta. |
| GET | `/forums/rooms`, `/forums/status` | Estudiante, docente | Salas propias (`institucion`, `curso-<id>` para estudiantes); reglas, suspensión, avisos y si modera. |
| POST | `/forums/rules/accept`, `/forums/notices/seen` | Estudiante, docente | — |
| GET / POST | `/forums/rooms/:slug/topics` | Estudiante, docente de esa sala | `?q&page` (20 por página). Crear: `{ title, body }`. 409 sin reglas aceptadas, 403 si hay suspensión, 422 por el filtro, 429 con más de 5 publicaciones por minuto. |
| GET | `/forums/topics/:topicId` | Personas de la sala (si no, 404) | Mensajes con nombre visible; ocultos y borrados sin texto. |
| POST | `/forums/topics/:topicId/posts` | Igual | `{ body }`. |
| PUT / DELETE | `/forums/posts/:postId` | Su autor | Editar y borrar lo propio. |
| POST | `/forums/posts/:postId/reaction` | Personas de la sala | Alterna la reacción. |
| POST | `/forums/posts/:postId/report` | Personas de la sala | `{ category, reason? }` → alerta. |
| POST | `/forums/posts/:postId/hide` | Moderadores de esa sala | Oculta y crea una alerta con origen `moderation`. |
| GET / POST / DELETE | `/institution/forum-moderators[/:id]` | Admin de institución | Designar por correo a un estudiante o docente activo. |
| GET | `/institution/safety-alerts?status` | Admin de institución, auditoría | Solo metadatos y el protocolo. |
| POST | `/institution/safety-alerts/:id/open` | Admin de institución | `{ reason (≥ 10), revealIdentity? }`. Mensaje, 3 antes y 3 después; autor solo si se pide y la categoría no es «otro». Auditado (`safety_alert.opened`). |
| POST | `/institution/safety-alerts/:id/actions` | Admin de institución | `{ action: hide\|restore\|warn\|suspend\|close, note?, days? }`; cerrar exige nota. Auditado. |
| PUT | `/institution/safety-protocol` | Admin de institución | `{ protocol }`. |

## Sedes y clases presenciales (2026-12-02, Parte E, ADR 0015)
| Método | Ruta | Acceso | Notas |
|---|---|---|---|
| GET | `/campuses` | Personas de la institución | Sedes con edificios (accesibilidad) y aulas. Lista vacía si la institución es solo virtual. |
| POST / PATCH / DELETE | `/campuses[/:campusId]` | Admin de institución | Latitud de -90 a 90 y longitud de -180 a 180. No se borra si hay clases próximas en sus aulas (409). |
| POST / PATCH / DELETE | `/campuses/:campusId/buildings`, `/campus-buildings/:buildingId` | Admin de institución | Coordenadas opcionales, pero juntas; `hasRamp`, `hasElevator`, `hasAccessibleRestroom`. |
| POST / PATCH / DELETE | `/campuses/:campusId/classrooms`, `/classrooms/:classroomId` | Admin de institución | `buildingId` de la misma sede (si no, 422). |
| GET | `/campuses/:id/photo`, `/campus-buildings/:id/photo` | Personas de la institución | Imagen con `nosniff` y CSP `default-src 'none'`. |
| POST / DELETE | `/campuses/:id/photo`, `/campus-buildings/:id/photo` | Admin de institución | Multipart `photo`: PNG, JPG o WebP de hasta 3 MB, con la firma comprobada. |
| POST / PATCH | `/courses/:courseId/sessions`, `/sessions/:sessionId` | Docente | Nuevos `modality` (`virtual`, `in_person` o `hybrid`) y `classroomId`. La presencial exige aula y no guarda enlace; la híbrida exige ambos. Cambiar aula o modalidad avisa (`session.place_changed`). |
| — | Respuesta de una clase | — | `modality`, `classroomId` y `location` (`label`, `point`, `campus`, `building`, `classroom`). El calendario agrega `modality` y `place`. |

## Control de salida de pestaña (2026-12-02, Parte H, ADR 0016)
| Método | Ruta | Acceso | Notas |
|---|---|---|---|
| PUT | `/assessments/:id/exit-control` | Docente asignado | `{ mode, toleranceSeconds, scale, fullscreen, penaltyCapPct }`. 409 con intentos en curso. Auditado. La evaluación responde `exitControl` con las reglas en lenguaje claro. |
| GET / PUT / DELETE | `/assessments/:id/exit-exemptions[/:studentId]` | Docente asignado | `{ kind: exempt \| extra_tolerance, toleranceSeconds?, note? }`. |
| POST | `/assessments/:id/attempts` | Estudiante | Con el control activo exige `{ acceptExitRules: true }` (409 `EXIT_RULES_NOT_ACCEPTED`). |
| GET | `/attempts/:id/state` | Estudiante (su intento) | Salidas que cuentan, límite, penalización, borrador y reapertura. |
| POST | `/attempts/:id/exits` | Estudiante (su intento; si no, 404) | `{ eventId, kind: hidden \| blur \| fullscreen \| offline, durationMs, answers? }`. Idempotente por `eventId`. Responde la consecuencia y el mensaje. |
| POST | `/attempts/:id/beat` | Estudiante | `{ fresh?, offlineMs?, answers? }` cada 15 s. Un hueco al recargar cuenta y uno con la pestaña visible se anota como pérdida de conexión. |
| PUT | `/attempts/:id/draft` | Estudiante | `{ answers }`: respuestas guardadas mientras se responde. |
| PUT | `/attempts/:id/exit-justification` | Estudiante | `{ text }`. |
| GET | `/assessments/:id/exit-report` | Docente asignado | Por intento: salidas, pérdidas de conexión, penalización, nota final, finalización y justificación. |
| POST | `/attempt-exits/:exitId/void` | Docente asignado | `{ reason }`: anula una penalización y recalcula la nota final. Auditado. |
| POST | `/attempts/:id/reopen` | Docente asignado | `{ reason, minutes }`: anula la finalización y reabre el intento. Auditado. |
| POST | `/attempts/:id/exits/confirm` | Docente asignado | `{ reason }`. Auditado. |
| — | Resultado del intento y `/me/attempts` | — | Agregan `penaltyPct`, `finalScorePct`, `finishedByExits` y `exitControl` (las mismas salidas que ve el docente). |

## Biblioteca virtual (2026-12-02, Parte G, ADR 0017)
| Método | Ruta | Acceso | Notas |
|---|---|---|---|
| GET | `/library/books` | Personas de la institución | `?q&subject&level&language&format&license&offline&status&sort&page`. Incluye las opciones de los filtros, `canUpload` y `canReview`. |
| POST | `/library/books` | Administración (publica) y docentes (queda pendiente) | Multipart: `book` (PDF o EPUB, hasta 100 MB), `cover` opcional y los campos `title`, `authors`, `license` (obligatoria), `source` (obligatoria salvo publicación propia), `allowDownload`, etc. |
| GET / PATCH / DELETE | `/library/books/:id` | Lectura: institución. Edición: administración, o su autor mientras no esté publicado | `GET` incluye la posición de lectura propia. |
| POST | `/library/books/:id/review` | Administración | `{ decision: publish \| reject \| archive, note? }`; rechazar exige nota. |
| GET | `/library/books/:id/content`, `/cover` | Institución | Archivo con `no-store`, `nosniff` y CSP `sandbox`. Cuenta una lectura agregada. |
| POST | `/library/books/:id/download-link` | Institución (si la licencia lo permite; si no, 403 `READ_ONLY`) | Enlace firmado de 5 min. |
| GET | `/library/files/:token` | La misma persona con sesión | Descarga; 410 si venció y 403 si es de otra persona. |
| PUT | `/library/books/:id/progress` | Cualquier persona (su propio progreso) | `{ position, percent?, updatedAt? }`; uno más viejo no pisa al guardado. |
| POST | `/library/reading/beat` | Estudiante | `{ bookId, seconds, beatId }`: tiempo de lectura activa (tope de 60 s, sin repetidos). |
| GET | `/library/reading/me` | Persona | Minutos de lectura (7 días y total). |
| GET / PUT / DELETE | `/courses/:courseId/readings[/:bookId]` | Leer: personas del curso. Asignar: docente o administración | Al asignar se avisa a los estudiantes (`reading.assigned`). |
| — | Dedicación (Parte B) | — | `reading.weekMinutes` y `reading.totalMinutes`, además de las columnas del resumen y del CSV. No suman al tiempo activo. |

## Cuentas personales (2026-12-02, Parte J1, ADR 0018)
| Método | Ruta | Acceso | Notas |
|---|---|---|---|
| POST | `/auth/register` | Público (5 por hora e IP) | `{ email, password, displayName, birthDate, guardianEmail?, acceptTerms, acceptPrivacy, website, startedAt }`. Responde 202 con el mismo mensaje exista o no el correo. Menos de 13 años: 422 sin guardar nada. De 13 a 17: `guardianEmail` obligatorio. La cuenta (rol `learner`, sin institución) queda inactiva hasta confirmar. |
| POST | `/auth/register/verify` | Público | `{ token }` de un solo uso (48 h). Devuelve `{ verified, guardianPending }`. |
| POST | `/auth/register/resend` | Público | `{ email }`: 202 genérico. |
| POST | `/auth/guardian/approve` | Público (con el enlace) | `{ token }` (7 días). Guarda la versión de la política aceptada. |
| POST | `/auth/guardian/resend` | La propia persona con autorización pendiente | `{ guardianEmail }`: reemplaza el correo y envía un enlace nuevo. |
| — | `GET /auth/me` y el inicio de sesión | — | Para `learner`, `user.account = { emailVerified, guardianStatus }`. |

## Catálogo público (2026-12-02, Parte J2, ADR 0018)
| Método | Ruta | Acceso | Notas |
|---|---|---|---|
| GET | `/catalog` | Público (120 por minuto e IP) | `?q&level&language&modality&price=free\|paid&page`. Solo fichas publicadas de cursos públicos publicados. Tarjetas con institución, precio y `seatsLeft`. |
| GET | `/catalog/:listingId` | Público | Ficha, temario (solo títulos), docentes (solo nombre), sede si es presencial y `viewer: { enrolled, canEnroll, reason }` (`login`, `role`, `guardian`, `paid`, `full`, `enrolled`). |
| POST | `/catalog/:listingId/enroll` | Aprendiz (`learner`) con cuenta habilitada | 201. 409 `PAYMENTS_SOON` (con precio, hasta J3), `COURSE_FULL`, `ALREADY_ENROLLED`. |
| DELETE | `/catalog/enrollments/:courseId` | Aprendiz | Sale del curso (se conserva el historial). |
| PUT | `/courses/:courseId/audience` | Administración | `{ audience: internal \| public }`. 409 `HAS_ENROLLMENTS` si tiene matrículas activas. |
| GET / PUT | `/courses/:courseId/listing` | Docente del curso o administración | Ficha. Si un docente cambia una publicada, vuelve a `pending`. |
| POST | `/courses/:courseId/listing/submit` | Docente o administración | Borrador o rechazada → en revisión. |
| POST | `/courses/:courseId/listing/review` | Administración | `{ decision: publish \| reject \| unpublish, note? }`; rechazar exige nota; publicar exige el curso publicado. |
| GET | `/institution/catalog-listings` | Administración | `?status`. |
| GET / POST | `/platform/catalog-listings`, `/:listingId/moderate` | Plataforma | `{ action: hide \| restore, reason }`; ocultar exige motivo. No da acceso a los datos académicos. |
| — | Cursos para el aprendiz | — | `GET /courses`, `GET /courses/:id`, lecciones, materiales y `POST /lessons/:id/complete` funcionan para el aprendiz en su curso público. |

## Herramientas del curso para el aprendiz (2026-12-02, Parte J2b, ADR 0018)
| Método | Ruta | Acceso | Notas |
|---|---|---|---|
| — | Tareas, evaluaciones (con el control de salidas), resultados, clases en vivo, nota propia, materiales y lecturas | Aprendiz en su curso público | Las mismas rutas del alumnado; el acceso sale de `getCourseAccess` (matrícula del catálogo activa). |
| — | Comentarios de la lección | Aprendiz en su curso público | Solo entre quienes cursan ese curso público; `author.isStaff` es verdadero solo para docentes y administración. |
| POST | `/courses/:courseId/tutor/threads` y mensajes | Aprendiz en su curso público | El consumo se registra en la institución que ofrece el curso, con el mismo límite diario por persona. |
| GET | `/library/books` y lectura | Aprendiz con un curso del catálogo activo | Solo libros publicados de esas instituciones; sin curso, 403. |
| GET | `/forums/rooms` | Aprendiz | `catalogo-<institución>` («Sala del catálogo») y `curso-<id>`. Nunca `institucion` ni las salas del alumnado. Los reportes llegan a la dirección de la institución del curso. |

## Pagos del catálogo (2026-12-03, Parte J3, ADR 0018)
| Método | Ruta | Acceso | Notas |
|---|---|---|---|
| POST | `/catalog/:listingId/checkout` | Aprendiz con cuenta habilitada (20 por hora) | 201 `{ payment, checkoutUrl }`; de 13 a 17 años `{ payment, sentToGuardian: true }` y el enlace va al correo del responsable (vence en 72 h). Reutiliza un pago pendiente vigente. 409 `COURSE_FULL` (cuenta matrículas y reservas vigentes), `ALREADY_ENROLLED`, `FREE_COURSE`. |
| POST | `/payments/webhooks/:provider` | Proveedor | Cabecera `x-mentor-signature: t=<segundos>,v1=<hex>` (HMAC-SHA256 de `t.cuerpo`, ventana de 5 min). Eventos `payment.succeeded` y `payment.failed` con `data.reference`. Un evento repetido devuelve `{ duplicate: true }`. Si el curso se llenó, reembolsa. |
| GET | `/payments/mine`, `/payments/:paymentId`, `/payments/:paymentId/receipt` | La persona dueña | Estados `pending`, `paid`, `failed`, `refunded`, `expired`. El recibo no es factura electrónica. |
| POST | `/payments/:paymentId/refund-request` | La persona dueña | `{ reason }` (10 a 1000). Una solicitud pendiente a la vez. |
| GET | `/institution/sales` | Administración | `?status`. Totales por moneda, pagos y solicitudes. |
| POST | `/refund-requests/:requestId/decide` | Administración de la institución que vende | `{ decision: approve \| reject, note? }`; rechazar exige nota; aprobar reembolsa y retira del curso. |
| GET / POST | `/test-gateway/sessions/:reference`, `/pay` | Público, solo con `PAYMENT_PROVIDER=simulado` | Página de la pasarela de pruebas. `{ cardNumber }`: `4242 4242 4242 4242` aprobada, `4000 0000 0000 0002` rechazada; otras, 422. El número no se guarda. |

## Búsqueda inteligente y recomendaciones (2026-12-03, Parte J4, ADR 0018)
| Método | Ruta | Acceso | Notas |
|---|---|---|---|
| GET | `/catalog/search` | Público (30 por minuto) | `?q` (2 a 200) `&level&modality&price&language`. Devuelve `{ query, results[] (con explanation y explanationSource: ai \| match), ai: { used, status: available \| login \| not_configured \| unavailable \| limit, cached, keywords, suggestedFilters }, hint }`. Con cuenta personal usa la IA (nivel rápido, 20 al día, caché 24 h); sin ella, solo texto. Los filtros elegidos mandan sobre los sugeridos. |
| GET / PUT | `/me/interests` | Aprendiz | `{ interests: string[] }` (hasta 10, de 2 a 40 caracteres). Opcional. |
| GET | `/catalog/recommendations` | Aprendiz | `{ results[] con reason («Porque te interesa…», «Porque tomaste…»), needsInterests }`. Sin IA. |
| GET | `/platform/catalog-search-misses` | Plataforma | Los 50 términos más buscados sin resultados (agregados, sin persona). |

## Diagnóstico inicial (2026-12-03, Parte J5a, ADR 0018)
| Método | Ruta | Acceso | Notas |
|---|---|---|---|
| GET / PUT | `/courses/:courseId/diagnostic/config` | Docente del curso o administración | `{ enabled, intro }`. El GET trae preguntas (con la clave), módulos y el banco de preguntas de las evaluaciones del curso. |
| POST | `/courses/:courseId/diagnostic/questions` | Docente o administración | `{ stem, moduleId?, options[2..6] }` con exactamente una correcta. |
| POST | `/courses/:courseId/diagnostic/questions/import` | Docente o administración | `{ questionId, moduleId? }`: copia una pregunta de una evaluación del curso (el módulo sale de su tema). |
| DELETE | `/diagnostic-questions/:questionId` | Docente o administración | |
| GET | `/courses/:courseId/diagnostic/results` | Docente o administración | Agregados (formatos, ritmo, horas, pedidos de apoyo, promedio por módulo) y, por persona, solo el acierto general y por módulo. |
| GET / POST / DELETE | `/courses/:courseId/diagnostic` | Quien cursa (estudiante o aprendiz) | El GET no trae la clave. El POST `{ answers[], hoursPerWeek?, pace?, formats[], goals?, accessibilityNeeds? }` califica por módulo (sin nota) y devuelve el plan sugerido (`steps`, `startModuleTitle`, `estimatedWeeks`, `studyPlan`). 409 `DIAGNOSTIC_OFF` si está desactivado. |
| POST | `/courses/:courseId/diagnostic/skip` | Quien cursa | Lo salta. |

## Versiones adaptadas de lecciones (2026-12-03, Parte J5b, ADR 0018)
| Método | Ruta | Acceso | Notas |
|---|---|---|---|
| GET | `/lessons/:lessonId/adaptations` | Quien ve la lección | El equipo docente ve todas (con `stale` y `views`); quien cursa, solo las aprobadas y vigentes, ordenadas por sus formatos preferidos. |
| POST | `/lessons/:lessonId/adaptations` | Docente o administración | `{ kind: summary\|outline\|examples\|glossary\|simpler }`. Genera un borrador solo con el texto de la lección y citas `[S#]` verificadas. 422 `NO_EVIDENCE` si la lección es muy corta, 422 `AI_OUTPUT_BLOCKED` si no supera la verificación, 503 sin IA configurada, 429 al pasar el límite diario. |
| PATCH | `/adaptations/:adaptationId` | Docente o administración | `{ status: approved\|hidden, content? }`. 409 `STALE` si la lección cambió después de generarla. |
| DELETE | `/adaptations/:adaptationId` | Docente o administración | |
| POST | `/adaptations/:adaptationId/view` | Quien cursa | Cuenta una vista en agregado (sin guardar quién). |

