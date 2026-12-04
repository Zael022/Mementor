# ADR 0010 · Mapa del curso, rango de avance, mascotas y Parejas

**Estado:** aceptada · 2026-11-25

## Contexto
La ruta de lecciones era una lista numerada. Se pidió que el curso se sintiera como un recorrido, con una mascota que acompañe, un rango que muestre cuánto se avanzó y un juego de práctica por módulo. Todo eso tenía que hacerse sin tocar la nota, la racha ni el bono, sin datos de demostración y sin depender del color o de la animación para entender la información.

## Decisiones
1. **Rango de avance calculado, no guardado.**
   - Avance = (lecciones completadas + tareas entregadas) ÷ (lecciones publicadas + tareas publicadas).
   - Rangos «Luz»: Destello 0–19 %, Brillo 20–44 %, Luz 45–69 %, Estrella 70–99 %, Constelación 100 %. Sin nada publicado: «Sin rango todavía».
   - Se calcula con enteros (`done × 100 ≥ umbral × total`) para que cada umbral se cumpla exacto.
   - No hay tabla de rangos: si el docente despublica una lección, el rango se ajusta solo. La subida se detecta comparando el rango de antes y el de después en la misma respuesta (`rank.before/after/rankedUp`).
   - Mide avance, no rendimiento: no cambia la nota, el dominio ni la racha. En la analítica docente la lista sigue el orden alfabético, para que no se lea como un ranking.
2. **Mapa del curso = lista ordenada de enlaces reales con un camino decorativo encima.**
   - El orden es: módulo → tema → lecciones y tareas del tema → Parejas del módulo. Al final va «Tareas del curso», con las tareas sin tema. El docente elige el tema de una tarea (opcional).
   - Cada parada dice su estado en texto («Completada», «Continúa aquí», «Pendiente», «Entregada»). La forma del ícono también cambia; el color nunca es la única señal.
   - El camino SVG y Orbi tienen `aria-hidden`. El recorrido con el teclado es el orden de la lista.
   - El trazo se calcula en JavaScript a partir de la posición medida de cada nodo: zigzag en escritorio, vertical en móvil.
   - Al volver de una lección completada, el mapa se acerca y Orbi recorre el tramo con `MotionPathPlugin`. La parada recién completada se recuerda en `sessionStorage` (solo para animar; el avance real está en MySQL).
   - `MotionPathPlugin` va en su propio bloque (`vendor-gsap-camino`). Solo lo descarga la página del curso.
3. **Mascotas oficiales.**
   - Orbi (principal) y Pausa (bienestar) se dibujan en SVG dentro de la app, a partir de `docs/marca/mascotas/`. Cada estado cambia partes del mismo dibujo; no hay imágenes por estado.
   - Los textos están en `utils/mensajesMascota.js`: cortos, con datos reales y sin culpa ni urgencias falsas.
   - Preferencias por cuenta: `show_mascots` y `show_big_celebrations`. Si se ocultan, el mensaje importante queda como texto normal.
   - Nunca aparecen en evaluaciones ni en el quiz con bono.
   - La bienvenida de Pausa sale de la última actividad de aprendizaje real (lecciones, entregas, intentos, quizzes, práctica, Parejas, tutor y clases), con un umbral de 7 días; el inicio de sesión no cuenta.
4. **Sticker de papel (`OrbiSticker`).**
   - Animaciones: pegar, despegar, doblar, arrugar, alisar y volar. Cada una dura menos de 1 s, no bloquea la página y avisa con `onTerminar`.
   - Doblar usa dos capas HTML con perspectiva, porque un SVG no gira en 3D real.
   - El filtro de arrugado (`feTurbulence` + `feDisplacementMap`) solo existe mientras dura la animación. `will-change` también.
   - Los identificadores salen de `useId`, así que dos stickers no chocan. Con «Menos movimiento» solo hay un fundido o el cambio directo.
5. **Parejas como práctica segura.**
   - La fuente son preguntas de evaluaciones del módulo cuya clave ya puede ver ese estudiante (evaluación cerrada o intentos agotados), con respuestas distintas entre sí. Así el juego nunca filtra respuestas de una evaluación abierta.
   - Tablero de 6 u 8 parejas (mínimo 3). El tablero y las parejas viven en el servidor; el cliente solo recibe el texto de la carta que voltea.
   - El tiempo lo mide el servidor con `clock.js`.
   - No da bono ni cuenta para la racha. Sí cuenta como actividad de aprendizaje para la bienvenida de Pausa.
   - Las partidas entran en la copia de datos propios y se borran con la baja de la cuenta.

