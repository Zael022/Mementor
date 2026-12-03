# Auditoría de código de MENTOR IA — 3 de diciembre de 2026

> **Alcance histórico:** la tabla siguiente describe la rama anterior a la integración con `main` `70a6bc1`. Esa versión de `main` incorpora pagos simulados, búsqueda con IA y diagnósticos; por tanto, las afirmaciones de ausencia de pagos y los puntos 4 y 6 no describen el código integrado. No usar esta tabla como auditoría completa de la versión integrada.

## Comprobación posterior de dependencias y pagos simulados

La consulta en línea de npm detectó inicialmente una vulnerabilidad crítica en `cross-spawn`, transitiva en ambos proyectos. Se aplicó `npm audit fix` sin `--force`, que actualizó esa dependencia; la consulta posterior indicó cero críticas y cero altas, con siete avisos moderados en backend y cuatro en frontend. Con `--omit=dev` se mantuvieron los siete avisos del backend y no se reportaron avisos en frontend. Los moderados restantes involucran `glob`/`minimatch` y, en backend, `uuid` mediante Sequelize; las soluciones propuestas incluyen cambios mayores o incompatibles y deben evaluarse antes de aplicarlas. Las cifras corresponden al momento de la consulta y pueden cambiar.

La versión integrada contiene una pasarela **simulada**, sin cobro real, y un adaptador real desactivado. Una lectura inicial encontró comprobación HMAC con ventana temporal, registro de eventos y bloqueo transaccional del pago. Pasaron seis pruebas locales de `payments.test.js`: rechazo y aprobación simulados, firma e idempotencia, responsable de menor, cupos, reembolso y caducidad. Esto no sustituye una revisión integral de importes, moneda, idempotencia concurrente y configuración de despliegue. Mantener desactivados los cobros reales hasta realizar pruebas y revisión independientes.

Alcance: revisión estática y pruebas locales con datos temporales de las ramas de notas y preferencias, sobre el árbol de trabajo indicado en Git. No se realizaron ataques contra servicios reales ni peticiones a proveedores externos. `OK` significa que se verificó el control descrito, no que se haya demostrado la ausencia de todos los fallos. `NO LO SÉ` indica que la evidencia revisada no basta para cerrar el punto. Las referencias son rutas y líneas aproximadas del repositorio.

## Contexto

- React/Vite, Express, Sequelize y MySQL; el frontend y la API tienen pruebas automatizadas.
- Inicio de sesión con JWT en cookie HttpOnly, sesión revocable en base de datos, bcrypt y token CSRF.
- Roles en middleware y autorización por institución, curso y matrícula en los servicios.
- El catálogo rechaza la matrícula de cursos con precio; no hay cobros ni webhook de pagos implementados.
- Las subidas tienen límites, nombres aleatorios y comprobación de tipo y firma; los comprobantes requieren autorización.
- Tutor y agentes construyen contexto autorizado y tratan los documentos como datos; la comprobación de citas no demuestra veracidad pedagógica.
- Cupones y validación de webhooks de pago no aplican a esta versión; no se probaron proveedores reales.

## Resultado por punto

