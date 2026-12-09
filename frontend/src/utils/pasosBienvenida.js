// Fase 5a (23): recorrido de bienvenida del aprendiz sobre componentes reales de su página principal.
// Debe tener tantos pasos como RECORRIDO_APRENDIZ.steps en el servidor (onboardingService.js).
export const RECORRIDO_BIENVENIDA = [
  { objetivo: '[data-recorrido="bienvenida"]', titulo: 'Te damos la bienvenida', texto: 'Esta es tu página principal. Te mostramos en pocos pasos dónde está cada herramienta. Puedes pausar o saltar el recorrido cuando quieras.' },
  { objetivo: 'nav[aria-label="Módulos"], nav.navegacion-inferior, nav[aria-label="Navegación principal"]', titulo: 'Navegación', texto: 'Desde aquí llegas a tus cursos, al catálogo, a «Mi espacio», a tus tarjetas de estudio y a soporte.' },
  { objetivo: '[data-recorrido="intereses"]', titulo: 'Tus intereses', texto: 'Indica los temas que te interesan. Es opcional y sirve para recomendarte cursos y armar tu ruta.' },
  { objetivo: '[data-recorrido="diagnostico"]', titulo: 'Diagnóstico sin nota', texto: 'Un diagnóstico corto estima lo que ya sabes de un tema. No es un examen: puedes decir «No lo sé», pausarlo o dejarlo para después.' },
  { objetivo: '[data-recorrido="ruta"]', titulo: 'Tu ruta y tu progreso', texto: 'Con el diagnóstico armamos una ruta que puedes editar. Aquí ves tu avance y el historial de tus diagnósticos.' },
  { objetivo: '[data-recorrido="cursos"]', titulo: 'Cursos y tutor', texto: 'Dentro de cada curso tienes el tutor de IA, que responde solo con el material del curso y cita sus fuentes, y las evaluaciones del curso.' },
  { objetivo: '[data-recorrido="recomendaciones"]', titulo: 'Recomendaciones', texto: 'Cursos reales del catálogo que coinciden con tus intereses, siempre con el porqué.' },
  { objetivo: '[data-recorrido="organizacion"]', titulo: 'Organiza tu estudio', texto: 'En «Mi espacio» tienes el Pomodoro, tus metas y tus apuntes privados. Las tarjetas de estudio te ayudan a repasar con repaso espaciado.' },
  { objetivo: '.menu-perfil .boton-perfil', titulo: 'Tu cuenta y configuración', texto: 'En Configuración ajustas apariencia y accesibilidad y puedes reiniciar este recorrido cuando quieras.' },
];
