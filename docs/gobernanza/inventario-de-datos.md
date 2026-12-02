# Inventario de datos

Última revisión: 2026-11-20 (gobernanza Ley 8968, agentes de IA, integraciones y catálogo de roles). El material importado se trata como **datos**, nunca como instrucciones.

| Dato | Dónde | Quién lo crea | Quién lo ve | Retención | Responsable |
| --- | --- | --- | --- | --- | --- |
| Cuentas, roles, sesiones (hash) | MySQL `users`, `user_sessions` | Administración | La propia persona y la administración de su institución | Mientras la cuenta exista; sesiones hasta su vencimiento | Administración de la institución |
| Cursos, lecciones, evaluaciones, notas, dominio | MySQL | Docentes y estudiantes | Según rol y matrícula | Mientras exista el curso | Docente del curso |
| Archivos subidos | Disco `backend/storage/uploads` | Docentes | Matriculados (descarga protegida) | Hasta que se borre el material o la lección; los huérfanos se reconcilian cada hora | Docente |
| Fuentes y versiones con **texto extraído** | MySQL `knowledge_sources`, `source_versions` | Al publicar una lección, subir un PDF/DOCX/TXT o sincronizar Drive | Docentes y administración (panel); estudiantes solo el pasaje citado | Las versiones citadas conservan su texto; el de versiones reemplazadas o retiradas sin citas se borra a los `VERSION_TEXT_RETENTION_DAYS` (30) | Docente |
| **Copia de texto** por versión | Cloud Storage, bucket `RAG_GCS_BUCKET`, prefijo `RAG_GCS_PREFIX` | MENTOR (modo Vertex) | Solo la identidad del servidor y el agente de servicio de RAG Engine | Se borra al reemplazar o retirar la versión (con reintentos) | Operador de la plataforma |
| **Índice** de fragmentos y embeddings | RAG Engine, un corpus por curso (RagManagedDb) | MENTOR (modo Vertex) | Identidad del servidor | Se borra el archivo del corpus al reemplazar o retirar la versión | Operador de la plataforma |
| Originales de Drive | Google Drive de la institución | La institución | Según los permisos de Drive | MENTOR no los modifica ni borra | Administración de la institución |
| Fragmentos enviados al **proveedor de generación** | Proveedor configurado (`AI_PROVIDER`) | MENTOR por consulta | Proveedor, según su contrato | Según la política del proveedor; MENTOR no envía nombres ni correos | Operador de la plataforma |
| Conversaciones y citas | MySQL `ai_threads`, `ai_messages`, `ai_message_sources` | Estudiante o docente y tutor | Solo quien conversa (y su versión citada) | Se borran tras `AI_CHAT_RETENTION_DAYS` (365) días sin actividad, con sus citas | Administración de la institución |
| Consumo técnico | MySQL `ai_usage_events` y registro del servidor | MENTOR | Administración de la institución | Detalle por `AI_USAGE_DETAIL_DAYS` (90); después, solo el resumen mensual (`ai_usage_monthly`) | Operador |
| Contadores de límites por IP | MySQL `rate_limit_hits` (solo con `RATE_LIMIT_STORE=mysql`) | MENTOR | Nadie desde la interfaz | Se borran una hora después de vencer la ventana | Operador |
| Turno de tareas | MySQL `job_leases` | MENTOR | Nadie desde la interfaz | Una fila por tarea, sin datos personales | Operador |
| Quizzes rápidos y partidas | MySQL `quick_quizzes`, `quick_quiz_*`, `quiz_plays`, `quiz_play_answers` | Docente (quizzes) y estudiante (partidas) | Docente: todo. Estudiante: sus partidas y la tabla de posiciones del quiz (nombre visible y puntaje de compañeros) | Mientras exista el curso | Docente del curso |
| Práctica diaria, racha y bono | MySQL `daily_practices`, `daily_practice_answers`, `course_streaks`, `grade_bonus_events` | Estudiante | El propio estudiante y los docentes del curso | Mientras exista el curso | Docente del curso |
| Trabajo en clase y pesos de la nota | MySQL `class_work_items`, `class_work_grades`, `course_grade_policies` | Docente | Docente: todo. Estudiante: solo sus propias notas | Mientras exista el curso | Docente del curso |
| Preferencias de apariencia, accesibilidad, metas y mascotas (incluye si Pausa puede pasear y el día en que se escondió) | MySQL `user_preferences`; copia en `localStorage` del navegador | La propia persona | Solo la propia persona | Mientras exista la cuenta; la copia local se borra al cerrar sesión | La propia persona |
| Repaso espaciado (estado por tema e historial con origen de la nota) | MySQL `topic_reviews`, `topic_review_logs` | MENTOR al enviar evaluaciones y el estudiante al autoevaluarse | Solo el propio estudiante | Mientras exista el curso o la cuenta (borrado en cascada) | Docente del curso |
| Planes de estudio y sus sesiones | MySQL `study_plans`, `study_plan_items` | Estudiante | Solo el propio estudiante | Mientras exista el curso; los planes archivados se conservan | Docente del curso |
| Datos personales (nombres, apellidos, teléfono, presentación) | MySQL `users` | La propia persona | Nombres y teléfono: la persona y la administración. Presentación: también docentes y compañeros de curso | Mientras exista la cuenta | La propia persona |
| Foto de perfil | Disco `UPLOAD_DIR/avatars` (nombre aleatorio; solo PNG, JPG o WebP de hasta 2 MB validados por contenido) | La propia persona | Personas de la misma institución, con sesión | Se borra al cambiarla o quitarla | La propia persona |
| Auditoría | MySQL `audit_logs` | MENTOR | Administración y rol auditor (solo lectura) | Sin contenido de documentos | Administración de la institución |
| Catálogo de roles | MySQL `roles` (FK desde `users.role`) | Migración (dato de referencia) | Nadie lo edita desde la interfaz | Permanente | Operador |
| Restablecimiento de contraseña (hash del token) | MySQL `password_resets` | La propia persona al pedirlo | Nadie desde la interfaz | Vence a los 60 minutos y sirve una vez | Operador |
| Cambio de correo pendiente (nuevo correo y hash del token) | MySQL `email_changes` | La propia persona al pedirlo | Nadie desde la interfaz | Vence a los 60 minutos y sirve una vez; se borra con la baja de la cuenta | Operador |
| Recordatorios enviados (persona, día y resultado) | MySQL `reminder_deliveries` | n8n al informar los envíos | Nadie desde la interfaz | Se borra con la baja de la cuenta | Operador |
| Avisos por correo de cambios del docente (persona, curso, categoría, evento, título del elemento, estado del envío) — Parte F | MySQL `notification_outbox` | Servicios del curso al publicar, cambiar fechas o calificar (nunca la nota ni contenido de documentos) | La persona en su copia de datos; nadie más desde la interfaz | 90 días después de resolverse (`NOTIFY_KEEP_DAYS`); se borra con la baja de la cuenta | Operador |
| Enlaces de baja de avisos (solo el hash, persona, categoría, vencimiento y uso) — Parte F | MySQL `notification_unsubscribe_tokens` | Al enviar cada correo | Nadie | Se borran al vencer (60 días) y con la baja de la cuenta | Operador |
| Frecuencia de avisos por categoría (inmediato, resumen diario o nunca) — Parte F | MySQL `user_preferences.notify_*` | La persona en Configuración o con el enlace de baja | La persona | Mientras exista la cuenta | Persona usuaria |
| Pase de lista oficial (estudiante, clase o fecha, asistencia/tardía/ausencia, minutos de atraso, nota corta, quién y cuándo) — Parte I | MySQL `attendance_records` | El docente del curso | El docente y la administración del curso; el estudiante solo lo suyo | Registro académico: se conserva con el curso; entra en la copia de datos del estudiante | Institución |
| Justificaciones de asistencia (motivo, estado, fechas, quién revisó, motivo de rechazo) — Parte I | MySQL `attendance_justifications` | El estudiante | El estudiante y el docente del curso | Con el registro; con la baja de la cuenta se borran el motivo y el archivo | Institución |
| Comprobantes de justificación (PDF o imagen; **dato sensible**: puede traer información de salud) — Parte I | Almacén de archivos, área `proofs` (carpeta propia o bucket privado) | El estudiante al justificar | Solo el estudiante y el docente asignado (la administración no); nunca van en correos | Se borran 180 días después de revisarse (`ATTENDANCE_PROOF_KEEP_DAYS`) y con la baja de la cuenta; los huérfanos a la hora | Institución |
| Plazo para justificar (días hábiles) — Parte I | MySQL `institutions.justification_days` | La administración de la institución | Toda la institución | Mientras exista la institución | Institución |
| Tiempo activo por estudiante, curso y día (solo segundos; último latido para validar) — Parte B | MySQL `learning_activity_daily` | El navegador del estudiante (latido por minuto con pestaña visible e interacción reciente) | El estudiante («Mi actividad») y el docente del curso; administración y auditoría solo agregados | Mientras dure el curso (se borra al archivarlo) y con la baja de la cuenta | Institución |
| Tiempo activo por lección y día — Parte B | MySQL `lesson_activity_daily` | Igual que la fila anterior | Igual que la fila anterior | Igual que la fila anterior | Institución |
| Fecha en que el estudiante vio el aviso de indicadores — Parte B | MySQL `user_preferences.activity_notice_seen_at` | El estudiante al pulsar «Entendido» | La persona | Mientras exista la cuenta | Persona usuaria |
| Respuestas guardadas de agentes (hoy solo resúmenes de lección) | MySQL `ai_response_cache` | El servidor tras una respuesta que pasó los guardrails | La misma institución, al pedir el mismo resumen | Vence a los 7 días (`AI_RESPONSE_CACHE_TTL_HOURS`), se borra al editar, despublicar o borrar la lección y al borrar la institución; nunca guarda conversaciones del tutor ni textos escritos por personas | Operador |
| Aceptación de términos y privacidad (versión, fecha) | MySQL `consent_records` | La propia persona al activar la cuenta o reaceptar | La persona; administración y auditoría de su institución | Se conserva como evidencia aun después de la baja | Administración de la institución |
| Solicitudes de baja y qué se conservó | MySQL `data_deletion_requests` | La propia persona (confirmando su contraseña) | Administración y auditoría | Permanente, sin datos personales tras anonimizar | Administración de la institución |
| Ejecuciones de agentes de IA (agente, resultado, modelo, tokens, latencia; sin contenido) | MySQL `agent_runs` | MENTOR | La persona (su historial); administración y auditoría | Mientras exista la institución | Operador |
| Llamadas a integraciones (Hacienda, Nager.Date, n8n) | MySQL `integration_runs`, `exchange_rates` | MENTOR y n8n | Administración | Sin datos personales | Operador |
| Recordatorios por correo (nombre, correo, títulos de pendientes) | n8n (en memoria durante la ejecución) y servidor SMTP | Workflow 2 | La propia persona | n8n guarda el historial de ejecuciones según su configuración | Operador |