| Nº | Punto y referencia OWASP | Estado | Evidencia, impacto y acción mínima |
| --- | --- | --- | --- |
| 1 | Rutas por rol · API5 | NO LO SÉ | `backend/src/routes/learningRoutes.js:9` y `adminRoutes.js:9` aplican roles; falta revisar todas las rutas. Una omisión daría funciones ajenas; completar inventario y pruebas por rol. |
| 2 | Acceso cambiando ID · API1 | NO LO SÉ | `backend/src/services/accessService.js:9` comprueba institución, docente y matrícula; no se verificó cada consulta. Una omisión filtraría datos; ampliar pruebas de aislamiento por recurso. |
| 3 | Secretos en frontend · API8 | NO LO SÉ | No se encontró un patrón de clave en `frontend/src` en la búsqueda limitada; no se inspeccionaron variables reales ni cada artefacto de compilación. Revisar configuración de despliegue sin publicar valores. |
| 4 | Precios desde navegador · API6 | NO APLICA | `backend/src/services/catalogService.js:128` rechaza matricular cursos de pago. Al implementar pagos, fijar precio y descuentos en servidor. |
| 5 | Cantidades inválidas · API4 | NO LO SÉ | `backend/src/validators/schemas.js:97` y `:496` limitan ejemplos de puntos y precio; no se revisaron todos los montos y duraciones. Completar validación y pruebas de límites. |
| 6 | Matrícula sin webhook firmado · API8 | NO APLICA | No hay procesador de pagos activo (`catalogService.js:128`). Antes de habilitarlo, verificar firma, evento, importe, moneda e idempotencia. |
| 7 | Bonos duplicados · API6 | OK | `backend/src/services/bonusService.js:29` y la llave única `uq_bonus_course_student_kind_ref` evitan repetir el mismo bono. No se localizaron cupones en `backend/src`. Mantener pruebas de concurrencia. |
| 8 | Asignación masiva · API3 | NO LO SÉ | El registro selecciona campos en `backend/src/services/publicAccountService.js:98`; existen otras actualizaciones con objetos de cambios. Revisar cada esquema y lista de campos permitidos para evitar cambios de rol o estado. |
| 9 | Intentos y enlaces de acceso · API2 | OK, corregido | `backend/src/services/authService.js:52` y `:103` bloquean la fila al contar errores; activación y recuperación usan enlaces con vencimiento y consumo condicionado. Se corrigió una carrera confirmada; conservar las pruebas concurrentes. |
| 10 | Instrucciones en materiales · LLM01 | NO LO SÉ | `backend/src/services/tutorService.js:275` y `:296` tratan fuentes como datos y validan citas; `agents/agentRunner.js:97` prepara contexto autorizado. No se demuestra resistencia a toda inyección; ampliar evaluación aislada con casos adversarios. |
| 11 | XSS y lectores · API8 / XSS | NO LO SÉ | No se encontró `dangerouslySetInnerHTML` en el código propio y la CSP está en `frontend/vercel.json:21`. No se probó integralmente EPUB/PDF ni bibliotecas; revisar contenido activo en aislamiento. |
| 12 | Subidas · API8 | NO LO SÉ | `backend/src/middlewares/upload.js:31` y `:98`, y `utils/fileSignature.js`, limitan tamaño y comprueban tipos. No se verificaron todas las variantes ni escaneo antivirus; ampliar pruebas con archivos sintéticos. |
| 13 | Credenciales en Git · API8 | NO LO SÉ | Se revisaron 125 commits con patrones de claves comunes y nombres de `.env`/certificados. Una coincidencia en `backend/tests/aiDiagnostics.test.js:15` lleva marcador de prueba; valor omitido. El patrón no cubre todos los secretos; realizar escaneo especializado y verificar cualquier candidato sin divulgarlo. |
| 14 | Inyección SQL · API8 / SQLi | NO LO SÉ | Ejemplos de consultas parametrizadas en `backend/src/services/analyticsService.js:14` y `governanceService.js:106`; no se revisaron exhaustivamente las 47 llamadas localizadas. Revisar SQL dinámico y ejecutar regresiones aisladas. |
| 15 | Eventos y reloj · API1 / API4 | NO LO SÉ | `backend/src/services/exitControlService.js:74` comprueba propietario y `activityService.js:34` usa reloj del servidor. No se agotaron carreras o eventos falsificados; ampliar pruebas locales. |
| 16 | Claves de respuesta · API3 | NO LO SÉ | `backend/src/services/assessmentService.js:287` condiciona la clave y `quickQuizService.js:32` la oculta en preguntas iniciales. Revisar todas las rutas y respuestas indirectas, incluido Parejas. |
| 17 | Foros y retroalimentación · API1 | NO LO SÉ | `backend/src/services/forumService.js:73` comprueba sala y `safetyService.js:79` exige motivo y registra apertura. No se descartó desanonimización por correlación o exportaciones; revisar con grupos pequeños. |
| 18 | Comprobantes y enlaces · API1 | OK | `backend/src/services/attendanceService.js:309` exige ser titular o docente asignado; `libraryService.js:204` crea enlace temporal ligado a la sesión. Mantener pruebas de acceso cruzado y expiración. |
| 19 | Manipulación de nota · API3 | NO LO SÉ | `backend/src/services/gradeService.js:108` calcula en servidor y `:217` guarda cierres auditados; pruebas dirigidas cubren regla y cierre. No se revisaron todas las carreras con cambios académicos concurrentes; ensayar cierre frente a calificación simultánea. |
| 20 | Cookies, CORS, CSRF y CSP · API8 | NO LO SÉ | `backend/src/app.js:25`, `middlewares/auth.js:36`, `controllers/authController.js:9` y `frontend/vercel.json:21` configuran protecciones. Falta comprobar configuración y proxy reales en ambos caminos de despliegue. |
| 21 | Aislamiento del aprendiz · API1 / API3 | NO LO SÉ | `accessService.js:13` exige matrícula pública y `catalogPreferenceRoutes.js` limita datos personales al titular. Falta recorrido integral entre instituciones y todas las APIs de biblioteca/foros. |
| 22 | Correos y baja de avisos · API2 | OK, corregido | `backend/src/services/notificationService.js:117` no incluye la cifra de la nota; `:237` consume el token opaco aleatorio, guardado como hash y con vencimiento, en una transacción. Se corrigió una carrera. Es un token opaco, no una firma JWT. |
| 23 | Dependencias · API8 | NO LO SÉ | `npm audit --offline --json` devolvió cero avisos para ambos proyectos, pero solo usa la información disponible sin red y no verifica la lista actual. Ejecutar auditoría actualizada en un entorno autorizado y valorar alcance y actualizaciones. |

