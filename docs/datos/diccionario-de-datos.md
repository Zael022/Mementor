# Diccionario de datos de MENTOR AI

Generado por `backend/src/scripts/exportDataModel.js` desde una base aislada migrada: 117 tablas, 1246 columnas, 257 llaves foráneas. No contiene datos de personas.

## Gobernanza y bitácoras

### `agent_runs`

Bitácora de cada ejecución de un agente de IA (sin contenido).

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `institution_id` | `bigint unsigned` | Sí | FK → institutions.id | Referencia a institutions.id (llave foránea). |
| `user_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `course_id` | `bigint unsigned` | Sí | FK → courses.id | Referencia a courses.id (llave foránea). |
| `agent` | `varchar(40)` | No |  | Clave del agente de IA ejecutado. |
| `status` | `enum('running','completed','no_evidence','failed')` | No |  | Estado del registro. |
| `provider` | `varchar(40)` | Sí |  | Proveedor de IA. |
| `model` | `varchar(120)` | Sí |  | Modelo de IA utilizado. |
| `input_chars` | `int` | No |  | Caracteres de entrada enviados al agente. |
| `output_chars` | `int` | Sí |  | Caracteres de salida del agente. |
| `input_tokens` | `int` | Sí |  | Tokens de entrada informados por el proveedor. |
| `output_tokens` | `int` | Sí |  | Tokens de salida informados por el proveedor. |
| `latency_ms` | `int` | Sí |  | Duración en milisegundos. |
| `error_code` | `varchar(40)` | Sí |  | Código del error, si hubo. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |
| `prompt_version` | `varchar(80)` | Sí |  | Versión del prompt usado. |
| `model_tier` | `varchar(20)` | Sí |  | Nivel de modelo elegido por el router (rapido o avanzado). |
| `cache_hit` | `tinyint(1)` | No |  | Indica si se sirvió desde la caché (no cuenta para el límite). |
| `guard_outcome` | `varchar(40)` | Sí |  | Resultado de los guardrails de salida (pass, alert_… o blocked_…). |
| `cache_read_tokens` | `int` | Sí |  | Tokens leídos de la caché del proveedor. |
| `cache_write_tokens` | `int` | Sí |  | Tokens escritos en la caché del proveedor. |

### `audit_logs`

Bitácora de auditoría de acciones importantes.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `institution_id` | `bigint unsigned` | Sí | FK → institutions.id | Referencia a institutions.id (llave foránea). |
| `actor_id` | `bigint unsigned` | Sí | FK → users.id | Referencia a users.id (llave foránea). |
| `action` | `varchar(80)` | No |  | Acción registrada. |
| `resource_type` | `varchar(60)` | No |  | Tipo de recurso afectado. |
| `resource_id` | `bigint unsigned` | Sí |  | Identificador del recurso afectado. |
| `metadata_json` | `json` | Sí |  | Datos adicionales en JSON. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |

### `consent_records`

Aceptación de cada versión de términos y política de privacidad.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `user_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `document` | `enum('terms','privacy')` | No |  | Documento aceptado (términos o privacidad). |
| `version` | `varchar(20)` | No |  | Versión del documento. |
| `accepted_at` | `datetime` | No |  | Fecha y hora de aceptación. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `data_deletion_requests`

Solicitudes de baja, su procesamiento y lo que se conservó.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `user_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `institution_id` | `bigint unsigned` | Sí | FK → institutions.id | Referencia a institutions.id (llave foránea). |
| `status` | `enum('pending','completed','rejected')` | No |  | Estado del registro. |
| `reason` | `varchar(500)` | Sí |  | Motivo indicado por la persona. |
| `identity_confirmed_at` | `datetime` | No |  | Fecha en que se confirmó la identidad (contraseña). |
| `processed_at` | `datetime` | Sí |  | Fecha en que se procesó. |
| `processed_via` | `enum('app','n8n')` | Sí |  | Medio que procesó la baja (app o n8n). |
| `retained_summary` | `text` | Sí |  | Qué datos se conservan y por qué (obligación legal). |
| `notification_status` | `enum('sent','not_configured','failed')` | Sí |  | Estado del aviso enviado a la persona. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `exchange_rates`

Tipo de cambio de referencia del dólar por día y fuente.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `rate_date` | `date` | No | MUL | Fecha del tipo de cambio. |
| `source` | `varchar(30)` | No |  | Fuente del dato. |
| `buy` | `decimal(10,4)` | No |  | Tipo de cambio de compra (CRC por USD). |
| `sell` | `decimal(10,4)` | No |  | Tipo de cambio de venta (CRC por USD). |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `integration_runs`

Bitácora de llamadas a APIs externas y de entradas desde n8n.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `integration` | `varchar(40)` | No | MUL | Nombre de la integración (hacienda, nager, n8n). |
| `direction` | `enum('outbound','inbound')` | No |  | Dirección de la llamada (entrada o salida). |
| `status` | `enum('ok','error')` | No |  | Estado del registro. |
| `detail` | `varchar(255)` | Sí |  | Detalle legible del evento. |
| `latency_ms` | `int` | Sí |  | Duración en milisegundos. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `job_leases`

Turno de tareas periódicas entre instancias del servidor.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `name` | `varchar(60)` | No | PRI | Nombre. |
| `owner` | `varchar(64)` | Sí |  | Propietario del registro. |
| `expires_at` | `datetime(3)` | Sí |  | Fecha de vencimiento. |

### `notification_outbox`

Cola de avisos por correo de cambios del docente (Parte F): una fila por persona y evento, sin notas ni contenido privado.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `institution_id` | `bigint unsigned` | No | FK → institutions.id | Referencia a institutions.id (llave foránea). |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `user_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `category` | `enum('publications','dates','grades','classes')` | No |  | Categoría del aviso (publicaciones, fechas, calificaciones o clases). |
| `event` | `varchar(40)` | No |  | Evento que lo originó (por ejemplo assignment.published). |
| `item_type` | `varchar(30)` | No |  | Tipo del elemento del curso. |
| `item_id` | `bigint unsigned` | No |  | Identificador del elemento del curso. |
| `title` | `varchar(200)` | No |  | Título visible. |
| `link_path` | `varchar(300)` | No |  | Ruta de la aplicación a la que lleva el correo. |
| `dedupe_key` | `varchar(191)` | No | UNI | Huella única para no repetir el mismo aviso. |
| `status` | `enum('pending','sent','failed','not_configured','skipped')` | No | MUL | Estado del envío (pendiente, enviado, fallido, no configurado u omitido). |
| `attempts` | `int` | No |  | Intentos de envío registrados. |
| `available_at` | `datetime` | No |  | Desde cuándo se puede enviar (espera de reintento). |
| `sent_at` | `datetime` | Sí |  | Fecha y hora de envío. |
| `last_error` | `varchar(200)` | Sí |  | Último error registrado. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `notification_unsubscribe_tokens`

Enlaces de baja de avisos de un solo uso (solo el hash).

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `user_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `category` | `enum('publications','dates','grades','classes')` | No |  | Category. |
| `token_hash` | `char(64)` | No | UNI | Hash SHA-256 del token (nunca el token). |
| `expires_at` | `datetime` | No |  | Fecha de vencimiento. |
| `used_at` | `datetime` | Sí |  | Fecha en que se usó. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `rate_limit_hits`

Contadores compartidos de límites por IP (varias instancias).

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `rate_key` | `varchar(255)` | No | PRI | Clave del límite de solicitudes. |
| `hits` | `int` | No |  | Cantidad de solicitudes en la ventana. |
| `reset_at` | `datetime(3)` | No | MUL | Momento en que se reinicia el contador. |

### `reminder_deliveries`

Recordatorios diarios enviados o fallidos por persona y día (evita repetirlos al reintentar).

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `user_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `reminder_day` | `date` | No |  | Día del recordatorio (AAAA-MM-DD). |
| `status` | `enum('sent','failed')` | No |  | Estado del registro. |
| `attempts` | `int unsigned` | No |  | Intentos de envío registrados. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

## Tutor IA, fuentes e integraciones

### `ai_message_sources`

Citas de cada respuesta del tutor.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `message_id` | `bigint unsigned` | No | FK → ai_messages.id | Referencia a ai_messages.id (llave foránea). |
| `source_id` | `bigint unsigned` | No | FK → knowledge_sources.id | Referencia a knowledge_sources.id (llave foránea). |
| `source_version_id` | `bigint unsigned` | No | FK → source_versions.id | Referencia a source_versions.id (llave foránea). |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `position` | `int` | No |  | Orden dentro de su grupo. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |

### `ai_messages`

Mensajes de una conversación con el tutor.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `thread_id` | `bigint unsigned` | No | FK → ai_threads.id | Referencia a ai_threads.id (llave foránea). |
| `role` | `enum('user','assistant')` | No |  | Código del rol (FK a roles). |
| `content` | `text` | No |  | Texto del mensaje o contenido. |
| `citations_json` | `json` | Sí |  | Citas a los párrafos de la lección que respaldan la versión. |
| `grounded` | `tinyint(1)` | Sí |  | Indica si la respuesta se basó en evidencia. |
| `model` | `varchar(120)` | Sí |  | Modelo de IA utilizado. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |
| `kind` | `enum('answer','notice')` | No |  | Tipo de registro. |
| `notice_code` | `varchar(60)` | Sí |  | Código del aviso mostrado. |

### `ai_response_cache`

Respuestas reutilizables de agentes con entrada no personal (hoy, resúmenes de lección) por institución.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `cache_key` | `char(64)` | No | UNI | Huella de institución, agente, versión del prompt, modelo y entrada. |
| `institution_id` | `bigint unsigned` | No | FK → institutions.id | Referencia a institutions.id (llave foránea). |
| `agent` | `varchar(40)` | No |  | Clave del agente de IA ejecutado. |
| `prompt_version` | `varchar(80)` | No |  | Versión del prompt usado. |
| `model` | `varchar(120)` | No |  | Modelo de IA utilizado. |
| `source_ref` | `varchar(60)` | No | MUL | Fuente de la que salió la respuesta (por ejemplo lesson:12). |
| `output_json` | `json` | No |  | Respuesta validada que se reutiliza. |
| `hits` | `int unsigned` | No |  | Cantidad de solicitudes en la ventana. |
| `expires_at` | `datetime` | No | MUL | Fecha de vencimiento. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `ai_threads`