## Qué recibe el proveedor de generación
El prompt del sistema (versionado en `backend/src/prompts/`), hasta 6 fragmentos (máximo 1800 caracteres cada uno) con título y página o sección, la pregunta y hasta 6 mensajes previos del mismo hilo. Se omiten los turnos que citaron fuentes retiradas. No se envían nombres, correos ni identificadores de cuenta.
- La pregunta y el historial salen sin cédulas, teléfonos, correos ni enlaces. Desde el ADR 0009, la **consulta al buscador** también: en modo Vertex esa consulta sale hacia Google y antes iba sin ocultar.
- El resumen de lección envía el cuerpo de la lección sin cédulas, teléfonos ni correos (ADR 0009).
- Las claves de evaluaciones y quizzes nunca salen hacia el proveedor: el servidor solo las usa para revisar que la respuesta del tutor no las revele.
- Con `AI_PROMPT_CACHE=on`, Anthropic guarda temporalmente en su caché el bloque marcado (la lección completa) según su política de prompt caching.

## Ampliación CRM y revisión de cumplimiento

| Categoría | Finalidad y acceso | Conservación y derechos |
| --- | --- | --- |
| Convocatoria/configuraciones | Administración institucional define curso, sede, política, ventanas y plazos; docentes solo convocatorias asignadas; auditoría agregados | Historial de versiones, sin metas ficticias |
| Contactos mínimos de prospecto | Admisiones; administración y docente explícitamente asignado; sin acceso automático de plataforma | Plazo institucional por convocatoria desde cierre; excepción justificada visible; casos de acceso/corrección/supresión con identidad verificada |
| Solicitudes, actividades y seguimientos | Trazabilidad operativa y atención; fechas, evidencia referenciada y notas limitadas | Eliminar texto libre/contactos por supresión; conservar hechos/vínculos mínimos sin identidad, revisar procesos abiertos y excepciones |
| Borradores/destinatario/contexto | Revisión humana en entidad funcional, nunca log técnico | Plazo institucional de borradores; se eliminan por supresión o baja; no hay colas de envío |
| Consentimientos de prospecto | Admisiones y promoción separados, versión/aceptación/revocación/evidencia externa | No prueban aceptación de cuenta; borrar referencias identificables en supresión y preservar hecho mínimo |
| Casos de privacidad | Referencia/fecha de verificación por operador institucional, derecho y resolución | Sin documento de identidad ni exportación persistida; acceso institucional auditado |
| Contexto de agente de admisiones | Proveedor AI_PROVIDER recibe etapa, condiciones/fechas/política autorizadas, sede/curso, canal/tono/objetivo enmascarados | Sin ficha, contactos, notas ni historial académico por defecto; condiciones de retención del proveedor deben ser aprobadas |
| Texto de cumplimiento | Apoyo a revisión antes de publicar | Patrones conocidos se sustituyen antes del payload; hallazgos no contienen el valor completo; no garantiza detectar todos los datos sensibles |