## Hallazgos confirmados y correcciones

1. **Alto — bloqueo de autenticación bajo concurrencia.** Antes, cinco fallos simultáneos sobrescribían el contador de la cuenta. Las dos pruebas nuevas fallaron antes y pasaron después. `backend/src/services/authService.js:69` y `:111` bloquean la fila y guardan el contador de forma transaccional; también se comprueba el estado antes de crear la sesión. Commit local `c6e0b1a`. Verificación: `tests/authConcurrency.test.js` y `tests/security.test.js`, 13/13; lint backend.
2. **Bajo — enlace de baja utilizado simultáneamente.** Antes, dos solicitudes con el mismo enlace podían tener éxito. La prueba nueva falló antes (dos éxitos) y pasó después. `backend/src/services/notificationService.js:237` bloquea el token y actualiza la preferencia y el consumo en una transacción. Commit local `388751c`. Verificación: `tests/unsubscribeConcurrency.test.js` y `tests/notifications.test.js`, 10/10; lint backend.

## Sospechas y tareas pendientes

- **Sin confirmar:** una nota puede cambiar mientras se está cerrando el curso; la instantánea usa una transacción, pero no todas las operaciones que modifican notas bloquean la misma fila del curso. Probar concurrencia con datos temporales y, si se reproduce, coordinar los bloqueos antes de considerar el cierre definitivo.
- Confirmar permisos, proxy, CORS, CSP, almacenamiento, respaldos y restauración en un entorno de ensayo; no se contactaron Render, Vercel, Google, SMTP ni n8n.
- Ejecutar un escáner de secretos y una auditoría de dependencias con información actualizada. La coincidencia de prueba indicada no se trató como credencial real; si una revisión autorizada confirma una clave válida, rotarla sin compartir su valor.
- Revisar legalmente el tratamiento de datos de menores y verificar el recorrido con lectores de pantalla. Antes de pagos reales o datos reales de estudiantes, solicitar una revisión humana independiente.

## Referencias OWASP

Las etiquetas API1–API10 corresponden a [OWASP API Security Top 10:2023](https://owasp.org/API-Security/). LLM01 corresponde al [OWASP Top 10 para aplicaciones con LLM](https://genai.owasp.org/). Las referencias XSS y SQLi se apoyan en las guías de [prevención de XSS](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html) y [prevención de inyección SQL](https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html). Las páginas no se consultaron por red durante esta auditoría.