Conversaciones con el tutor.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `user_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `title` | `varchar(180)` | No |  | Título visible. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `ai_usage_events`

Consumo técnico del tutor (cuota, tokens, latencia).

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `institution_id` | `bigint unsigned` | No | FK → institutions.id | Referencia a institutions.id (llave foránea). |
| `user_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `course_id` | `bigint unsigned` | Sí | FK → courses.id | Referencia a courses.id (llave foránea). |
| `provider` | `varchar(30)` | Sí |  | Proveedor de IA. |
| `model` | `varchar(120)` | Sí |  | Modelo de IA utilizado. |
| `retrieval_mode` | `varchar(20)` | Sí |  | Modo de recuperación de pasajes. |
| `streamed` | `tinyint(1)` | No |  | Indica si la respuesta se transmitió en vivo. |
| `outcome` | `enum('reserved','completed','no_evidence','no_citations','invalid_format','provider_error','retrieval_error','cancelled','guard_blocked')` | No |  | Resultado de la operación. |
| `latency_ms` | `int` | Sí |  | Duración en milisegundos. |
| `input_tokens` | `int` | Sí |  | Tokens de entrada informados por el proveedor. |
| `output_tokens` | `int` | Sí |  | Tokens de salida informados por el proveedor. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |
| `prompt_version` | `varchar(80)` | Sí |  | Versión del prompt usado. |
| `model_tier` | `varchar(20)` | Sí |  | Nivel de modelo elegido por el router (rapido o avanzado). |
| `cache_hit` | `tinyint(1)` | No |  | Indica si se sirvió desde la caché (no cuenta para el límite). |
| `guard_outcome` | `varchar(40)` | Sí |  | Resultado de los guardrails de salida (pass, alert_… o blocked_…). |
| `cache_read_tokens` | `int` | Sí |  | Tokens leídos de la caché del proveedor. |
| `cache_write_tokens` | `int` | Sí |  | Tokens escritos en la caché del proveedor. |

### `ai_usage_monthly`

Resumen mensual del consumo de IA.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `institution_id` | `bigint unsigned` | No | FK → institutions.id | Referencia a institutions.id (llave foránea). |
| `month` | `char(7)` | No |  | Mes del resumen (AAAA-MM). |
| `provider` | `varchar(30)` | No |  | Proveedor de IA. |
| `model` | `varchar(120)` | No |  | Modelo de IA utilizado. |
| `outcome` | `varchar(30)` | No |  | Resultado de la operación. |
| `events` | `int` | No |  | Cantidad de eventos del periodo. |
| `input_tokens` | `bigint` | No |  | Tokens de entrada informados por el proveedor. |
| `output_tokens` | `bigint` | No |  | Tokens de salida informados por el proveedor. |
| `latency_ms_total` | `bigint` | No |  | Latencia acumulada en milisegundos. |

### `course_drive_links`

Carpetas de Drive vinculadas a un curso.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `institution_id` | `bigint unsigned` | No | FK → institutions.id | Referencia a institutions.id (llave foránea). |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `drive_folder_id` | `bigint unsigned` | No | FK → institution_drive_folders.id | Referencia a institution_drive_folders.id (llave foránea). |
| `status` | `enum('active','removed')` | No |  | Estado del registro. |
| `sync_state` | `enum('idle','running','interrupted','error')` | No |  | Estado de sincronización con Drive. |
| `sync_run_id` | `varchar(36)` | Sí |  | Sincronización que lo detectó. |
| `page_token` | `text` | Sí |  | Marcador de página de la API externa. |
| `files_listed` | `int` | No |  | Archivos encontrados en la sincronización. |
| `last_sync_started_at` | `datetime` | Sí |  | Inicio de la última sincronización. |
| `last_sync_completed_at` | `datetime` | Sí |  | Fin de la última sincronización. |
| `last_error` | `varchar(500)` | Sí |  | Último error registrado. |
| `created_by` | `bigint unsigned` | Sí | FK → users.id | Referencia a users.id (llave foránea). |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `course_rag_corpora`

Corpus de RAG Engine de cada curso.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `institution_id` | `bigint unsigned` | No | FK → institutions.id | Referencia a institutions.id (llave foránea). |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `corpus_name` | `varchar(300)` | Sí |  | Nombre del corpus en Vertex AI RAG Engine. |
| `operation_name` | `varchar(400)` | Sí |  | Nombre de la operación remota. |
| `status` | `enum('pending','creating','ready','error')` | No |  | Estado del registro. |
| `last_error` | `varchar(500)` | Sí |  | Último error registrado. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `institution_drive_folders`

Carpetas de Drive autorizadas por la institución.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `institution_id` | `bigint unsigned` | No | FK → institutions.id | Referencia a institutions.id (llave foránea). |
| `folder_id` | `varchar(128)` | No |  | Identificador de la carpeta de Google Drive. |
| `label` | `varchar(180)` | No |  | Etiqueta visible. |
| `status` | `enum('enabled','disabled')` | No |  | Estado del registro. |
| `created_by` | `bigint unsigned` | Sí | FK → users.id | Referencia a users.id (llave foránea). |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `knowledge_sources`

Fuentes del tutor (lecciones, materiales y Drive).

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `institution_id` | `bigint unsigned` | No | FK → institutions.id | Referencia a institutions.id (llave foránea). |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `origin` | `enum('lesson','material','drive')` | No |  | Origen del registro. |
| `source_key` | `varchar(180)` | No |  | Clave única de la fuente. |
| `lesson_id` | `bigint unsigned` | Sí | FK → lessons.id | Referencia a lessons.id (llave foránea). |
| `material_id` | `bigint unsigned` | Sí | FK → materials.id | Referencia a materials.id (llave foránea). |
| `drive_file_id` | `varchar(128)` | Sí |  | Identificador del archivo en Google Drive. |
| `title` | `varchar(200)` | No |  | Título visible. |
| `status` | `enum('active','retired')` | No |  | Estado del registro. |
| `retired_at` | `datetime` | Sí |  | Fecha de retiro. |
| `retire_reason` | `varchar(60)` | Sí |  | Motivo del retiro. |
| `active_version_id` | `bigint unsigned` | Sí |  | Versión vigente que usa el tutor. |
| `cleanup_status` | `enum('none','pending','done','error')` | No |  | Estado de la limpieza del archivo remoto. |
| `cleanup_attempts` | `int` | No |  | Intentos de limpieza del archivo remoto. |
| `cleanup_error` | `varchar(500)` | Sí |  | Último error de limpieza. |
| `created_by` | `bigint unsigned` | Sí | FK → users.id | Referencia a users.id (llave foránea). |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |
| `drive_link_id` | `bigint unsigned` | Sí | FK → course_drive_links.id | Referencia a course_drive_links.id (llave foránea). |
| `last_seen_run` | `varchar(36)` | Sí |  | Última sincronización en que se vio el archivo. |

### `source_versions`

Versiones indexadas de cada fuente.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `source_id` | `bigint unsigned` | No | FK → knowledge_sources.id | Referencia a knowledge_sources.id (llave foránea). |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `version_no` | `int` | No |  | Número de versión. |
| `content_hash` | `char(64)` | No |  | Huella SHA-256 del contenido para detectar cambios. |
| `state` | `enum('pending','processing','ready','error','superseded','retired')` | No | MUL | Estado del proceso. |
| `error_code` | `varchar(60)` | Sí |  | Código del error, si hubo. |
| `error_message` | `varchar(500)` | Sí |  | Mensaje de error sin datos personales. |
| `text_content` | `longtext` | No |  | Texto extraído para el tutor. |
| `char_count` | `int` | No |  | Cantidad de caracteres del texto. |
| `pages_json` | `json` | Sí |  | Páginas del documento (JSON). |
| `mime_type` | `varchar(120)` | Sí |  | Tipo de archivo (MIME). |
| `external_revision` | `varchar(120)` | Sí |  | Revisión del archivo en el sistema externo. |
| `gcs_uri` | `varchar(500)` | Sí |  | Ubicación del archivo en Cloud Storage. |
| `rag_file_name` | `varchar(400)` | Sí |  | Nombre del archivo en el corpus RAG. |
| `import_operation` | `varchar(400)` | Sí |  | Operación de importación en Vertex AI. |
| `import_attempts` | `int` | No |  | Intentos de importación al corpus. |
| `remote_cleanup` | `enum('none','pending','done','error')` | No | MUL | Indica si falta limpiar el archivo remoto. |
| `ready_at` | `datetime` | Sí |  | Fecha en que quedó lista para el tutor. |
| `created_by` | `bigint unsigned` | Sí | FK → users.id | Referencia a users.id (llave foránea). |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |
| `text_purged_at` | `datetime` | Sí |  | Fecha en que se depuró el texto. |

## Cursos y contenido

### `announcements`

Anuncios del curso (Novedades).

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `author_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `title` | `varchar(180)` | No |  | Título visible. |
| `body` | `text` | No |  | Texto del contenido. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `attendance_justifications`

Justificaciones de ausencias o tardías con comprobante (dato sensible) y su revisión (Parte I).

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `record_id` | `bigint unsigned` | No | FK → attendance_records.id | Referencia a attendance_records.id (llave foránea). |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `student_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `reason` | `varchar(500)` | No |  | Motivo indicado por la persona. |
| `file_name` | `varchar(200)` | Sí |  | Nombre original del archivo. |
| `stored_name` | `varchar(120)` | Sí |  | Nombre interno del archivo guardado. |
| `mime_type` | `varchar(120)` | Sí |  | Tipo de archivo (MIME). |
| `size_bytes` | `int` | Sí |  | Tamaño en bytes. |
| `status` | `enum('pending','accepted','rejected')` | No |  | Estado del registro. |
| `submitted_at` | `datetime` | No |  | Fecha de envío a revisión. |
| `reviewed_at` | `datetime` | Sí |  | Fecha de revisión. |
| `reviewed_by` | `bigint unsigned` | Sí | FK → users.id | Quién la revisó. |
| `rejection_reason` | `varchar(500)` | Sí |  | Motivo del rechazo (se ve en MENTOR, nunca en correos). |
| `file_purged_at` | `datetime` | Sí |  | Fecha en que se borró el comprobante por retención o baja. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `attendance_records`

Pase de lista oficial por estudiante y clase (Parte I); la entrada al enlace solo sugiere.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `institution_id` | `bigint unsigned` | No | FK → institutions.id | Referencia a institutions.id (llave foránea). |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `session_id` | `bigint unsigned` | Sí | FK → class_sessions.id | Referencia a class_sessions.id (llave foránea). |
| `roll_key` | `varchar(24)` | No |  | Clase del registro: s:<id de la clase> o d:<fecha> sin clase programada. |
| `class_date` | `date` | No |  | Fecha de la clase. |
| `student_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `status` | `enum('present','late','absent')` | No |  | Estado del registro. |
| `late_minutes` | `smallint` | Sí |  | Minutos de atraso (tardía). |
| `note` | `varchar(300)` | Sí |  | Note. |
| `recorded_by` | `bigint unsigned` | No | FK → users.id | Docente que pasó o editó la lista. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `campus_buildings`

Edificios de una sede, con accesibilidad (rampa, ascensor, baño accesible) e indicaciones.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `campus_id` | `bigint unsigned` | No | FK → campuses.id | Sede a la que pertenece. |
| `name` | `varchar(120)` | No |  | Nombre. |
| `latitude` | `decimal(9,6)` | Sí |  | Latitud (grados decimales, WGS84). |
| `longitude` | `decimal(10,6)` | Sí |  | Longitud (grados decimales, WGS84). |
| `directions` | `text` | Sí |  | Indicaciones escritas paso a paso. |
| `has_ramp` | `tinyint(1)` | No |  | Si tiene rampa. |
| `has_elevator` | `tinyint(1)` | No |  | Si tiene ascensor. |
| `has_accessible_restroom` | `tinyint(1)` | No |  | Si tiene baño accesible. |
| `photo_stored_name` | `varchar(64)` | Sí |  | Nombre interno aleatorio de la foto de la entrada. |
| `photo_file_name` | `varchar(255)` | Sí |  | Nombre original de la foto. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `campuses`

Sedes físicas de la institución (Parte E): dirección, coordenadas, horario e indicaciones.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `institution_id` | `bigint unsigned` | No | FK → institutions.id | Referencia a institutions.id (llave foránea). |
| `name` | `varchar(120)` | No |  | Nombre. |
| `address` | `varchar(300)` | No |  | Dirección escrita de la sede. |
| `latitude` | `decimal(9,6)` | No |  | Latitud (grados decimales, WGS84). |
| `longitude` | `decimal(10,6)` | No |  | Longitud (grados decimales, WGS84). |
| `opening_hours` | `varchar(300)` | Sí |  | Horario de atención. |
| `phone` | `varchar(40)` | Sí |  | Teléfono de contacto (opcional). |
| `access_notes` | `text` | Sí |  | Notas de acceso: entradas, parqueo y transporte público cercano. |
| `directions` | `text` | Sí |  | Indicaciones escritas paso a paso. |
| `photo_stored_name` | `varchar(64)` | Sí |  | Nombre interno aleatorio de la foto de la entrada. |
| `photo_file_name` | `varchar(255)` | Sí |  | Nombre original de la foto. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `catalog_ai_searches`

Uso de la búsqueda con IA por persona, sin el texto buscado; solo para el límite diario (Parte J4).

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `user_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `cache_hit` | `tinyint(1)` | No |  | Indica si se sirvió desde la caché (no cuenta para el límite). |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |

