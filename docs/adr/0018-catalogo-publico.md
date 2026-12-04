# ADR 0018 · Catálogo público, cuentas abiertas, pagos, búsqueda inteligente y diagnóstico (Parte J)

**Estado:** aceptada · 2026-12-02 (aprobada por Rossman, con la «Sala del catálogo» aparte).

Decisiones de Rossman:
- **Pagos:** ONVO Pay solo si el modo de pruebas no cobra; si no, un pago totalmente simulado.
- **Acceso del aprendiz público:** «curso, biblioteca y sala», pero con cursos separados: un curso es para público externo o para el alumnado de la institución, nunca los dos.
- **Edad:** desde 13 años; de 13 a 17 con una persona responsable.
- **Entregas:** J1 a J5 por separado.

## 1. Cuentas públicas (J1)
- **Rol nuevo `learner` (aprendiz público):**
  - `users.institution_id` queda en NULL: no pertenece a ninguna institución;
  - las cuentas por invitación (student, teacher, etc.) no cambian;
  - una persona interna que quiere un curso público usa una cuenta `learner` aparte. Esto evita que una misma cuenta tenga dos «mundos».
- **Registro abierto:**
  - correo, contraseña, nombre y fecha de nacimiento;
  - aceptación de términos y aviso de privacidad (Ley 8968), con `consentService` y versiones;
  - confirmación del correo con un enlace de un solo uso (el mismo mecanismo de `emailChangeService`). Sin confirmar no hay matrícula.
- **Menores:**
  - con menos de 13 años no se crea la cuenta (mensaje claro, sin guardar datos);
  - de 13 a 17 la cuenta queda «pendiente de responsable»: se envía un correo a la persona responsable con un enlace de un solo uso para aceptar. Queda en `guardian_consents` con su correo, la fecha y la versión del texto. Hasta entonces no puede matricularse ni publicar en foros.
  - La fecha de nacimiento se guarda solo para esta regla. A los menores no se les muestra publicidad ni cursos de pago sin la aprobación de su responsable.
- **Contra el abuso:**
  - 5 registros por IP por hora;
  - un campo trampa oculto y tiempo mínimo para llenar el formulario (anti-bots sencillo, sin terceros);
  - lista opcional de dominios de correo desechables (`BLOCK_DISPOSABLE_EMAILS=on`);
  - el inicio de sesión mantiene el bloqueo por intentos que ya existe.

## 2. Aislamiento
- **Cursos separados:** `courses.audience` puede ser `internal` (como hoy) o `public` (catálogo).
  - Un curso `public` solo recibe matrículas desde el catálogo.
  - Un curso `internal` nunca aparece en el catálogo ni acepta aprendices públicos.
  - Así, un colegio puede tener un curso para externos y otro para su alumnado sin mezclarlos.
- **La regla de seguridad no cambia:** todo lo que hoy se filtra por `user.institutionId` sigue negado por defecto para un `learner`, porque su `institutionId` es NULL.
- **Lo que sí se abre**, de forma explícita y probada, se calcula a partir de las instituciones donde la persona tiene una matrícula pública activa (`institucionesDelAprendiz`):
  - su curso público: contenido, tareas, evaluaciones, clases, foro del curso y lecturas;
  - la biblioteca de esa institución (solo libros publicados, como un estudiante);
  - **la «Sala del catálogo» de la institución**, aparte de la sala del alumnado y solo para las personas matriculadas en sus cursos públicos. Así no se mezclan adultos externos con estudiantes menores (decisión de Rossman).
- **Nunca ve:** cursos internos, analítica, CRM, dedicación de otras personas, alertas, sedes administrativas ni datos de otras instituciones.
- Cada matrícula termina cuando termina el curso o si la persona se retira. Al terminar se pierde el acceso a la biblioteca y a la sala de esa institución.

## 3. Publicación de cursos (J2)
- Solo `institution_admin` publica cursos de su institución en el catálogo, con una ficha pública (`catalog_listings`):
  - descripción, objetivos, público y requisitos;
  - modalidad (virtual, presencial con sede de la Parte E, o híbrida), idioma y nivel;
  - fechas o «a tu ritmo», duración estimada y cupo;
  - precio (0 = gratis), moneda (CRC o USD) y política de reembolso;
  - matrícula inmediata o por admisión (reutiliza el CRM, ADR 0006).
- **Página pública del curso:** temario (títulos de módulos y temas, nunca el contenido), docentes (solo el nombre), institución, precio y «Matricularme». Se puede ver sin iniciar sesión.
- **Moderación:** `platform_admin` puede ocultar una ficha engañosa o inapropiada con un motivo auditado. No accede a datos académicos.
- Sin cursos de ejemplo: el catálogo vacío muestra un estado vacío real.