Exportación propia ampliada: incluye categorías CRM vinculadas y datos propios de estudio sin claves privadas ni datos de compañeros. Anonimización de cuenta revisa CRM en la misma transacción. Correcciones de contacto invalidan aprobación de borradores; la procedencia original de adquisición se conserva como categoría, con eventos de corrección. El operador debe revisar respaldos, copias y descargas ya entregadas; no hay eliminación automática de archivos fuera del sistema ni un plazo legal universal supuesto. Ver ADR 0006 y `docs/CRM.md`.

## Qué no se registra
El registro técnico (`ai_usage_events`, `agent_runs` y la línea `tutor.consulta` del servidor) no guarda credenciales, preguntas, respuestas ni contenido de documentos. Sí guarda la versión del prompt, el nivel y el modelo usados, si la respuesta vino de la caché, los tokens de caché del proveedor y el resultado de los guardrails como código (`pass`, `alert_<motivo>`, `blocked_<motivo>`). Las claves viven en `.env` (no versionado) o en ADC.

## Seguimiento institucional de plataforma (parcial)
`platform_crm_accounts` contiene necesidades y datos de seguimiento; `platform_crm_contacts` contiene nombre y datos profesionales. Finalidad: relación de servicio de MENTOR con instituciones existentes; origen: captura manual del operador de plataforma; acceso exclusivo de `platform_admin`. La política de conservación, corrección y supresión aún no está implementada ni aprobada. No ingresar contactos reales hasta completar esos controles.

## Retención automática
Una vez al día (`RETENTION_INTERVAL_MINUTES`), la instancia con el turno de tareas aplica las reglas anteriores. Con `0` en un plazo, esa regla no borra nada. Borrar una conversación también quita sus citas, así que el contador «usada en respuestas» del docente baja en consecuencia.