### `catalog_listings`

Ficha pública de un curso en el catálogo (Parte J2): la propone el docente, la publica la administración y la plataforma puede ocultarla.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `institution_id` | `bigint unsigned` | No | FK → institutions.id | Referencia a institutions.id (llave foránea). |
| `status` | `enum('draft','pending','published','rejected','hidden')` | No | MUL | Estado del registro. |
| `summary` | `varchar(300)` | No |  | Resumen corto. |
| `description` | `text` | No |  | Descripción. |
| `objectives` | `text` | No |  | Objetivos de aprendizaje. |
| `target_audience` | `varchar(300)` | No |  | A quién va dirigido. |
| `requirements` | `text` | Sí |  | Requisitos previos. |
| `modality` | `enum('virtual','in_person','hybrid')` | No |  | Modalidad: virtual, presencial o híbrida. |
| `campus_id` | `bigint unsigned` | Sí | FK → campuses.id | Sede a la que pertenece. |
| `language` | `varchar(10)` | No |  | Idioma. |
| `level` | `enum('beginner','intermediate','advanced')` | No |  | Nivel educativo. |
| `self_paced` | `tinyint(1)` | No |  | Indica si se lleva a ritmo propio, sin fechas. |
| `start_date` | `date` | Sí |  | Fecha de inicio. |
| `end_date` | `date` | Sí |  | End date. |
| `duration_hours` | `int` | Sí |  | Duración estimada en horas. |
| `capacity` | `int` | Sí |  | Cupo máximo (vacío = sin límite). |
| `price_amount` | `decimal(12,2)` | No |  | Precio (0 = gratis). |
| `currency` | `enum('CRC','USD')` | No |  | Moneda (CRC o USD). |
| `refund_policy` | `text` | Sí |  | Política de reembolso. |
| `submitted_by` | `bigint unsigned` | Sí | FK → users.id | Quién la envió a revisión. |
| `submitted_at` | `datetime` | Sí |  | Fecha de envío a revisión. |
| `reviewed_by` | `bigint unsigned` | Sí | FK → users.id | Quién la revisó. |
| `reviewed_at` | `datetime` | Sí |  | Fecha de revisión. |
| `review_note` | `varchar(500)` | Sí |  | Nota de la revisión. |
| `hidden_by` | `bigint unsigned` | Sí | FK → users.id | Quién la ocultó en la plataforma. |
| `hidden_at` | `datetime` | Sí |  | Fecha en que se ocultó. |
| `hidden_reason` | `varchar(500)` | Sí |  | Motivo de la moderación. |
| `published_at` | `datetime` | Sí |  | Fecha en que se publicó por primera vez (no cambia al editar; alimenta la búsqueda y el calendario). |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `catalog_search_cache`

Resultados de la búsqueda con IA guardados 24 h, sin persona (Parte J4).

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `cache_key` | `varchar(64)` | No | UNI | Huella de institución, agente, versión del prompt, modelo y entrada. |
| `result_json` | `text` | No |  | Resultado guardado en caché. |
| `expires_at` | `datetime` | No | MUL | Fecha de vencimiento. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |

### `catalog_search_misses`

Términos buscados sin resultados, agregados y sin persona (Parte J4).

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `term` | `varchar(100)` | No | UNI | Término buscado, normalizado. |
| `count` | `int` | No |  | Cantidad de veces. |
| `last_seen_at` | `datetime` | No |  | Última vez que ocurrió. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `class_sessions`

Clases en vivo programadas.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `topic_id` | `bigint unsigned` | Sí | FK → topics.id | Referencia a topics.id (llave foránea). |
| `title` | `varchar(180)` | No |  | Título visible. |
| `description` | `text` | Sí |  | Descripción. |
| `starts_at` | `datetime` | No |  | Fecha y hora de inicio. |
| `duration_minutes` | `int` | No |  | Duración en minutos. |
| `meeting_url` | `varchar(500)` | Sí |  | Enlace de la clase en vivo. |
| `recording_url` | `varchar(500)` | Sí |  | Enlace de la grabación. |
| `status` | `enum('scheduled','cancelled')` | No |  | Estado del registro. |
| `created_by` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |
| `recording_published_at` | `datetime` | Sí |  | Fecha en que se agregó la grabación de la clase. |
| `modality` | `enum('virtual','in_person','hybrid')` | No |  | Modalidad: virtual, presencial o híbrida. |
| `classroom_id` | `bigint unsigned` | Sí | FK → classrooms.id | Aula de la clase presencial o híbrida. |

### `classrooms`

Aulas de una sede (y opcionalmente de un edificio) donde se dan clases presenciales.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `campus_id` | `bigint unsigned` | No | FK → campuses.id | Sede a la que pertenece. |
| `building_id` | `bigint unsigned` | Sí | FK → campus_buildings.id | Edificio del aula (opcional). |
| `name` | `varchar(120)` | No |  | Nombre. |
| `floor` | `varchar(30)` | Sí |  | Piso del aula. |
| `capacity` | `int` | Sí |  | Cupo máximo (vacío = sin límite). |
| `directions` | `text` | Sí |  | Indicaciones escritas paso a paso. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `course_diagnostics`

Diagnóstico inicial de un curso: si está activo y su mensaje (Parte J5a).

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `enabled` | `tinyint(1)` | No |  | Enabled. |
| `intro` | `varchar(600)` | Sí |  | Mensaje de bienvenida. |
| `updated_by` | `bigint unsigned` | Sí | FK → users.id | Referencia a users.id (llave foránea). |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `course_teachers`

Relación N:M entre cursos y docentes.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `user_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `courses`

Cursos de una institución.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `institution_id` | `bigint unsigned` | No | FK → institutions.id | Referencia a institutions.id (llave foránea). |
| `code` | `varchar(40)` | No |  | Código único. |
| `title` | `varchar(180)` | No |  | Título visible. |
| `description` | `text` | Sí |  | Descripción. |
| `status` | `enum('draft','published','archived')` | No |  | Estado del registro. |
| `created_by` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |
| `audience` | `enum('internal','public')` | No |  | Público del curso: interno (institución) o público (catálogo). |
| `grade_legacy_locked` | `tinyint(1)` | No |  | grade legacy locked |

### `diagnostic_options`

Opciones de las preguntas del diagnóstico; la correcta nunca sale hacia quien responde (Parte J5a).

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `question_id` | `bigint unsigned` | No | FK → diagnostic_questions.id | Referencia a diagnostic_questions.id (llave foránea). |
| `body` | `varchar(500)` | No |  | Texto del contenido. |
| `is_correct` | `tinyint(1)` | No |  | Indica si la opción o respuesta es correcta. |
| `position` | `int` | No |  | Orden dentro de su grupo. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `diagnostic_questions`

Preguntas de conocimientos previos del diagnóstico, escritas o copiadas de una evaluación (Parte J5a).

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `module_id` | `bigint unsigned` | Sí | FK → modules.id | Referencia a modules.id (llave foránea). |
| `source_question_id` | `bigint unsigned` | Sí | FK → questions.id | Pregunta de evaluación de la que se copió. |
| `stem` | `varchar(1000)` | No |  | Enunciado de la pregunta. |
| `position` | `int` | No |  | Orden dentro de su grupo. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `diagnostic_responses`

Diagnóstico de cada persona: conocimientos previos por módulo (sin nota), preferencias, necesidades y plan sugerido (Parte J5a).

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `user_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `skipped` | `tinyint(1)` | No |  | Indica si la persona saltó el diagnóstico. |
| `answers_json` | `text` | Sí |  | Respuestas elegidas (pregunta y opción). |
| `module_scores_json` | `text` | Sí |  | Porcentaje de acierto por módulo (no afecta la nota). |
| `hours_per_week` | `int` | Sí |  | Horas por semana que la persona puede dedicar. |
| `pace` | `enum('relaxed','steady','intensive')` | Sí |  | Ritmo preferido: tranquilo, constante o intensivo. |
| `formats_json` | `text` | Sí |  | Formatos preferidos (solo ordenan; todos siguen disponibles). |
| `goals` | `varchar(500)` | Sí |  | Meta declarada (opcional). |
| `accessibility_needs` | `varchar(500)` | Sí |  | Apoyo de accesibilidad pedido (opcional; el docente solo ve el conteo). |
| `plan_json` | `text` | Sí |  | Plan sugerido en lenguaje claro. |
| `completed_at` | `datetime` | Sí |  | Fecha en que se completó. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `enrollments`

Relación N:M entre cursos y estudiantes (matrícula).

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `student_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `status` | `enum('active','withdrawn')` | No |  | Estado del registro. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |
| `source` | `enum('institution','catalog')` | No |  | Origen de la matrícula: la institución o el catálogo público. |

### `learning_activity_daily`

Tiempo activo por estudiante, curso y día (Parte B, agregado; sin eventos crudos).

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `institution_id` | `bigint unsigned` | No | FK → institutions.id | Referencia a institutions.id (llave foránea). |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `student_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `day` | `date` | No |  | Day. |
| `active_seconds` | `int` | No |  | Segundos activos (pestaña visible e interacción en los últimos 2 minutos). |
| `last_beat_at` | `datetime(3)` | Sí |  | Momento del último latido aceptado (para no contar más que el tiempo real). |
| `last_beat_id` | `varchar(40)` | Sí |  | Identificador del último latido (descarta repetidos). |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `lesson_activity_daily`

