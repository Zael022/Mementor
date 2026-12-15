// Parte G: aplicación instalable (PWA). El service worker guarda SOLO la estructura de la app (HTML, JS, CSS,
// fuentes e íconos). Nunca guarda respuestas de la API (notas, mensajes, datos personales): /api queda fuera
// del respaldo de navegación y no hay reglas de caché en tiempo de ejecución. Los libros los guarda la app
// aparte, solo cuando la persona pulsa «Guardar para leer sin conexión».
export const opcionesPwa = {
  registerType: 'autoUpdate',
  injectRegister: 'script',
  includeAssets: ['favicon.png', 'apple-touch-icon.png'],
  manifest: {
    name: 'MENTOR IA',
    short_name: 'MENTOR',
    description: 'Plataforma educativa con tutor de IA.',
    lang: 'es',
    start_url: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#f97316',
    icons: [
      { src: '/icono-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icono-512.png', sizes: '512x512', type: 'image/png' },
    ],
  },
  workbox: {
    globPatterns: ['**/*.{js,css,html,png,svg,woff2,mjs}'],
    // La sala de video (cliente de LiveKit) solo sirve con conexión: no se precarga para todos.
    globIgnores: ['**/SalaClase-*.js'],
    // El lector de PDF trae un archivo grande (el worker de pdf.js).
    maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
    navigateFallback: '/index.html',
    // Los enlaces de invitado se abren siempre desde la red: quien tenía guardada una versión anterior
    // (sin esa página) terminaba en «Iniciar sesión». La página carga la versión publicada.
    navigateFallbackDenylist: [/^\/api\//, /^\/invitado\//],
    runtimeCaching: [],
    cleanupOutdatedCaches: true,
  },
};
