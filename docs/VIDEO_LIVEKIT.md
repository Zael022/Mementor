# Sala de video de MENTOR con LiveKit (pruebas)

Fase 6, componente 14. La sala se abre dentro de MENTOR en `/clases/:id/sala`. Nada se graba, y la cámara y el micrófono entran apagados salvo que la persona elija encenderlos.

## Cómo funciona y por qué es seguro

- **Las claves solo están en el servidor.** La clave y el secreto de LiveKit viven en Render; el navegador nunca las ve.
- **El token que recibe el navegador:**
  - Lo firma la API al pulsar «Entrar».
  - Sirve solo para la sala de esa clase (`mentor-clase-<id>`).
  - Vence al terminar la clase más 30 minutos, con un máximo de 6 horas.
  - Identifica a la persona con su id interno y su nombre visible, nunca con su correo.
- **Quién puede entrar:**
  - Estudiantes matriculados, en la misma ventana que hoy: desde 15 minutos antes hasta el final. La asistencia se registra igual que con el enlace externo.
  - El docente o la administración, como moderadores.
- **La sala está apagada por defecto**, detrás de la flag `video_livekit`. Si la plataforma la apaga, la sala deja de entregar tokens.
- **Sin flag o sin claves:** la opción no aparece al programar clases, y la API responde con un error claro. No se simula nada.

## Pasos para activarla (los hace una persona; nada de esto es automático)

1. **Crear el proyecto.** Abrir una cuenta en LiveKit Cloud, crear un proyecto y copiar tres datos:
   - la URL `wss://…livekit.cloud`;
   - la API Key;
   - el API Secret.
2. **Configurar Render.** En el servicio de la API, agregar `LIVEKIT_URL`, `LIVEKIT_API_KEY` y `LIVEKIT_API_SECRET`, y redesplegar. Nunca van en Vercel ni en el frontend.
3. **Publicar el `vercel.json` de esta rama** (con tu autorización). Permite tres cosas, que hoy están prohibidas:
   - cámara, micrófono y compartir pantalla, solo en el propio sitio;
   - conexiones a `*.livekit.cloud`.
4. **Encender la flag.** En MENTOR, ir a Plataforma → Flags → `video_livekit` y encenderla. Se puede encender solo para una institución como excepción.
5. **Programar una clase.** Al programar una clase en vivo aparece «Dónde será la reunión → Sala de MENTOR».

## Costos (diciembre 2026; confirmar en la página de precios de LiveKit)

- **Plan gratuito (Build):** 5.000 minutos-participante al mes, con tope duro.
  - Al agotarse no cobra, pero las salas nuevas no abren hasta el mes siguiente.
  - Una clase de 60 minutos con 26 personas gasta unos 1.560 minutos, así que alcanza para unas 3 clases así al mes.
- **Plan Ship:** 50 USD al mes, para uso real.
- **Fuera de alcance:** la grabación (16), los subtítulos (17), la transcripción (18) y el resumen (19). Siguen bloqueados: necesitan consentimiento, almacenamiento y un servicio de voz a texto con costo aparte.