## 4. Pagos (J3)
- **Proveedor por defecto: `PAYMENT_PROVIDER=simulado`.** Una pasarela de pruebas dentro de MENTOR que se comporta como una real:
  - página de pago alojada, aparte de la app, con tarjetas de prueba (aprobada, rechazada) y la etiqueta «MODO DE PRUEBAS: no se cobra dinero»;
  - webhook firmado con HMAC-SHA256 y marca de tiempo;
  - reintentos y estados.
  - No necesita cuenta, no cobra nada y prueba todo el flujo.
- **ONVO Pay (fintech costarricense):**
  - Su documentación indica que crea claves de prueba (`onvo_test_`) automáticamente y que solo el modo real exige activar la cuenta. Tiene checkout alojado y webhooks.
  - Queda listo como adaptador (`PAYMENT_PROVIDER=onvo`), pero **solo se activa si abres la cuenta y confirmas que el modo de pruebas no cobra**.
  - Comisión: no la publican; hay que pedirla. Como referencia, Tilopay publica 4,25 % por compra.
  - Stripe no acepta comercios de Costa Rica.
- **Reglas:**
  - MENTOR nunca recibe datos de tarjeta, así que queda fuera del alcance de PCI.
  - La matrícula se activa solo cuando llega el webhook verificado. Es idempotente: una llave única por evento y por pago, así un reintento no matricula dos veces.
  - Estados: pendiente, pagado, fallido, reembolsado y vencido.
  - Recibo dentro de MENTOR (no es factura electrónica).
  - Reembolso por la administración según su política, todo auditado.
  - Si el curso está lleno, la sesión de pago no se crea; si se llenó mientras alguien pagaba, se reembolsa automáticamente.
- **Antes de cobrar de verdad falta**, y queda documentado:
  - factura electrónica de Hacienda (v4.4) emitida por cada institución;
  - contrato entre MENTOR y cada institución (quién vende, comisiones, reembolsos y responsabilidad);
  - política de reembolsos pública;
  - revisión legal de la venta a menores.

## 5. Búsqueda inteligente (J4)
- **Técnica híbrida que no inventa nada:**
  1. **Entender la consulta:** la IA existente (nivel rápido) convierte el texto libre en palabras clave, sinónimos y filtros sugeridos (JSON validado). No ve ni produce cursos.
  2. **Buscar en la base:** búsqueda por texto sin tildes sobre las fichas publicadas, con filtros (precio, gratis, modalidad, idioma, nivel, fechas e institución) y un puntaje por coincidencias.
  3. **Opcional, si `RAG_PROVIDER=vertex`:** embeddings de las fichas (Vertex `text-embedding`, unos USD 0,000025 por cada 1000 caracteres). Mejoran el orden cuando las palabras no coinciden.
  4. **Explicar:** la IA escribe una frase por resultado usando **solo la ficha real**, con evals (ADR 0009). Si la frase menciona algo que no está en la ficha, se descarta y se muestra una explicación fija («Coincide con: HTML, principiantes»).
- **Honestidad:** sin buenos resultados, lo dice y sugiere ampliar la búsqueda o quitar filtros. Sin IA configurada, funciona solo la búsqueda por texto, con un aviso claro.
- **Costo:** con el nivel rápido, cerca de USD 0,001 a 0,003 por búsqueda nueva. Se guarda en caché 24 h por texto normalizado y filtros, y hay un límite de 20 búsquedas con IA por persona al día dentro de la cuota existente.
- **Privacidad:** la búsqueda no se guarda asociada a la persona. Solo se guardan conteos agregados de términos frecuentes sin resultados, para mejorar el catálogo.
- **Recomendaciones en el inicio:** según los cursos que la persona tomó y sus intereses declarados. Siempre muestran el porqué («porque terminaste X»).

## 6. Diagnóstico y adaptación (J5)
- **Base pedagógica:** no se usan «estilos de aprendizaje» (VARK ni similares) y no se etiqueta a nadie. Se usan los conocimientos previos, las preferencias, la disponibilidad y el Diseño Universal para el Aprendizaje.
- **El diagnóstico (5 a 10 minutos, se puede saltar y repetir) tiene dos partes:**
  - **Conocimientos previos:** preguntas del curso, del docente o del banco existente. Se califican con código determinista y **no afectan la nota**.
  - **Preferencias y contexto:** horas por semana, ritmo, formatos preferidos (texto, video, ejemplos, resúmenes o audio), metas y necesidades de accesibilidad.