Tiempo activo por estudiante, lección y día (Parte B).

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `lesson_id` | `bigint unsigned` | No | FK → lessons.id | Referencia a lessons.id (llave foránea). |
| `student_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `day` | `date` | No |  | Day. |
| `active_seconds` | `int` | No |  | Segundos activos (pestaña visible e interacción en los últimos 2 minutos). |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `lesson_adaptations`

Versiones complementarias de una lección generadas con IA solo con su texto, con citas; visibles tras la aprobación del docente (Parte J5b).

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `lesson_id` | `bigint unsigned` | No | FK → lessons.id | Referencia a lessons.id (llave foránea). |
| `kind` | `enum('summary','outline','examples','glossary','simpler')` | No |  | Tipo de registro. |
| `content` | `text` | No |  | Texto del mensaje o contenido. |
| `citations_json` | `text` | No |  | Citas a los párrafos de la lección que respaldan la versión. |
| `status` | `enum('draft','approved','hidden')` | No |  | Estado del registro. |
| `source_hash` | `varchar(64)` | No |  | Huella del texto de la lección al generar (si cambia, la versión se oculta). |
| `prompt_version` | `varchar(80)` | No |  | Versión del prompt usado. |
| `model` | `varchar(120)` | Sí |  | Modelo de IA utilizado. |
| `generated_by` | `bigint unsigned` | Sí | FK → users.id | Quién la generó. |
| `generated_at` | `datetime` | No |  | Fecha de generación. |
| `reviewed_by` | `bigint unsigned` | Sí | FK → users.id | Quién la revisó. |
| `reviewed_at` | `datetime` | Sí |  | Fecha de revisión. |
| `views` | `int` | No |  | Vistas en agregado (sin persona). |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `lesson_comments`

Comentarios en las lecciones.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `lesson_id` | `bigint unsigned` | No | FK → lessons.id | Referencia a lessons.id (llave foránea). |
| `author_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `parent_id` | `bigint unsigned` | Sí | FK → lesson_comments.id | Referencia a lesson_comments.id (llave foránea). |
| `body` | `text` | No |  | Texto del contenido. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `lesson_progress`

Lecciones completadas por cada estudiante.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `student_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `lesson_id` | `bigint unsigned` | No | FK → lessons.id | Referencia a lessons.id (llave foránea). |
| `status` | `enum('completed')` | No |  | Estado del registro. |
| `completed_at` | `datetime` | No |  | Fecha en que se completó. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `lessons`

Lecciones de un tema (contenido en Markdown).

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `topic_id` | `bigint unsigned` | No | FK → topics.id | Referencia a topics.id (llave foránea). |
| `title` | `varchar(180)` | No |  | Título visible. |
| `body_md` | `mediumtext` | No |  | Contenido de la lección en Markdown. |
| `status` | `enum('draft','published')` | No |  | Estado del registro. |
| `position` | `int` | No |  | Orden dentro de su grupo. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |
| `video_url` | `varchar(500)` | Sí |  | Enlace de video. |
| `published_at` | `datetime` | Sí |  | Fecha en que se publicó por primera vez (no cambia al editar; alimenta la búsqueda y el calendario). |

### `library_books`

Libros de la biblioteca virtual (Parte G) con su licencia, fuente, revisión y contadores agregados.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `institution_id` | `bigint unsigned` | No | FK → institutions.id | Referencia a institutions.id (llave foránea). |
| `title` | `varchar(200)` | No |  | Título visible. |
| `authors` | `varchar(300)` | No |  | Autoría del libro. |
| `subject` | `varchar(80)` | Sí |  | Materia. |
| `level` | `varchar(80)` | Sí |  | Nivel educativo. |
| `language` | `varchar(40)` | No |  | Idioma. |
| `year` | `smallint` | Sí |  | Año de publicación. |
| `description` | `text` | Sí |  | Descripción. |
| `format` | `enum('pdf','epub')` | No |  | Formato del archivo (PDF o EPUB). |
| `file_stored_name` | `varchar(64)` | No |  | Nombre interno aleatorio del archivo. |
| `file_name` | `varchar(255)` | No |  | Nombre original del archivo. |
| `size_bytes` | `bigint` | No |  | Tamaño en bytes. |
| `cover_stored_name` | `varchar(64)` | Sí |  | Nombre interno de la portada. |
| `license` | `enum('public_domain','cc0','cc_by','cc_by_sa','cc_by_nc','cc_by_nc_sa','cc_by_nd','cc_by_nc_nd','open_textbook','institutional_own','institutional_license')` | No |  | Licencia declarada; sin licencia válida no se publica. |
| `license_notes` | `varchar(500)` | Sí |  | Notas de la licencia (por ejemplo, la atribución). |
| `source` | `varchar(500)` | Sí |  | Fuente del dato. |
| `allow_download` | `tinyint(1)` | No |  | Si la licencia permite descargarlo; si no, solo lectura en línea. |
| `status` | `enum('pending','published','rejected','archived')` | No |  | Estado del registro. |
| `submitted_by` | `bigint unsigned` | Sí | FK → users.id | Quién la envió a revisión. |
| `reviewed_by` | `bigint unsigned` | Sí | FK → users.id | Quién la revisó. |
| `reviewed_at` | `datetime` | Sí |  | Fecha de revisión. |
| `review_note` | `varchar(500)` | Sí |  | Nota de la revisión. |
| `read_count` | `int` | No |  | Lecturas (agregadas, sin saber quién). |
| `download_count` | `int` | No |  | Descargas (agregadas). |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `library_course_readings`

Libros asignados como lecturas de un curso.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `book_id` | `bigint unsigned` | No | FK → library_books.id | Libro. |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `assigned_by` | `bigint unsigned` | Sí | FK → users.id | Quién la asignó. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `library_reading_daily`

Segundos de lectura activa por día y curso, sin el libro.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `student_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `course_id` | `bigint unsigned` | Sí | FK → courses.id | Referencia a courses.id (llave foránea). |
| `scope_key` | `varchar(30)` | No |  | Curso de la lectura o «personal». |
| `day` | `date` | No |  | Day. |
| `reading_seconds` | `int` | No |  | Segundos de lectura activa. |
| `last_beat_id` | `varchar(40)` | Sí |  | Identificador del último latido (descarta repetidos). |
| `last_beat_at` | `datetime` | Sí |  | Momento del último latido aceptado (para no contar más que el tiempo real). |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `library_reading_progress`

Última posición de lectura de cada persona (solo la ve ella).

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `user_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `book_id` | `bigint unsigned` | No | FK → library_books.id | Libro. |
| `position` | `varchar(300)` | No |  | Orden dentro de su grupo. |
| `percent` | `decimal(5,2)` | Sí |  | Percent. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `materials`

Materiales del curso (archivos o enlaces).

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `lesson_id` | `bigint unsigned` | Sí | FK → lessons.id | Referencia a lessons.id (llave foránea). |
| `title` | `varchar(180)` | No |  | Título visible. |
| `kind` | `enum('link','file')` | No |  | Tipo de registro. |
| `url` | `varchar(500)` | Sí |  | Dirección web (HTTPS). |
| `file_name` | `varchar(200)` | Sí |  | Nombre original del archivo. |
| `stored_name` | `varchar(120)` | Sí |  | Nombre interno del archivo guardado. |
| `mime_type` | `varchar(120)` | Sí |  | Tipo de archivo (MIME). |
| `size_bytes` | `int` | Sí |  | Tamaño en bytes. |
| `content_sha256` | `char(64)` | Sí |  | Huella SHA-256 del archivo original para comprobar que una descarga o restauración es idéntica. |
| `uploaded_by` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `modules`

Módulos de un curso.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `title` | `varchar(180)` | No |  | Título visible. |
| `position` | `int` | No |  | Orden dentro de su grupo. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `payment_events`

Eventos del proveedor de pagos, cada uno procesado una sola vez (Parte J3).

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `payment_id` | `bigint unsigned` | Sí | FK → payments.id | Referencia a payments.id (llave foránea). |
| `provider` | `varchar(20)` | No | MUL | Proveedor de IA. |
| `event_id` | `varchar(80)` | No |  | Identificador del evento del proveedor (único). |
| `type` | `varchar(40)` | No |  | Tipo. |
| `outcome` | `varchar(40)` | No |  | Resultado de la operación. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |

### `payments`

Pagos de cursos del catálogo (Parte J3); sin datos de tarjeta.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `public_id` | `varchar(32)` | No | UNI | Identificador público del pago (va en los enlaces). |
| `listing_id` | `bigint unsigned` | No | FK → catalog_listings.id | Referencia a catalog_listings.id (llave foránea). |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `institution_id` | `bigint unsigned` | No | FK → institutions.id | Referencia a institutions.id (llave foránea). |
| `user_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `payer_email` | `varchar(254)` | Sí |  | Correo de la persona responsable que paga (solo menores). |
| `amount` | `decimal(12,2)` | No |  | Monto. |
| `currency` | `enum('CRC','USD')` | No |  | Moneda (CRC o USD). |
| `status` | `enum('pending','paid','failed','refunded','expired')` | No |  | Estado del registro. |
| `provider` | `varchar(20)` | No |  | Proveedor de IA. |
| `provider_ref` | `varchar(80)` | No | UNI | Referencia de la sesión en el proveedor. |
| `expires_at` | `datetime` | No |  | Fecha de vencimiento. |
| `paid_at` | `datetime` | Sí |  | Fecha del pago aprobado. |
| `failure_reason` | `varchar(120)` | Sí |  | Motivo del rechazo. |
| `refunded_at` | `datetime` | Sí |  | Fecha del reembolso. |
| `refund_reason` | `varchar(500)` | Sí |  | Motivo del reembolso. |
| `receipt_number` | `varchar(30)` | Sí | UNI | Número del recibo interno (no es factura electrónica). |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `refund_requests`

Solicitudes de reembolso que decide la administración (Parte J3).

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `payment_id` | `bigint unsigned` | No | FK → payments.id | Referencia a payments.id (llave foránea). |
| `user_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `reason` | `varchar(1000)` | No |  | Motivo indicado por la persona. |
| `status` | `enum('pending','approved','rejected')` | No |  | Estado del registro. |
| `decided_by` | `bigint unsigned` | Sí | FK → users.id | Quién decidió. |
| `decided_at` | `datetime` | Sí |  | Fecha de la decisión. |
| `decision_note` | `varchar(500)` | Sí |  | Nota de la decisión. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `session_attendance`

Asistencia a clases en vivo.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `session_id` | `bigint unsigned` | No | FK → class_sessions.id | Referencia a class_sessions.id (llave foránea). |
| `student_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `joined_at` | `datetime` | No |  | Fecha de ingreso a la clase. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `topic_prerequisites`

Relación N:M de prerrequisitos entre temas.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `topic_id` | `bigint unsigned` | No | FK → topics.id | Referencia a topics.id (llave foránea). |
| `prerequisite_topic_id` | `bigint unsigned` | No | FK → topics.id | Referencia a topics.id (llave foránea). |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `topics`

Temas de un módulo.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `module_id` | `bigint unsigned` | No | FK → modules.id | Referencia a modules.id (llave foránea). |
| `title` | `varchar(180)` | No |  | Título visible. |
| `learning_objective` | `varchar(500)` | Sí |  | Objetivo de aprendizaje. |
| `position` | `int` | No |  | Orden dentro de su grupo. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

