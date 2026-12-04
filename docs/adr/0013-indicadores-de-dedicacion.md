# ADR 0013 · Indicadores de dedicación (Parte B)

**Estado:** aceptada · 2026-12-02. Decisiones de Rossman: 2 minutos de inactividad, conservación mientras dure el curso, aviso al entrar más «Mi actividad», y las dos alertas tempranas.

## Contexto
El docente quería contexto real sobre la dedicación de cada estudiante al calificar. El riesgo era convertirlo en vigilancia o en una nota automática.

## Decisiones
1. **Solo eventos de aprendizaje.**
   - **Se mide:**
     - el tiempo activo, con la pestaña visible y alguna acción en los últimos 2 minutos;
     - prácticas (práctica diaria, quizzes rápidos, Parejas, evaluaciones y repaso);
     - lecciones abiertas y completadas;
     - entregas a tiempo o tarde;
     - la **cantidad** de preguntas al tutor.
   - **No se mide:** el mouse, las teclas, lo que se escribe, capturas de pantalla, la navegación, la actividad fuera de MENTOR ni las interacciones con las mascotas.
2. **Modelo agregado, no eventos crudos.**
   - Tablas `learning_activity_daily` (estudiante, curso y día) y `lesson_activity_daily` (estudiante, lección y día), con índices únicos. Migración `20261202000400-indicadores-de-dedicacion`.
   - Lo demás se deriva de tablas que ya existían.
3. **Latidos.**
   - El navegador envía como máximo un latido por minuto, con los segundos activos (1 a 60) y un identificador único.
   - El servidor cuenta el mínimo entre lo enviado, 60 s y el tiempo real desde el latido anterior.
   - Descarta el latido repetido y pone un tope de 16 h por día.
   - El latido acepta 6 envíos por minuto por cuenta, y la cuenta sale siempre de la sesión.
4. **Nada cambia la nota.** Los indicadores son contexto. Si un docente quiere un rubro de dedicación, lo crea él, como cualquier otro rubro y con su auditoría.
5. **Quién ve qué.**
   - **Estudiante:** solo lo suyo, en «Mi actividad», con la misma función de cálculo que usa su docente.
   - **Docente:** solo los estudiantes de sus cursos, ordenados alfabéticamente y sin ranking. Abrir el detalle individual o el resumen del curso queda en `audit_logs` (`activity.viewed`, `activity.course_viewed`).
   - **Administración y auditoría:** solo agregados por curso.
   - **Administración de plataforma:** sin acceso.
6. **Alertas descriptivas.**
   - «Sin actividad de aprendizaje en los últimos 7 días» (solo si la persona lleva 7 días o más matriculada).
   - «Varios intentos sin mejora en …: podría necesitar ayuda» (3 intentos o más y el último no supera al primero).
   - El estudiante ve las mismas alertas.
7. **Aviso y conservación.**
   - Aviso único al estudiante, que no bloquea la página («Entendido» guarda `user_preferences.activity_notice_seen_at`), y la explicación siempre visible en «Mi actividad».
   - La actividad diaria se borra al archivar el curso (`retentionService`) y con la baja de la cuenta.
   - Entra en la copia de datos de la persona.

## Consecuencias
- El tiempo activo es aproximado. Por ejemplo, leer sin tocar nada más de 2 minutos no se cuenta. Por eso la interfaz recuerda que estos indicadores no miden el aprendizaje por sí solos.
- Comparar con la semana anterior del propio estudiante evita que el indicador se use para competir entre compañeros.
