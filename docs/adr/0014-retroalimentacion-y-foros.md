# ADR 0014 · Retroalimentación de clases, foros separados y alertas graves (Parte C)

**Estado:** aceptada · 2026-12-02. Decisiones de Rossman:
- foros por institución y por curso;
- publicación con el nombre visible dentro de la propia sala;
- moderadores designados por la dirección;
- sin IA por ahora (detección con reglas deterministas).

Lo que no se preguntó se resolvió con la opción recomendada del prompt maestro: acceso «intermedio» de la dirección.

## Contexto
- Los estudiantes necesitaban decir qué no entendieron de una clase sin miedo a represalias.
- Estudiantes y docentes querían un espacio propio para conversar.
- La dirección debe poder actuar ante situaciones graves sin convertirse en vigilancia de las conversaciones.

## Decisiones
1. **Retroalimentación anónima ante el docente.**
   - `class_feedback` no guarda al autor. El vínculo vive en `class_feedback_authors`, que solo usan el propio estudiante (para editar durante 48 h) y la apertura auditada de una alerta.
   - Pueden opinar:
     - quien entró a la clase en vivo (`session_attendance`) o quedó presente o tarde en el pase de lista;
     - quien tiene acceso a la grabación;
     - quien ve una lección publicada con video.
   - Una retroalimentación por clase. En contenido grabado se guarda el minuto exacto; en vivo, el tema o la parte.
   - Con menos de 3 respuestas el docente ve los comentarios, pero no promedios, conteos ni la línea de tiempo.
   - Los comentarios se ordenan por texto y sin hora, para que no sea fácil adivinar quién escribió.
   - Nunca cambia notas ni evalúa al docente. Desde el panel, «Responder a la clase» crea un anuncio general y otro botón lleva a crear material de repaso.
2. **Salas separadas, validadas en el backend.**
   - La sala se deduce del rol de la sesión: `students` o `teachers` de la misma institución, más una sala de estudiantes por cada curso con matrícula activa.
   - Un estudiante no puede pedir la sala de docentes ni al revés: recibe 404.
   - La dirección, la auditoría y `platform_admin` no tienen rutas de foros.
   - Las salas se crean la primera vez que alguien entra (`forum_rooms.room_key` único).
3. **Reglas y filtro (sin IA).**
   - Las reglas se aceptan antes de publicar por primera vez (`user_preferences.forum_rules_accepted_at`).
   - `utils/communityFilter.js` **bloquea**, explicando cómo corregir:
     - datos personales (`detectPersonalData`);
     - palabras ofensivas (palabra completa, sin tildes);
     - enlaces sospechosos (http sin s, acortadores, IP o `javascript:`).
   - **Marca** posibles situaciones graves para revisión humana: autolesión, amenazas, acoso, contenido sexual y fraude académico.
   - Una marca nunca oculta, borra ni sanciona por sí sola (ADR 0002).
   - Límite: 5 publicaciones por minuto por cuenta, contadas en la base de datos (`FORUM_POSTS_PER_MINUTE`).
4. **Moderación dentro del grupo.**
   - La dirección designa moderadores (estudiantes para su sala, docentes para la suya).
   - Pueden ocultar un mensaje mientras se revisa, y eso crea una alerta con origen `moderation`. No ven identidades protegidas.
5. **Alertas graves («romper el vidrio»).**
   - Categorías: amenazas o violencia, acoso, discriminación, contenido sexual, riesgo de autolesión, exposición de datos personales, fraude académico organizado y otro.
   - La bandeja muestra solo categoría, fecha, lugar, origen y estado.
   - Para abrir una alerta la dirección escribe un motivo (10 caracteres o más). Ve el mensaje señalado, 3 mensajes antes y 3 después del mismo tema (sin nombres) y, si lo pide y la categoría no es «otro», el nombre y el correo de quien lo escribió.
   - Cada apertura queda en `audit_logs` (`safety_alert.opened`) con el motivo, lo que se vio y si se reveló la identidad. La auditoría ve la bandeja y la bitácora en solo lectura.
   - Acciones auditadas: ocultar, volver a mostrar, advertir, suspender la publicación de 1 a 30 días y cerrar con nota.
   - La persona sancionada ve el aviso en los foros. Un mensaje oculto aparece como «oculto mientras se revisa».
   - **Urgentes:** riesgo de autolesión y amenazas o violencia.
     - Avisan de inmediato por correo a la dirección, sin contenido.
     - Muestran el protocolo de la institución (`institutions.safety_protocol`) y el 9-1-1.
     - A quien escribe sobre autolesión se le muestra un mensaje de apoyo.
     - No hay decisiones automáticas sobre la persona.
6. **Conservación.**
   - El vínculo con el autor de una retroalimentación se borra a los 90 días y la retroalimentación a los 12 meses, salvo si hay una alerta sin cerrar.
   - Las alertas cerradas se borran a los 24 meses; la bitácora de auditoría se mantiene.
   - Con la baja de la cuenta se vacían sus mensajes, se borran sus reacciones, sanciones, moderación y vínculos de autoría.
   - La copia de datos incluye la retroalimentación propia, los mensajes y los avisos recibidos.

## Consecuencias
- El anonimato es fuerte, pero no absoluto: en una clase muy pequeña el estilo de un comentario puede delatar a su autor. Por eso no hay estadísticas con menos de 3 respuestas.
- Las reglas deterministas tienen falsos positivos y negativos. El bloqueo explica cómo corregir, y lo grave siempre pasa por una persona.
- Un rol de orientación o psicología que reciba alertas queda pendiente: implicaría un rol nuevo.