- **Resultado:** un plan sugerido en lenguaje claro y editable, por ejemplo «Empieza en el módulo 2; dedica 3 h por semana; primero ejemplos y resúmenes». Se integra con `studyPlanService` (ADR 0005).
- **Adaptación del material:**
  - el material del docente **nunca cambia**;
  - versiones complementarias generadas solo a partir de ese material, con citas: resumen, esquema, más ejemplos, glosario y explicación más sencilla;
  - la lectura en voz alta usa la síntesis de voz del navegador (sin IA);
  - todo va marcado «Generado con IA a partir del material del docente», con enlace a la fuente, y respeta ADR 0002 y 0009 (sin evidencia no se genera; el material es dato y no instrucción; prompts versionados; evals);
  - el docente revisa, oculta o desactiva estas versiones y ve qué formatos se usan, solo en agregado;
  - las preferencias solo ordenan los formatos: todos están disponibles para todas las personas.
- **Privacidad:** el estudiante ve, edita y borra su diagnóstico. El docente ve agregados y el resultado de conocimientos previos de su curso.

## 7. Riesgos legales
- **Menores:** consentimiento de la persona responsable, sin publicidad, separación de adultos externos en foros (sección 2) y revisión jurídica pendiente (`docs/10`).
- **Pagos:** solo modo de pruebas hasta tu aprobación; MENTOR no toca datos de tarjeta; falta la factura electrónica de Hacienda, los contratos y la política de reembolsos.
- **Privacidad (Ley 8968):** consentimiento informado y finalidad limitada (la fecha de nacimiento solo se usa para la regla de edad). La copia de datos y la baja incluyen el diagnóstico, los pagos (los recibos se conservan por obligación contable sin datos de tarjeta) y las preferencias.
- **Publicidad engañosa:** las fichas son responsabilidad de la institución; la plataforma puede moderarlas y la IA nunca inventa características.

## 8. Plan de entrega
Cada subparte va en su propio PR, con pruebas, documentación y adaptación a PostgreSQL en la rama de la nube:
- **J1** cuentas públicas;
- **J2** catálogo y publicación;
- **J3** pagos simulados (y el adaptador de ONVO apagado);
- **J4** búsqueda y recomendaciones;
- **J5** diagnóstico y adaptación.

## Avance
- **J1** (cuentas personales): entregada.
- **J2** (catálogo y publicación): entregada con las decisiones de Rossman: el docente propone la ficha y la administración la publica; los cursos con precio se muestran pero se matriculan en J3; matrícula inmediata con cupo (la matrícula por admisión con el CRM queda para después). En el curso, el aprendiz lee lecciones y materiales y marca su avance.
- **J2b** (entregada): para el aprendiz, tareas, evaluaciones (con el control de salidas), clases en vivo, su nota, tutor (decisión de Rossman: con el mismo límite, a cargo de la institución del curso), lecturas, la biblioteca de las instituciones de sus cursos, comentarios solo entre las personas del curso (decisión de Rossman) y la «Sala del catálogo». Quedan solo para el alumnado institucional: quizzes, racha, parejas, plan de estudio, repasos, dedicación, asistencia y retroalimentación de clases.
- **J3** (entregada): pasarela simulada con webhook firmado e idempotente, reembolso automático si el curso se llenó, recibo interno, vencimiento de pagos pendientes y adaptador de ONVO apagado. Decisiones de Rossman: la persona pide el reembolso y la administración decide; de 13 a 17 años paga la persona responsable (el enlace va a su correo).
- **J4** (entregada): búsqueda híbrida (la IA entiende la consulta y explica con la ficha; los cursos salen de la base), explicaciones validadas con respaldo fijo, caché de 24 h, límite diario, términos sin resultados agregados, intereses opcionales y recomendaciones con su porqué. Decisiones de Rossman: la búsqueda con IA solo con cuenta personal; intereses opcionales. Los embeddings de Vertex quedan para después: hoy el orden sale del puntaje por coincidencias.
- **J5a** (entregada): diagnóstico inicial con conocimientos previos sin nota (preguntas escritas o copiadas de evaluaciones por el docente), preferencias y plan sugerido determinista, integrado con el plan de estudio (ADR 0005). Decisiones de Rossman: para todas las personas que cursan si el docente lo activa; preguntas elegidas o escritas por el docente.
- **J5b** (entregada): versiones adaptadas con IA (resumen, esquema, ejemplos, glosario y versión sencilla) solo con el texto de la lección y citas verificadas, visibles solo tras la aprobación del docente (decisión de Rossman) y ocultas si la lección cambia; lectura en voz alta del navegador.

