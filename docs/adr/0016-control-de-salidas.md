# ADR 0016 · Control de salida de pestaña en evaluaciones (Parte H)

**Estado:** aceptada · 2026-12-02. Decisiones de Rossman:
- escala «media» por defecto (advertencia, −5 %, −10 % y a la 4.ª se finaliza);
- descuento en porcentaje de la nota;
- tolerancia de 3 s;
- pantalla completa solo recomendada;
- tope de penalización del 50 %.

## Contexto
`docs/10` dice «no automatizar sanciones». Esta parte es una **excepción controlada**, documentada allí:
- la activa el docente;
- el estudiante acepta las reglas antes de empezar;
- todo queda registrado;
- el docente revisa y revierte.

## Decisiones
1. **Configuración por evaluación** (apagada por defecto). Columnas `assessments.exit_*` (migración `20261202000700-control-de-salidas`).
   - Modos: desactivado, solo registrar, advertir y penalizar, advertir, penalizar y finalizar.
   - Opciones: tolerancia, escala (`exit_scale`: pasos `warning`, `penalty` con porcentaje y `finish`, que va al final), pantalla completa y tope.
   - No se cambia con intentos en curso (409) y cada cambio queda en la bitácora con el antes y el después.
   - Excepciones por estudiante (`assessment_exit_exemptions`): exento o con más tolerancia.
2. **Transparencia.** `startAttempt` exige `acceptExitRules` cuando el control está activo y guarda `rules_accepted_at`. Las reglas se muestran en lenguaje claro y hay un indicador «Salidas: n de N».
3. **Detección.**
   - El navegador informa la pestaña oculta, la ventana sin foco y la salida de pantalla completa (si se pidió), con su duración.
   - El servidor registra cada salida en `attempt_exits` con su propia hora (`utils/clock.js`). Decide si cuenta (tolerancia, excepción) y su consecuencia, y limita la duración al tiempo real desde la última señal.
   - Latido del intento cada 15 s con la pestaña visible:
     - al recargar o reabrir la página (`fresh`), un hueco de más de 45 s cuenta como salida (`gap`);
     - un hueco con la pestaña visible se anota como pérdida de conexión (`offline`), que no penaliza y el docente ve aparte.
   - Sin cámara, capturas, grabación ni registro de teclas.
   - Limitación honesta, explicada al docente: disuade, pero no prueba trampa.
4. **Penalización determinista.**
   - `score_pct` (la nota de las respuestas) no cambia.
   - `penalty_pct` es la suma de las penalizaciones vigentes, con tope. La nota final es `final_score_pct = score_pct × (1 − penalty_pct / 100)`, con mínimo 0.
   - El libro de calificaciones, la analítica y la lista del estudiante usan la nota final.
   - Llave única `(attempt_id, client_event_id)`: un evento repetido no penaliza dos veces. Todo ocurre en una transacción con el intento bloqueado.
5. **Finalización.**
   - Las respuestas se guardan en el servidor mientras se responde (`draft_answers`).
   - Al llegar al límite, el servidor califica con la misma función de la entrega normal (`calificarIntento`) y marca el intento con `finished_by_exits`. Las preguntas en blanco cuentan como no respondidas.
6. **Revisión.**
   - El docente ve, por estudiante, las salidas (hora, duración, si contó, consecuencia), las pérdidas de conexión y la justificación del estudiante.
   - Puede anular una penalización, anular la finalización y reabrir el intento por N minutos (con lo que había respondido), o confirmar la revisión. Todo pide motivo y queda en `audit_logs`.
   - El estudiante ve lo mismo en su resultado y puede justificar.
7. **Avisos (Parte F).**
   - Al estudiante, si su intento se finalizó o si se anuló una penalización.
   - A los docentes, un resumen al cerrar la evaluación si hubo salidas (`staff: true` en la cola).
8. **Alcance:** solo evaluaciones. Durante el examen se ocultan los avisos, la bienvenida y Pausa (`html[data-examen]`).

## Consecuencias
- El navegador puede mentir sobre la duración (a la baja). Por eso el control disuade, pero no prueba nada.
- Reabrir un intento borra la calificación de las respuestas, pero conserva el borrador. Si el tiempo de reapertura vence, se entrega lo guardado.