## Evaluación y calificaciones

### `assessment_attempts`

Intentos de evaluación y su puntaje.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `assessment_id` | `bigint unsigned` | No | FK → assessments.id | Referencia a assessments.id (llave foránea). |
| `student_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `status` | `enum('in_progress','submitted')` | No |  | Estado del registro. |
| `score_pct` | `decimal(5,2)` | Sí |  | Porcentaje obtenido. |
| `earned_points` | `int` | Sí |  | Puntos obtenidos. |
| `total_points` | `int` | Sí |  | Puntaje total. |
| `submitted_at` | `datetime` | Sí |  | Fecha de envío a revisión. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |
| `penalty_pct` | `decimal(5,2)` | No |  | Penalización por salidas (% de la nota); la nota de las respuestas no cambia. |
| `final_score_pct` | `decimal(5,2)` | Sí |  | Nota final: nota de las respuestas menos la penalización. |
| `finished_by_exits` | `tinyint(1)` | No |  | Si el intento se finalizó por salidas de pestaña. |
| `rules_accepted_at` | `datetime` | Sí |  | Cuándo aceptó el estudiante las reglas de salida. |
| `last_beat_at` | `datetime` | Sí |  | Momento del último latido aceptado (para no contar más que el tiempo real). |
| `reopened_until` | `datetime` | Sí |  | Hasta cuándo está reabierto el intento. |
| `draft_answers` | `json` | Sí |  | Respuestas guardadas mientras se responde. |
| `exit_justification` | `varchar(1000)` | Sí |  | Justificación del estudiante sobre sus salidas. |
| `exits_confirmed_at` | `datetime` | Sí |  | Cuándo confirmó el docente la revisión. |

### `assessment_exit_exemptions`

Excepciones del control de salidas por estudiante (exento o más tolerancia).

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `assessment_id` | `bigint unsigned` | No | FK → assessments.id | Referencia a assessments.id (llave foránea). |
| `student_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `kind` | `enum('exempt','extra_tolerance')` | No |  | Tipo de registro. |
| `tolerance_seconds` | `smallint` | Sí |  | Tolerancia propia del estudiante. |
| `note` | `varchar(300)` | Sí |  | Note. |
| `created_by` | `bigint unsigned` | Sí | FK → users.id | Referencia a users.id (llave foránea). |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `assessments`

Evaluaciones con corrección automática.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `topic_id` | `bigint unsigned` | No | FK → topics.id | Referencia a topics.id (llave foránea). |
| `title` | `varchar(180)` | No |  | Título visible. |
| `status` | `enum('draft','published','closed')` | No |  | Estado del registro. |
| `passing_score` | `int` | No |  | Porcentaje mínimo para aprobar. |
| `max_attempts` | `int` | No |  | Intentos máximos permitidos. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |
| `published_at` | `datetime` | Sí |  | Fecha en que se publicó por primera vez (no cambia al editar; alimenta la búsqueda y el calendario). |
| `exit_mode` | `enum('off','log','penalize','penalize_finish')` | No |  | Control de salida de pestaña: desactivado, solo registrar, penalizar o penalizar y finalizar. |
| `exit_tolerance_seconds` | `smallint` | No |  | Salidas más cortas no cuentan. |
| `exit_scale` | `json` | Sí |  | Escala de consecuencias por salida (advertencia, porcentaje o finalizar). |
| `exit_fullscreen` | `tinyint(1)` | No |  | Si se pide pantalla completa (salir cuenta). |
| `exit_penalty_cap_pct` | `smallint` | No |  | Tope de la penalización total (% de la nota). |

### `assignment_submissions`

Entregas de tareas y su calificación.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `assignment_id` | `bigint unsigned` | No | FK → assignments.id | Referencia a assignments.id (llave foránea). |
| `student_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `body` | `text` | No |  | Texto del contenido. |
| `link_url` | `varchar(500)` | Sí |  | Enlace adjunto (HTTPS). |
| `submitted_at` | `datetime` | No |  | Fecha de envío a revisión. |
| `grade_points` | `int` | Sí |  | Puntos asignados por el docente. |
| `feedback` | `text` | Sí |  | Retroalimentación del docente. |
| `graded_by` | `bigint unsigned` | Sí | FK → users.id | Referencia a users.id (llave foránea). |
| `graded_at` | `datetime` | Sí |  | Fecha en que se calificó. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `assignments`

Tareas del curso.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `topic_id` | `bigint unsigned` | Sí | FK → topics.id | Referencia a topics.id (llave foránea). |
| `title` | `varchar(180)` | No |  | Título visible. |
| `instructions` | `text` | No |  | Instrucciones de la tarea. |
| `due_at` | `datetime` | Sí |  | Fecha límite. |
| `max_points` | `int` | No |  | Puntaje máximo. |
| `status` | `enum('draft','published')` | No |  | Estado del registro. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |
| `published_at` | `datetime` | Sí |  | Fecha en que se publicó por primera vez (no cambia al editar; alimenta la búsqueda y el calendario). |

### `attempt_answers`

Respuestas de cada intento.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `attempt_id` | `bigint unsigned` | No | FK → assessment_attempts.id | Referencia a assessment_attempts.id (llave foránea). |
| `question_id` | `bigint unsigned` | No | FK → questions.id | Referencia a questions.id (llave foránea). |
| `selected_option_id` | `bigint unsigned` | Sí | FK → question_options.id | Referencia a question_options.id (llave foránea). |
| `is_correct` | `tinyint(1)` | No |  | Indica si la opción o respuesta es correcta. |
| `earned_points` | `int` | No |  | Puntos obtenidos. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `attempt_exits`

Salidas de pestaña de un intento (Parte H): el navegador informa y el servidor decide si cuenta y su consecuencia.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `attempt_id` | `bigint unsigned` | No | FK → assessment_attempts.id | Referencia a assessment_attempts.id (llave foránea). |
| `client_event_id` | `varchar(40)` | No |  | Identificador del evento del navegador (evita contarlo dos veces). |
| `kind` | `enum('hidden','blur','fullscreen','gap','offline')` | No |  | Tipo de registro. |
| `started_at` | `datetime` | No |  | Fecha y hora de inicio. |
| `duration_seconds` | `int` | No |  | Duración de la salida en segundos. |
| `counted` | `tinyint(1)` | No |  | Si la salida contó. |
| `not_counted_reason` | `enum('tolerance','exempt','offline')` | Sí |  | Por qué no contó: tolerancia, excepción o sin conexión. |
| `consequence` | `enum('none','warning','penalty','finish')` | No |  | Consecuencia: ninguna, advertencia, penalización o finalizar. |
| `penalty_pct` | `decimal(5,2)` | No |  | Penalización por salidas (% de la nota); la nota de las respuestas no cambia. |
| `voided_at` | `datetime` | Sí |  | Cuándo se anuló. |
| `voided_by` | `bigint unsigned` | Sí | FK → users.id | Quién la anuló. |
| `void_reason` | `varchar(500)` | Sí |  | Motivo de la anulación. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `class_work_grades`

Notas de trabajo en clase por estudiante.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `item_id` | `bigint unsigned` | No | FK → class_work_items.id | Identificador del elemento del curso. |
| `student_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `points` | `decimal(6,2)` | No |  | Puntos asignados. |
| `feedback` | `varchar(1000)` | Sí |  | Retroalimentación del docente. |
| `graded_by` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `class_work_items`

Actividades de trabajo en clase.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `title` | `varchar(180)` | No |  | Título visible. |
| `max_points` | `int` | No |  | Puntaje máximo. |
| `work_date` | `date` | Sí |  | Fecha del trabajo en clase. |
| `created_by` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `course_grade_policies`

Pesos de la nota final y valores del bono por curso.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `assessments_weight` | `int` | No |  | Peso (%) de las evaluaciones en la nota final. |
| `assignments_weight` | `int` | No |  | Peso (%) de las tareas en la nota final. |
| `classwork_weight` | `int` | No |  | Peso (%) del trabajo en clase en la nota final. |
| `quiz_bonus` | `decimal(4,2)` | No |  | Puntos extra por quizzes perfectos (0,1 c/u). |
| `streak_day_bonus` | `decimal(4,2)` | No |  | Puntos por día de racha (0,09). |
| `bonus_cap` | `decimal(4,2)` | No |  | Tope de puntos extra que fija el docente. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `grade_bonus_events`

Bono ganado (quiz perfecto o día de racha), una vez por evento.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `student_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `kind` | `enum('quiz','streak_day')` | No |  | Tipo de registro. |
| `reference` | `varchar(40)` | No |  | Referencia externa. |
| `amount` | `decimal(5,2)` | No |  | Monto. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `question_options`

Opciones de respuesta (incluye la clave, nunca visible para el estudiante).

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `question_id` | `bigint unsigned` | No | FK → questions.id | Referencia a questions.id (llave foránea). |
| `body` | `varchar(500)` | No |  | Texto del contenido. |
| `is_correct` | `tinyint(1)` | No |  | Indica si la opción o respuesta es correcta. |
| `position` | `int` | No |  | Orden dentro de su grupo. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `questions`

Preguntas de una evaluación.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `assessment_id` | `bigint unsigned` | No | FK → assessments.id | Referencia a assessments.id (llave foránea). |
| `topic_id` | `bigint unsigned` | No | FK → topics.id | Referencia a topics.id (llave foránea). |
| `stem` | `text` | No |  | Enunciado de la pregunta. |
| `explanation` | `text` | Sí |  | Explicación de la respuesta correcta. |
| `points` | `int` | No |  | Puntos asignados. |
| `position` | `int` | No |  | Orden dentro de su grupo. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

## Operación

### `catalog_preferences`

Persistencia institucional de catalog preferences.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `user_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id. |
| `status` | `enum('pending','skipped','completed')` | No |  | status |
| `answers_json` | `json` | Sí |  | answers json |
| `created_at` | `datetime` | No |  | created at |
| `updated_at` | `datetime` | No |  | updated at |

### `course_grade_closures`

Persistencia institucional de course grade closures.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id. |
| `policy_json` | `json` | No |  | policy json |
| `closed_by` | `bigint unsigned` | Sí | FK → users.id | Referencia a users.id. |
| `closed_at` | `datetime` | No |  | closed at |
| `created_at` | `datetime` | No |  | created at |
| `updated_at` | `datetime` | No |  | updated at |

### `course_grade_snapshots`