## Consecuencias
- El rango siempre coincide con lo publicado, pero se calcula en cada consulta (consultas agregadas por curso, sin N+1).
- La interfaz suma un bloque de CSS propio (`Recorrido.css`) que se carga con las páginas que lo usan. La carga inicial casi no cambia (98 300 bytes comprimidos frente a 97 983 en `main`).
- Las capturas de `docs/mockups` incluyen el mapa (13b), Parejas (18b) y la celebración de rango (27b).

## Anexo 2026-11-28 · Pausa paseante y movimiento en reposo (Parte A del paquete de comunidad)
- **Regla de bucles actualizada (decisión de Rossman).** Antes la ficha prohibía las animaciones en bucle infinito. Ahora se permite el movimiento lento de reposo (Orbi flotando, Pausa meciéndose, destellos del mapa) y el paseo de Pausa, siempre que se detenga con «Menos movimiento», con la pestaña oculta y con su interruptor en Configuración.
- **Pausa paseante** (`Componentes/PausaPaseante.jsx`, reglas puras en `utils/pausaPaseante.js`):
  - Cuelga con las dos manos del borde inferior de la barra superior y avanza mano tras mano a 22 px/s, con descansos de 20 a 40 s en los que mira, bosteza o se duerme.
  - Es una capa fija que no recibe clics (`pointer-events: none`); solo el botón de Pausa los recibe. Va por debajo del menú móvil, los diálogos y el recorrido guiado.
  - Cada 2 s revisa qué hay en su franja (foco, campos, botón principal, formulario del tutor) y no se detiene encima. Si el puntero se acerca, se queda quieto.
  - Aparece solo para estudiantes en inicio, cursos, el curso (con su mapa) y Parejas. Nunca en evaluaciones, resultados, quizzes con bono, práctica diaria, lecciones, el tutor ni pantallas de docentes o administración. En móvil va en la esquina derecha, más pequeño y con poco recorrido.
- **Interacciones.**
  - Clic, toque, Enter o Espacio: un dato curioso real (20 frases con su fuente comentada en `utils/frasesPausa.js`, que se carga solo con Pausa paseante; no se repiten hasta agotar la lista).
  - 4 clics en 5 s suben la molestia: nivel 1 «molesto», nivel 2 «enojado» (brazo cruzado) y nivel 3 se tapa la cara, se aleja y no responde 10 s. Baja un nivel cada 20 s sin clics.
  - Caricia: el puntero quieto o suave sobre la cabeza durante medio segundo, la presión larga (táctil) o la tecla A. Ojos felices, rubor y tres corazones lima. Máximo una cada 15 s; tres en un minuto lo duermen un minuto (un clic lo despierta).
  - Es un botón con nombre; el dibujo sigue siendo decorativo (`aria-hidden`) y la frase va en una región viva. Estas interacciones no cuentan como actividad de aprendizaje: no se envía nada al servidor.
- **Preferencias nuevas** (migración `20261128000100-pausa-paseante`): `pausa_walks` («Pausa puede pasear por la pantalla», encendido por defecto; apagado se queda quieto en una esquina) y `pausa_hidden_on` («Esconder a Pausa por hoy»: el servidor guarda el día local y deja de valer al día siguiente).
- **Peso.** Pausa paseante y sus frases se cargan aparte (`lazy`), solo en las páginas donde aparece. La carga inicial pasa de 97,3 a 97,5 KiB comprimidos.

## Anexo 2026-12-03 · Paso de perezoso, paseo en tierra y más páginas (pedido de Rossman)
- **Colgado, mano tras mano de verdad.** Antes el cuerpo se deslizaba parejo y los brazos solo subían y bajaban. Ahora, en cada medio paso, una mano se suelta, avanza en arco y se agarra más adelante mientras la otra queda fija en el borde y el cuerpo se jala (reglas puras `pasosDePerezoso` y `brazoEn` en `utils/pausaPaseante.js`). Velocidad: 14 px/s.
- **En tierra.** Al salir a pasear, a veces (35 %, solo en pantallas anchas) baja al borde inferior de la ventana y se arrastra en cuatro patas, de perfil y con la cara hacia quien mira, moviendo en cruz una mano con la pata del otro lado (`Componentes/PausaTierra.jsx`, `extremidadEn`). Su cuerpo es una bola peluda y abombada con flecos de pelo, sin cola ni picos en el lomo (la primera versión parecía un dinosaurio, según Rossman). Mira hacia donde va y luego vuelve a la barra. Con «Menos movimiento» o el paseo apagado se queda colgado y quieto.
- **Más páginas.** También pasea en Progreso, Mi actividad y Plan del estudiante, y en el inicio y el curso de quien aprende por su cuenta. Sigue fuera de las pantallas de concentración: evaluaciones, resultados, quizzes, práctica diaria, lecciones, tareas, diagnóstico, el tutor, sus citas y pagos.
- **Error corregido.** Al cambiar de página el foco va al contenido principal; Pausa lo esquivaba como si fuera un control y, al no encontrar lugar libre, reiniciaba su descanso cada 2 s, así que casi nunca paseaba. Ahora solo esquiva el foco en controles y, si no hay adónde ir, se queda quieto sin reiniciar el descanso.

