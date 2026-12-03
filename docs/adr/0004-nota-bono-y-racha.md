# ADR 0004 — Nota del curso, bono por quizzes y racha diaria

Fecha: 2026-11-19 · Estado: aceptada

## Contexto
Se pidió un juego de preguntas para el estudiante en el que cada quiz correcto suma 0,1 a la nota, y una racha diaria en la que cada día suma (0,09). También se pidió que cada curso tenga una nota donde el docente califica tareas y trabajo en clase. Antes no existía una nota final del curso.

## Decisión
- La nota final usa una escala de 0 a 10 y combina evaluaciones, tareas y trabajo en clase con pesos que fija el docente (deben sumar 100). Una parte sin calificaciones no cuenta y su peso se reparte entre las demás, para no castigar lo que todavía no se ha evaluado.
- El bono se guarda como eventos en `grade_bonus_events`, con un índice único (curso, estudiante, tipo, referencia). Así un quiz o un día solo suman una vez, aunque lleguen dos solicitudes a la vez, y cada punto se puede auditar. El valor del evento se fija cuando se gana.
- El tope del bono lo fija el docente y se aplica al calcular; la nota nunca pasa de 10.
- El quiz se corrige en el servidor: guarda cuándo mostró cada pregunta y mide el tiempo con su propio reloj. La clave de respuestas solo sale después de responder.
- La práctica diaria toma preguntas de los quizzes publicados. Cuenta responder, no acertar, para premiar la constancia. El día se decide con `APP_TIMEZONE`.
- Una racha rota vuelve a 1, pero lo ya ganado no se pierde.

## Consecuencias
- La nota se calcula al consultarla, así que siempre refleja las calificaciones vigentes.
- Si el docente cambia el valor del bono, el cambio aplica a lo que se gane desde ese momento.
- La escala y la regla de cálculo se configuran por institución como se indica en la actualización siguiente.

## Actualización: política institucional y cierre de notas

- La administración configura una escala de 0–10 o 0–100, un mínimo de aprobación expresado en porcentaje (70 % por defecto) y una regla de redondeo. La opción por defecto redondea al porcentaje entero más cercano (69,5 → 70; en escala de diez, 6,95 → 7,0). La opción alternativa redondea a la media unidad de la escala. Las mitades suben.
- El servidor combina los resultados sin redondear los parciales, añade el bono dentro de su tope y aplica el redondeo a la nota final. El bono se configura y registra en escala 0–10 y se convierte al mostrar una escala 0–100. La aprobación compara la nota redondeada con el mínimo.
- La nota calculada, la redondeada y el resultado se muestran juntos. Si su expansión decimal no termina, se muestran hasta diez cifras y puntos suspensivos.
- Las evaluaciones nuevas mantienen su mínimo propio del 60 % salvo que el docente indique otro; no se cambian las existentes.
- Al archivar un curso se guardan la política y las notas de cada matrícula activa en una transacción. La administración puede cerrar antes y recalcular después con motivo y auditoría. Los cursos archivados antes de esta migración conservan la regla anterior, incluso si se reabren, hasta que la administración solicite el recálculo con motivo. Sus notas históricas anteriores no pueden reconstruirse si sus datos originales ya cambiaron.