Persistencia institucional de course grade snapshots.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `course_id` | `bigint unsigned` | No | FK → course_grade_closures.course_id | Referencia a course_grade_closures.course_id. |
| `student_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id. |
| `grade_json` | `json` | No |  | grade json |
| `created_at` | `datetime` | No |  | created at |
| `updated_at` | `datetime` | No |  | updated at |

## Retroalimentación, foros y convivencia

### `class_feedback`

Retroalimentación de una clase o lección con video (Parte C); sin autor: es anónima ante el docente.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `institution_id` | `bigint unsigned` | No | FK → institutions.id | Referencia a institutions.id (llave foránea). |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `session_id` | `bigint unsigned` | Sí | FK → class_sessions.id | Referencia a class_sessions.id (llave foránea). |
| `lesson_id` | `bigint unsigned` | Sí | FK → lessons.id | Referencia a lessons.id (llave foránea). |
| `rating` | `tinyint` | Sí |  | Valoración opcional de 1 a 5. |
| `categories` | `json` | No |  | Categorías marcadas (no entendí, ritmo, audio o video, ejemplos, me gustó, otro). |
| `video_second` | `int` | Sí |  | Segundo exacto del video señalado (solo contenido grabado). |
| `part_text` | `varchar(200)` | Sí |  | Tema o parte de la clase en vivo señalada. |
| `comment` | `varchar(1000)` | Sí |  | Comentario libre (máximo 1000 caracteres). |
| `editable_until` | `datetime` | No |  | Hasta cuándo el autor puede editarla o borrarla (48 h). |
| `hidden_at` | `datetime` | Sí |  | Fecha en que se ocultó. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `class_feedback_authors`

Vínculo protegido entre una retroalimentación y su autor (editar 48 h y apertura auditada de alertas); se borra a los 90 días.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `feedback_id` | `bigint unsigned` | No | FK → class_feedback.id | Referencia a class_feedback.id (llave foránea). |
| `student_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `target_key` | `varchar(24)` | No |  | Clase de la retroalimentación: s:<id de la clase> o l:<id de la lección> (una por estudiante). |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `forum_moderators`

Estudiantes o docentes que moderan su propia sala, designados por la dirección.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `institution_id` | `bigint unsigned` | No | FK → institutions.id | Referencia a institutions.id (llave foránea). |
| `user_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `audience` | `enum('students','teachers')` | No |  | Público del curso: interno (institución) o público (catálogo). |
| `designated_by` | `bigint unsigned` | Sí | FK → users.id | Quién designó a la persona moderadora. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `forum_posts`

Mensajes de un tema, con nombre visible dentro de la sala; ocultos o borrados no muestran su texto.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `topic_id` | `bigint unsigned` | No | FK → forum_topics.id | Referencia a forum_topics.id (llave foránea). |
| `room_id` | `bigint unsigned` | No | FK → forum_rooms.id | Referencia a forum_rooms.id (llave foránea). |
| `author_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `body` | `text` | No |  | Texto del contenido. |
| `edited_at` | `datetime` | Sí |  | Fecha de la última edición. |
| `deleted_at` | `datetime` | Sí |  | Fecha en que su autor lo borró. |
| `hidden_at` | `datetime` | Sí |  | Fecha en que se ocultó. |
| `hidden_by` | `bigint unsigned` | Sí | FK → users.id | Quién la ocultó en la plataforma. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `forum_reactions`

Reacciones «Me sirve» a mensajes (una por persona).

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `post_id` | `bigint unsigned` | No | FK → forum_posts.id | Referencia a forum_posts.id (llave foránea). |
| `user_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `forum_rooms`

Salas de foro separadas: estudiantes (de la institución o de un curso) y docentes (de la institución).

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `institution_id` | `bigint unsigned` | No | FK → institutions.id | Referencia a institutions.id (llave foránea). |
| `course_id` | `bigint unsigned` | Sí | FK → courses.id | Referencia a courses.id (llave foránea). |
| `audience` | `enum('students','teachers','learners')` | No |  | Público del curso: interno (institución) o público (catálogo). |
| `room_key` | `varchar(40)` | No | UNI | Clave única de la sala (institución o curso y grupo). |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `forum_sanctions`

Advertencias y suspensiones temporales de publicación en los foros.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `institution_id` | `bigint unsigned` | No | FK → institutions.id | Referencia a institutions.id (llave foránea). |
| `user_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `kind` | `enum('warning','suspension')` | No |  | Advertencia o suspensión temporal. |
| `until` | `datetime` | Sí |  | Hasta cuándo dura la suspensión. |
| `note` | `varchar(500)` | Sí |  | Note. |
| `seen_at` | `datetime` | Sí |  | Cuándo vio la persona el aviso. |
| `created_by` | `bigint unsigned` | Sí | FK → users.id | Referencia a users.id (llave foránea). |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `forum_topics`

Temas de una sala de foro.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `room_id` | `bigint unsigned` | No | FK → forum_rooms.id | Referencia a forum_rooms.id (llave foránea). |
| `author_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `title` | `varchar(160)` | No |  | Título visible. |
| `last_post_at` | `datetime` | No |  | Fecha del último mensaje del tema. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `safety_alerts`

Alertas de convivencia (reporte, marca automática o moderación): la bandeja no muestra contenido; abrirlas queda auditado.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `institution_id` | `bigint unsigned` | No | FK → institutions.id | Referencia a institutions.id (llave foránea). |
| `source` | `enum('report','automatic','moderation')` | No |  | Origen: reporte, marca automática o moderación. |
| `category` | `enum('threat_violence','harassment','discrimination','sexual','self_harm','personal_data','academic_fraud','other')` | No |  | Categoría grave (amenazas, acoso, discriminación, sexual, autolesión, datos personales, fraude u otro). |
| `urgent` | `tinyint(1)` | No |  | Si es urgente (autolesión o violencia): avisa de inmediato a la dirección. |
| `target_type` | `enum('forum_post','class_feedback')` | No | MUL | Tipo de contenido señalado (mensaje del foro o retroalimentación). |
| `target_id` | `bigint unsigned` | No |  | Identificador del contenido señalado. |
| `place_label` | `varchar(200)` | No |  | Lugar legible, sin contenido (sala o clase). |
| `reporter_id` | `bigint unsigned` | Sí | FK → users.id | Quién reportó u ocultó (vacío si fue automática). |
| `report_reason` | `varchar(500)` | Sí |  | Motivo escrito del reporte. |
| `status` | `enum('open','in_review','closed')` | No |  | Estado: nueva, en revisión o cerrada. |
| `opened_by` | `bigint unsigned` | Sí | FK → users.id | Quién abrió la alerta (la apertura queda en la bitácora). |
| `opened_at` | `datetime` | Sí |  | Cuándo se abrió por primera vez. |
| `closed_by` | `bigint unsigned` | Sí | FK → users.id | Quién la cerró. |
| `closed_at` | `datetime` | Sí |  | Cuándo se cerró. |
| `closing_note` | `varchar(500)` | Sí |  | Nota de cierre. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

## Quizzes, racha y aprendizaje

### `course_streaks`

Racha actual y mejor racha por curso.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `student_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `current_days` | `int` | No |  | Días seguidos de la racha actual. |
| `best_days` | `int` | No |  | Mejor racha alcanzada (días). |
| `last_day` | `date` | Sí |  | Último día con práctica cumplida. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `daily_practice_answers`

Respuestas de la práctica diaria.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `practice_id` | `bigint unsigned` | No | FK → daily_practices.id | Referencia a daily_practices.id (llave foránea). |
| `question_id` | `bigint unsigned` | No | FK → quick_quiz_questions.id | Referencia a quick_quiz_questions.id (llave foránea). |
| `option_id` | `bigint unsigned` | Sí | FK → quick_quiz_options.id | Referencia a quick_quiz_options.id (llave foránea). |
| `is_correct` | `tinyint(1)` | No |  | Indica si la opción o respuesta es correcta. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `daily_practices`

Práctica diaria de 5 preguntas por estudiante y curso.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `student_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `practice_day` | `date` | No |  | Día de la práctica. |
| `question_ids` | `json` | No |  | Preguntas asignadas (JSON). |
| `answered_count` | `int` | No |  | Cantidad de preguntas respondidas. |
| `completed_at` | `datetime` | Sí |  | Fecha en que se completó. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `learning_recommendations`

Recomendaciones de estudio generadas por reglas.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `student_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `topic_id` | `bigint unsigned` | No | FK → topics.id | Referencia a topics.id (llave foránea). |
| `next_topic_id` | `bigint unsigned` | Sí | FK → topics.id | Referencia a topics.id (llave foránea). |
| `type` | `enum('reinforce','practice','advance')` | No |  | Tipo. |
| `reason` | `varchar(500)` | No |  | Motivo indicado por la persona. |
| `status` | `enum('active','replaced','dismissed')` | No |  | Estado del registro. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `memory_games`

Partidas de Parejas (práctica del módulo sin nota ni bono): el tablero vive solo en el servidor.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `institution_id` | `bigint unsigned` | No | FK → institutions.id | Referencia a institutions.id (llave foránea). |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `module_id` | `bigint unsigned` | No | FK → modules.id | Referencia a modules.id (llave foránea). |
| `student_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `status` | `enum('in_progress','finished')` | No |  | Estado de la partida (en curso o terminada). |
| `pair_count` | `tinyint unsigned` | No |  | Cantidad de parejas del tablero (3 a 8). |
| `board` | `json` | No |  | Tablero de la partida: cartas, textos y parejas (solo en el servidor). |
| `matched_pairs` | `tinyint unsigned` | No |  | Parejas encontradas. |
| `attempts` | `smallint unsigned` | No |  | Intentos de la partida (cada par de cartas comparadas). |
| `started_at` | `datetime(3)` | No |  | Fecha y hora de inicio. |
| `finished_at` | `datetime(3)` | Sí |  | Fecha y hora de finalización. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `quick_quiz_options`

Opciones de un quiz rápido.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `question_id` | `bigint unsigned` | No | FK → quick_quiz_questions.id | Referencia a quick_quiz_questions.id (llave foránea). |
| `body` | `varchar(200)` | No |  | Texto del contenido. |
| `is_correct` | `tinyint(1)` | No |  | Indica si la opción o respuesta es correcta. |
| `position` | `int` | No |  | Orden dentro de su grupo. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `quick_quiz_questions`

Preguntas de un quiz rápido (banco de la práctica diaria).

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `quiz_id` | `bigint unsigned` | No | FK → quick_quizzes.id | Referencia a quick_quizzes.id (llave foránea). |
| `prompt` | `varchar(500)` | No |  | Enunciado de la pregunta. |
| `position` | `int` | No |  | Orden dentro de su grupo. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `quick_quizzes`

Quizzes rápidos con tiempo por pregunta.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `title` | `varchar(180)` | No |  | Título visible. |
| `status` | `enum('draft','published','archived')` | No |  | Estado del registro. |
| `seconds_per_question` | `int` | No |  | Segundos por pregunta del quiz. |
| `created_by` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |
| `published_at` | `datetime` | Sí |  | Fecha en que se publicó por primera vez (no cambia al editar; alimenta la búsqueda y el calendario). |

### `quiz_play_answers`

Respuestas de una partida con el momento medido por el servidor.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `play_id` | `bigint unsigned` | No | FK → quiz_plays.id | Referencia a quiz_plays.id (llave foránea). |
| `question_id` | `bigint unsigned` | No | FK → quick_quiz_questions.id | Referencia a quick_quiz_questions.id (llave foránea). |
| `option_id` | `bigint unsigned` | Sí | FK → quick_quiz_options.id | Referencia a quick_quiz_options.id (llave foránea). |
| `shown_at` | `datetime(3)` | No |  | Fecha en que se mostró. |
| `answered_at` | `datetime(3)` | Sí |  | Fecha y hora de la respuesta. |
| `is_correct` | `tinyint(1)` | Sí |  | Indica si la opción o respuesta es correcta. |
| `points` | `int` | No |  | Puntos asignados. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `quiz_plays`

Partidas de un estudiante.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `quiz_id` | `bigint unsigned` | No | FK → quick_quizzes.id | Referencia a quick_quizzes.id (llave foránea). |
| `student_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `status` | `enum('in_progress','finished')` | No |  | Estado del registro. |
| `total_questions` | `int` | No |  | Cantidad total de preguntas. |
| `correct_count` | `int` | No |  | Cantidad de respuestas correctas. |
| `score` | `int` | No |  | Puntaje obtenido. |
| `perfect` | `tinyint(1)` | No |  | Indica si el quiz se respondió completo y sin errores. |
| `finished_at` | `datetime` | Sí |  | Fecha y hora de finalización. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `study_plan_items`