## Anexo 2026-12-04 · Pausa paseante en estilo plano, como la referencia (pedido de Rossman)
Rossman mostró un corto de animación de referencia (un perezoso plano, sin contornos, colgado de una rama con las cuatro patas) y la animación anterior, que tenía errores: garras flotando sueltas, brazos que se despegaban del hombro y un Pausa de frente que no parecía perezoso.
- **Causa de los errores.** El paso anterior giraba cada brazo sobre el hombro y luego lo subía para que la mano siguiera en el borde (`brazoEn`): esa subida separaba el brazo del hombro hasta ~20 unidades, y la mano y las garras eran piezas aparte.
- **Dibujo nuevo** (`utils/pausaAnimada.js`): Pausa de perfil, en estilo plano sin contornos, con sus colores de marca (pelo gris, antifaz claro con las manchas tinta, bufanda lima y rubor naranja). Colgado: cuerpo abajo y cuatro patas agarradas del borde inferior de la barra superior, las del lado lejano un tono más oscuras. En tierra: panza al suelo, cabeza arriba y se arrastra con las garras.
- **Nada suelto, por construcción.** En cada cuadro se recalcula el esqueleto: hombros y caderas salen de la misma cuenta que el cuerpo (`aplicarCuerpo`) y cada brazo es un trazo del hombro exacto a la mano exacta (`trazoExtremidad`); si sobra largo, se dobla el codo. La pata con sus garras se dibuja en la punta del brazo.
- **Marcha** (`utils/pausaMarcha.js`, funciones puras): diagonal como un perezoso real (brazo de este lado, pierna del otro…), una sola mano a la vez; las otras tres quedan fijas en la pantalla mientras el cuerpo avanza. Arranca y frena con pasos cortos, termina con las cuatro manos en su lugar y, si lo interrumpen, acaba el paso que estaba dando (nunca se queda con una mano en el aire) y se acomoda. Para cambiar de sentido se da vuelta debajo de la barra sin soltarse: brazo y pierna del mismo lado son simétricos, así cada mano cae en el lugar de la otra.
- **Detalles de vida.** Parpadea (a veces doble), mira a su alrededor y sigue el puntero con los ojos, respira, se balancea un poco, la punta de la bufanda se mece con los cambios de velocidad; inclina la cabeza al tocarlo, se menea con la caricia y la sacude con la molestia. Al taparse la cara suelta una mano de verdad y, en la molestia fuerte, primero se tapa y luego se aleja.
- **Velocidad**: unos 11 px/s colgado y 10 px/s en tierra. Con «Menos movimiento» o el paseo apagado sigue quieto en su esquina y solo cambia de expresión.
- **Archivos.** Se quitó `Componentes/PausaTierra.jsx` y las reglas `brazoEn`, `pasosDePerezoso` y `extremidadEn`. Las imágenes `estados/pausa-paseante-*` se exportan del dibujo nuevo (`node scripts/exportar-mascotas.mjs pausa-paseante`), más `pausa-paseante-tierra`.
- **Peso.** El bloque de Pausa paseante (se carga aparte, solo donde aparece) pasa de 7,6 a 12,4 KiB comprimidos; la carga inicial no cambia.
- **Pruebas.** Unitarias cuadro por cuadro: en cada cuadro se mueve como máximo una mano, las demás no se deslizan en la pantalla y cada brazo termina justo donde está su pata, colgado, en tierra y al darse vuelta; el plan llega exacto al destino con las manos en su lugar. e2e: las cuatro patas agarradas del borde y la caricia mide la cabeza real del dibujo.