Sesiones de un plan de estudio.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `study_plan_id` | `bigint unsigned` | No | FK → study_plans.id | Referencia a study_plans.id (llave foránea). |
| `topic_id` | `bigint unsigned` | No | FK → topics.id | Referencia a topics.id (llave foránea). |
| `kind` | `enum('learn','reinforce','practice','review')` | No |  | Tipo de registro. |
| `description` | `varchar(300)` | No |  | Descripción. |
| `minutes` | `smallint` | No |  | Minutos planificados. |
| `scheduled_date` | `date` | No |  | Fecha programada. |
| `position` | `int` | No |  | Orden dentro de su grupo. |
| `status` | `enum('pending','done','skipped')` | No |  | Estado del registro. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `study_plans`

Planes de estudio del estudiante.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `student_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `title` | `varchar(180)` | No |  | Título visible. |
| `start_date` | `date` | No |  | Fecha de inicio. |
| `target_date` | `date` | No |  | Fecha objetivo. |
| `minutes_per_session` | `smallint` | No |  | Minutos por sesión de estudio. |
| `study_days` | `varchar(20)` | No |  | Días de la semana para estudiar. |
| `time_zone` | `varchar(64)` | No |  | Zona horaria. |
| `unscheduled_minutes` | `int` | No |  | Minutos sin asignar del plan. |
| `status` | `enum('active','archived')` | No |  | Estado del registro. |
| `algorithm_version` | `varchar(40)` | No |  | Versión del algoritmo de repaso espaciado. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `topic_mastery`

Dominio estimado por tema y estudiante.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `student_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `topic_id` | `bigint unsigned` | No | FK → topics.id | Referencia a topics.id (llave foránea). |
| `mastery_score` | `decimal(4,3)` | No |  | Dominio del tema (0 a 100). |
| `evidence_count` | `int` | No |  | Cantidad de pasajes usados como evidencia. |
| `algorithm_version` | `varchar(40)` | No |  | Versión del algoritmo de repaso espaciado. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `topic_review_logs`

Historial de repasos.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `review_id` | `bigint unsigned` | No | FK → topic_reviews.id | Referencia a topic_reviews.id (llave foránea). |
| `grade` | `tinyint` | No |  | Nota obtenida. |
| `source` | `enum('assessment','self')` | No |  | Fuente del dato. |
| `elapsed_days` | `decimal(9,3)` | No |  | Días transcurridos desde el último repaso. |
| `scheduled_days` | `int` | No |  | Días hasta el próximo repaso. |
| `reviewed_at` | `datetime` | No |  | Fecha de revisión. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |

### `topic_reviews`

Programación del repaso espaciado (FSRS) por tema.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `student_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `topic_id` | `bigint unsigned` | No | FK → topics.id | Referencia a topics.id (llave foránea). |
| `stability` | `decimal(9,3)` | No |  | Estabilidad del recuerdo (repaso espaciado). |
| `difficulty` | `decimal(5,3)` | No |  | Dificultad estimada del tema para el estudiante. |
| `due_at` | `datetime` | No |  | Fecha límite. |
| `last_reviewed_at` | `datetime` | No |  | Fecha del último repaso. |
| `reps` | `int` | No |  | Repeticiones del repaso espaciado. |
| `lapses` | `int` | No |  | Veces que se olvidó el tema. |
| `last_grade` | `tinyint` | No |  | Última calificación del repaso. |
| `algorithm_version` | `varchar(40)` | No |  | Versión del algoritmo de repaso espaciado. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

## Admisiones CRM

### `crm_admission_cycles`

Convocatorias de admisión de una institución, ligadas a un curso, con su política versionada.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `institution_id` | `bigint unsigned` | No | FK → institutions.id | Referencia a institutions.id (llave foránea). |
| `course_id` | `bigint unsigned` | No | FK → courses.id | Referencia a courses.id (llave foránea). |
| `name` | `varchar(180)` | No |  | Nombre. |
| `campus` | `varchar(120)` | No |  | Campus. |
| `starts_at` | `datetime` | No |  | Fecha y hora de inicio. |
| `ends_at` | `datetime` | No |  | Ends (fecha). |
| `status` | `varchar(20)` | No |  | Estado del registro. |
| `version` | `int` | No |  | Versión del documento. |
| `config_json` | `json` | No |  | Config json. |
| `config_history` | `json` | No |  | Config history. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `crm_applications`

Solicitud de una persona a una convocatoria: etapa, estado, responsable y conversión en matrícula.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `institution_id` | `bigint unsigned` | No | FK → institutions.id | Referencia a institutions.id (llave foránea). |
| `prospect_id` | `bigint unsigned` | No | FK → crm_prospects.id | Referencia a crm_prospects.id (llave foránea). |
| `cycle_id` | `bigint unsigned` | No | FK → crm_admission_cycles.id | Referencia a crm_admission_cycles.id (llave foránea). |
| `stage` | `varchar(30)` | No |  | Stage. |
| `status` | `varchar(25)` | No |  | Estado del registro. |
| `responsible_id` | `bigint unsigned` | Sí | FK → users.id | Referencia a users.id (llave foránea). |
| `version` | `int` | No |  | Versión del documento. |
| `last_stage_changed_at` | `datetime` | No |  | Last stage changed (fecha). |
| `last_contact_at` | `datetime` | Sí |  | Last contact (fecha). |
| `reviewed_at` | `datetime` | Sí |  | Fecha de revisión. |
| `config_version` | `int` | No |  | Config version. |
| `config_json` | `json` | No |  | Config json. |
| `activity_json` | `json` | No |  | Activity json. |
| `enrollment_id` | `bigint unsigned` | Sí | FK → enrollments.id | Referencia a enrollments.id (llave foránea). |
| `conversion_kind` | `varchar(25)` | Sí |  | Conversion kind. |
| `converted_at` | `datetime` | Sí |  | Converted (fecha). |
| `retention_exception` | `varchar(300)` | Sí |  | Retention exception. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |
| `acquisition_origin` | `varchar(80)` | Sí |  | Acquisition origin. |
| `closed_at` | `datetime` | Sí |  | Cuándo se cerró. |

### `crm_consent_records`

Evidencia de los consentimientos de una persona interesada por finalidad.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `institution_id` | `bigint unsigned` | No | FK → institutions.id | Referencia a institutions.id (llave foránea). |
| `prospect_id` | `bigint unsigned` | No | FK → crm_prospects.id | Referencia a crm_prospects.id (llave foránea). |
| `purpose` | `varchar(30)` | No |  | Purpose. |
| `document_version` | `varchar(40)` | No |  | Document version. |
| `evidence_ref` | `varchar(200)` | No |  | Evidence ref. |
| `origin` | `varchar(80)` | No |  | Origen del registro. |
| `accepted_at` | `datetime` | No |  | Fecha y hora de aceptación. |
| `revoked_at` | `datetime` | Sí |  | Fecha en que se revocó. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `crm_followups`

Seguimientos programados de una solicitud y su resultado.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `institution_id` | `bigint unsigned` | No | FK → institutions.id | Referencia a institutions.id (llave foránea). |
| `application_id` | `bigint unsigned` | No | FK → crm_applications.id | Referencia a crm_applications.id (llave foránea). |
| `responsible_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `due_at` | `datetime` | No |  | Fecha límite. |
| `type` | `varchar(30)` | No |  | Tipo. |
| `status` | `varchar(20)` | No |  | Estado del registro. |
| `note` | `varchar(500)` | Sí |  | Note. |
| `result` | `varchar(300)` | Sí |  | Result. |
| `completed_at` | `datetime` | Sí |  | Fecha en que se completó. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `crm_message_drafts`

Borradores de mensajes de admisiones (manuales o del agente) pendientes de revisión humana.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `institution_id` | `bigint unsigned` | No | FK → institutions.id | Referencia a institutions.id (llave foránea). |
| `application_id` | `bigint unsigned` | No | FK → crm_applications.id | Referencia a crm_applications.id (llave foránea). |
| `author_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `approver_id` | `bigint unsigned` | Sí | FK → users.id | Referencia a users.id (llave foránea). |
| `agent_run_id` | `bigint unsigned` | Sí | FK → agent_runs.id | Referencia a agent_runs.id (llave foránea). |
| `text` | `text` | No |  | Text. |
| `channel` | `varchar(20)` | No |  | Channel. |
| `recipient` | `varchar(190)` | No |  | Recipient. |
| `status` | `varchar(20)` | No |  | Estado del registro. |
| `version` | `int` | No |  | Versión del documento. |
| `context_hash` | `varchar(64)` | No |  | Context hash. |
| `context_json` | `json` | No |  | Context json. |
| `approved_at` | `datetime` | Sí |  | Fecha de aprobación. |
| `approved_version` | `int` | Sí |  | Approved version. |
| `source` | `varchar(20)` | No |  | Fuente del dato. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `crm_privacy_cases`

Solicitudes de derechos sobre datos (acceso, corrección, supresión) de personas interesadas.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `institution_id` | `bigint unsigned` | No | FK → institutions.id | Referencia a institutions.id (llave foránea). |
| `prospect_id` | `bigint unsigned` | No | FK → crm_prospects.id | Referencia a crm_prospects.id (llave foránea). |
| `actor_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `action` | `varchar(20)` | No |  | Acción registrada. |
| `verification_ref` | `varchar(200)` | No |  | Verification ref. |
| `verified_at` | `datetime` | No |  | Verified (fecha). |
| `reason` | `varchar(300)` | No |  | Motivo indicado por la persona. |
| `completed_at` | `datetime` | No |  | Fecha en que se completó. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `crm_prospects`

Personas interesadas en una convocatoria (contacto, origen y consentimiento); se anonimizan al cerrar.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `institution_id` | `bigint unsigned` | No | FK → institutions.id | Referencia a institutions.id (llave foránea). |
| `name` | `varchar(120)` | No |  | Nombre. |
| `email` | `varchar(190)` | Sí |  | Correo electrónico (único). |
| `phone` | `varchar(30)` | Sí |  | Teléfono de contacto (opcional). |
| `origin` | `varchar(80)` | No |  | Origen del registro. |
| `utm_json` | `json` | Sí |  | Utm json. |
| `user_id` | `bigint unsigned` | Sí | FK → users.id | Referencia a users.id (llave foránea). |
| `anonymized_at` | `datetime` | Sí |  | Fecha en que se anonimizó la cuenta tras la baja. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `crm_stage_events`

Historial de cambios de etapa de una solicitud (quién, cuándo y por qué).

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `institution_id` | `bigint unsigned` | No | FK → institutions.id | Referencia a institutions.id (llave foránea). |
| `application_id` | `bigint unsigned` | No | FK → crm_applications.id | Referencia a crm_applications.id (llave foránea). |
| `from_stage` | `varchar(30)` | Sí |  | From stage. |
| `to_stage` | `varchar(30)` | No |  | To stage. |
| `kind` | `varchar(25)` | No |  | Tipo de registro. |
| `reason` | `varchar(500)` | No |  | Motivo indicado por la persona. |
| `actor_id` | `bigint unsigned` | Sí | FK → users.id | Referencia a users.id (llave foránea). |
| `effective_at` | `datetime` | No |  | Effective (fecha). |
| `recorded_at` | `datetime` | No |  | Recorded (fecha). |
| `metadata_json` | `json` | Sí |  | Datos adicionales en JSON. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

## Seguridad e identidad

### `email_changes`

Cambios de correo pendientes de confirmar desde la nueva dirección (solo el hash del token).

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `user_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `new_email` | `varchar(190)` | No |  | Correo nuevo que se aplica al confirmar el enlace. |
| `token_hash` | `char(64)` | No | UNI | Hash SHA-256 del token (nunca el token). |
| `expires_at` | `datetime` | No |  | Fecha de vencimiento. |
| `used_at` | `datetime` | Sí |  | Fecha en que se usó. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `email_verifications`

Enlaces para confirmar el correo de las cuentas personales (Parte J1; solo el hash del token).

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `user_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `token_hash` | `char(64)` | No | UNI | Hash SHA-256 del token (nunca el token). |
| `expires_at` | `datetime` | No |  | Fecha de vencimiento. |
| `used_at` | `datetime` | Sí |  | Fecha en que se usó. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `guardian_consents`

Autorizaciones de la persona responsable de quien tiene de 13 a 17 años (Parte J1).

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `user_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `guardian_email` | `varchar(190)` | No |  | Correo de la persona responsable. |
| `token_hash` | `char(64)` | No | UNI | Hash SHA-256 del token (nunca el token). |
| `expires_at` | `datetime` | No |  | Fecha de vencimiento. |
| `approved_at` | `datetime` | Sí |  | Fecha de aprobación. |
| `policy_version` | `varchar(20)` | No |  | Versión de la política aceptada. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `institutions`

Instituciones educativas (aislamiento de datos) y sus topes de uso.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `name` | `varchar(150)` | No |  | Nombre. |
| `slug` | `varchar(100)` | No | UNI | Identificador legible en URL. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |
| `status` | `enum('active','inactive')` | No |  | Estado del registro. |
| `max_documents` | `int` | Sí |  | Máximo de documentos de la institución. |
| `ai_daily_question_limit` | `int` | Sí |  | Límite diario de preguntas al tutor por estudiante. |
| `justification_days` | `smallint` | No |  | Días hábiles para justificar una ausencia o tardía. |
| `safety_protocol` | `text` | Sí |  | Protocolo de la institución ante alertas urgentes (por ejemplo, el del MEP). |
| `grade_scale` | `int` | No |  | grade scale |
| `grade_rounding` | `varchar(12)` | No |  | grade rounding |
| `grade_passing_pct` | `decimal(5,2)` | No |  | grade passing pct |

### `password_resets`

Enlaces de un solo uso para restablecer la contraseña (solo el hash del token).

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `user_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `token_hash` | `char(64)` | No | UNI | Hash SHA-256 del token (nunca el token). |
| `expires_at` | `datetime` | No |  | Fecha de vencimiento. |
| `used_at` | `datetime` | Sí |  | Fecha en que se usó. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `roles`

Catálogo de roles del sistema (seguridad).

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `code` | `varchar(30)` | No | PRI | Código único. |
| `name` | `varchar(80)` | No |  | Nombre. |
| `description` | `varchar(255)` | No |  | Descripción. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `user_preferences`

Preferencias de apariencia, accesibilidad y metas de cada persona.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `user_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `theme` | `enum('system','light','dark')` | No |  | Tema visual preferido. |
| `text_scale` | `smallint` | No |  | Tamaño de texto preferido. |
| `high_contrast` | `tinyint(1)` | No |  | Preferencia de alto contraste. |
| `reduced_motion` | `tinyint(1)` | No |  | Preferencia de movimiento reducido. |
| `reading_spacing` | `tinyint(1)` | No |  | Preferencia de espaciado de lectura. |
| `underline_links` | `tinyint(1)` | No |  | Preferencia de enlaces subrayados. |
| `time_zone` | `varchar(64)` | Sí |  | Zona horaria. |
| `daily_goal_minutes` | `smallint` | Sí |  | Meta diaria de estudio en minutos. |
| `practice_size` | `tinyint` | No |  | Cantidad de preguntas de la práctica diaria. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |
| `email_reminders` | `tinyint(1)` | No |  | Si la persona quiere recibir recordatorios por correo. |
| `show_mascots` | `tinyint(1)` | No |  | Si la persona quiere ver a Orbi y Pausa. |
| `show_big_celebrations` | `tinyint(1)` | No |  | Si quiere celebraciones grandes (confeti y stickers) al subir de rango o terminar un módulo. |
| `pausa_walks` | `tinyint(1)` | No |  | Si Pausa puede pasear por la pantalla (apagado se queda quieto en una esquina). |
| `pausa_hidden_on` | `date` | Sí |  | Día local en que la persona escondió a Pausa «por hoy»; deja de valer al día siguiente. |
| `notify_publications` | `enum('immediate','daily','never')` | No |  | Frecuencia de avisos por correo de publicaciones (inmediato, resumen diario o nunca). |
| `notify_dates` | `enum('immediate','daily','never')` | No |  | Frecuencia de avisos de cambios de fechas e instrucciones. |
| `notify_grades` | `enum('immediate','daily','never')` | No |  | Frecuencia de avisos de calificaciones (sin la nota). |
| `notify_classes` | `enum('immediate','daily','never')` | No |  | Frecuencia de avisos de clases en vivo. |
| `activity_notice_seen_at` | `datetime` | Sí |  | Cuándo vio el estudiante el aviso de indicadores de dedicación. |
| `forum_rules_accepted_at` | `datetime` | Sí |  | Cuándo aceptó la persona las reglas de convivencia de los foros. |

### `user_sessions`

Sesiones abiertas; el JWT lleva el identificador cuyo hash se guarda aquí para poder revocarlo.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `user_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `token_hash` | `char(64)` | No | UNI | Hash SHA-256 del token (nunca el token). |
| `csrf_token` | `char(64)` | No |  | Token anti-CSRF de la sesión. |
| `expires_at` | `datetime` | No |  | Fecha de vencimiento. |
| `revoked_at` | `datetime` | Sí |  | Fecha en que se revocó. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `users`

Personas que usan la plataforma, su rol, institución y datos de perfil.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `institution_id` | `bigint unsigned` | Sí | FK → institutions.id | Referencia a institutions.id (llave foránea). |
| `email` | `varchar(190)` | No | UNI | Correo electrónico (único). |
| `password_hash` | `varchar(255)` | Sí |  | Hash bcrypt de la contraseña (nunca el texto). |
| `display_name` | `varchar(120)` | No |  | Nombre visible para otras personas. |
| `role` | `varchar(30)` | No | FK → roles.code | Código del rol (FK a roles). |
| `status` | `enum('invited','active','disabled')` | No |  | Estado del registro. |
| `invitation_token_hash` | `char(64)` | Sí | UNI | Hash del token de invitación. |
| `invitation_expires_at` | `datetime` | Sí |  | Vencimiento de la invitación. |
| `failed_login_count` | `int` | No |  | Intentos fallidos de inicio de sesión seguidos. |
| `locked_until` | `datetime` | Sí |  | Bloqueo temporal por intentos fallidos. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |
| `first_name` | `varchar(80)` | Sí |  | Nombre de pila. |
| `last_name` | `varchar(80)` | Sí |  | Apellidos. |
| `phone` | `varchar(30)` | Sí |  | Teléfono de contacto (opcional). |
| `bio` | `varchar(500)` | Sí |  | Presentación breve escrita por la persona. |
| `avatar_file` | `varchar(64)` | Sí |  | Nombre interno del archivo de la foto de perfil. |
| `avatar_updated_at` | `datetime` | Sí |  | Fecha del último cambio de foto. |
| `anonymized_at` | `datetime` | Sí |  | Fecha en que se anonimizó la cuenta tras la baja. |
| `is_demo` | `tinyint(1)` | No |  | Si es una cuenta de prueba (solo entra con DEMO_MODE encendido). |
| `birth_date` | `date` | Sí |  | Fecha de nacimiento (solo cuentas personales, para la regla de edad). |
| `email_verified_at` | `datetime` | Sí |  | Fecha en que se confirmó el correo de la cuenta personal. |
| `guardian_status` | `enum('not_required','pending','approved')` | Sí |  | Autorización de la persona responsable: no requerida, pendiente o aprobada. |
| `public_signup` | `tinyint(1)` | No |  | Indica si la cuenta se creó con el registro público. |
| `learning_interests` | `text` | Sí |  | Temas que la persona declara que le interesan (opcional, lista JSON). |

## CRM de admisiones y plataforma

### `platform_crm_accounts`

Ficha comercial de cada institución cliente para el equipo de la plataforma.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `institution_id` | `bigint unsigned` | No | FK → institutions.id | Referencia a institutions.id (llave foránea). |
| `responsible_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `onboarding_status` | `varchar(24)` | No |  | Onboarding status. |
| `needs` | `varchar(2000)` | Sí |  | Needs. |
| `next_review_at` | `datetime` | Sí |  | Next review (fecha). |
| `version` | `int` | No |  | Versión del documento. |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |

### `platform_crm_contacts`

Contactos profesionales de una institución cliente.

| Campo | Tipo | Nulo | Llave | Propósito |
| --- | --- | --- | --- | --- |
| `id` | `bigint unsigned` | No | PRI | Identificador único (llave primaria). |
| `account_id` | `bigint unsigned` | No | FK → platform_crm_accounts.id | Referencia a platform_crm_accounts.id (llave foránea). |
| `name` | `varchar(120)` | No |  | Nombre. |
| `position` | `varchar(120)` | Sí |  | Orden dentro de su grupo. |
| `email` | `varchar(190)` | Sí |  | Correo electrónico (único). |
| `phone` | `varchar(30)` | Sí |  | Teléfono de contacto (opcional). |
| `request_key` | `varchar(36)` | No |  | Request key. |
| `actor_id` | `bigint unsigned` | No | FK → users.id | Referencia a users.id (llave foránea). |
| `created_at` | `datetime` | No |  | Fecha y hora de creación. |
| `updated_at` | `datetime` | No |  | Fecha y hora de la última modificación. |
