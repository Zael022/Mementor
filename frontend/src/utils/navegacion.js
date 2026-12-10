// Mapa de navegación por rol: lo comparten la barra de módulos, la barra contextual y las pruebas de permisos.
// Cada enlace debe apuntar a una ruta que Rutas.jsx permite a ese rol (lo comprueba tests/NavegacionRoles.test.js).

export const GENERAL = {
  platform_admin: [
    { to: '/plataforma/instituciones', texto: 'Instituciones', icono: 'instituciones' },
    { to: '/plataforma/crm-instituciones', texto: 'Seguimiento institucional', icono: 'instituciones' },
    { to: '/plataforma/catalogo', texto: 'Moderación del catálogo', icono: 'cursos' },
    { to: '/plataforma/cuentas', texto: 'Cuentas', icono: 'personas' },
    { to: '/plataforma/flags', texto: 'Flags de funciones', icono: 'gobernanza' },
    { to: '/plataforma/salud', texto: 'Salud del sistema', icono: 'actividad' },
    { to: '/soporte', texto: 'Soporte', icono: 'foro' },
    { to: '/informes', texto: 'Informes', icono: 'bitacora' },
    { to: '/admin/auditoria', texto: 'Auditoría', icono: 'bitacora' },
    { to: '/admin/gobernanza', texto: 'Gobernanza', icono: 'gobernanza' },
  ],
  institution_admin: [
    { to: '/admisiones', texto: 'Admisiones', icono: 'personas' },
    { to: '/admin/usuarios', texto: 'Usuarios', icono: 'personas' },
    { to: '/admin/organizacion', texto: 'Organización', icono: 'calendario' },
    { to: '/admin/cursos', texto: 'Cursos', icono: 'cursos' },
    { to: '/admin/catalogo', texto: 'Catálogo público', icono: 'cursos' },
    { to: '/admin/ventas', texto: 'Ventas del catálogo', icono: 'consumo' },
    { to: '/sedes', texto: 'Sedes', icono: 'instituciones' },
    { to: '/biblioteca', texto: 'Biblioteca', icono: 'libro' },
    { to: '/calendario', texto: 'Calendario', icono: 'calendario' },
    { to: '/reuniones', texto: 'Reuniones', icono: 'video' },
    { to: '/admin/drive', texto: 'Drive', icono: 'drive' },
    { to: '/admin/consumo', texto: 'Consumo IA', icono: 'consumo' },
    { to: '/admin/dedicacion', texto: 'Dedicación', icono: 'progreso' },
    { to: '/admin/analitica', texto: 'Analítica académica', icono: 'progreso' },
    { to: '/admin/alertas', texto: 'Alertas de convivencia', icono: 'alerta' },
    { to: '/asistentes', texto: 'Asistentes IA', icono: 'asistentes' },
    { to: '/admin/auditoria', texto: 'Auditoría', icono: 'bitacora' },
    { to: '/admin/gobernanza', texto: 'Gobernanza', icono: 'gobernanza' },
    { to: '/admin/hallazgos', texto: 'Hallazgos de auditoría', icono: 'alerta' },
    { to: '/informes', texto: 'Informes', icono: 'bitacora' },
    { to: '/soporte', texto: 'Soporte', icono: 'foro' },
  ],
  // Auditoría: lectura de bitácoras y gobernanza; solo escribe sus hallazgos.
  auditor: [
    { to: '/admisiones', texto: 'Embudo de admisiones', icono: 'progreso' },
    { to: '/auditoria/bitacora', texto: 'Bitácora', icono: 'bitacora' },
    { to: '/auditoria/hallazgos', texto: 'Hallazgos', icono: 'alerta' },
    { to: '/auditoria/analitica', texto: 'Analítica académica', icono: 'progreso' },
    { to: '/informes', texto: 'Informes', icono: 'bitacora' },
    { to: '/auditoria/dedicacion', texto: 'Dedicación', icono: 'progreso' },
    { to: '/auditoria/alertas', texto: 'Alertas de convivencia', icono: 'alerta' },
    { to: '/auditoria/gobernanza', texto: 'Gobernanza', icono: 'gobernanza' },
    { to: '/asistentes', texto: 'Asistentes IA', icono: 'asistentes' },
    { to: '/soporte', texto: 'Soporte', icono: 'foro' },
  ],
  teacher: [
    { to: '/admisiones/candidatos', texto: 'Admisiones asignadas', icono: 'personas' },
    { to: '/docente/cursos', texto: 'Página principal', icono: 'inicio' },
    { to: '/calendario', texto: 'Calendario', icono: 'calendario' },
    { to: '/reuniones', texto: 'Reuniones', icono: 'video' },
    { to: '/pendientes', texto: 'Por revisar', icono: 'revisar' },
    { to: '/foros', texto: 'Sala de docentes', icono: 'foro' },
    { to: '/sedes', texto: 'Sedes', icono: 'instituciones' },
    { to: '/biblioteca', texto: 'Biblioteca', icono: 'libro' },
    { to: '/asistentes', texto: 'Asistentes IA', icono: 'asistentes' },
    { to: '/soporte', texto: 'Soporte', icono: 'foro' },
  ],
  // Partes J1 y J2: quien aprende por su cuenta tiene su página principal y el catálogo.
  learner: [
    { to: '/aprendiz/inicio', texto: 'Página principal', icono: 'inicio' },
    { to: '/aprendiz/aprendizaje', texto: 'Mi aprendizaje', icono: 'ruta' },
    { to: '/reuniones', texto: 'Reuniones', icono: 'video' },
    { to: '/catalogo', texto: 'Catálogo de cursos', icono: 'cursos' },
    { to: '/foros', texto: 'Sala del catálogo', icono: 'foro' },
    { to: '/biblioteca', texto: 'Biblioteca', icono: 'libro' },
    { to: '/mi-espacio', texto: 'Mi espacio', icono: 'reloj' },
    { to: '/tarjetas', texto: 'Tarjetas de estudio', icono: 'tarjetas' },
    { to: '/aprendiz/pagos', texto: 'Mis pagos', icono: 'pendientes' },
    { to: '/soporte', texto: 'Soporte', icono: 'foro' },
  ],
  student: [
    { to: '/estudiante/inicio', texto: 'Página principal', icono: 'inicio' },
    { to: '/calendario', texto: 'Calendario', icono: 'calendario' },
    { to: '/reuniones', texto: 'Reuniones', icono: 'video' },
    { to: '/pendientes', texto: 'Pendientes', icono: 'pendientes' },
    { to: '/estudiante/plan', texto: 'Mi plan', icono: 'plan' },
    { to: '/estudiante/progreso', texto: 'Mi progreso', icono: 'progreso' },
    { to: '/estudiante/actividad', texto: 'Mi actividad', icono: 'actividad' },
    { to: '/mi-espacio', texto: 'Mi espacio', icono: 'reloj' },
    { to: '/tarjetas', texto: 'Tarjetas de estudio', icono: 'tarjetas' },
    { to: '/foros', texto: 'Sala de estudiantes', icono: 'foro' },
    { to: '/sedes', texto: 'Sedes', icono: 'instituciones' },
    { to: '/biblioteca', texto: 'Biblioteca', icono: 'libro' },
    { to: '/asistentes', texto: 'Asistentes IA', icono: 'asistentes' },
    { to: '/soporte', texto: 'Soporte', icono: 'foro' },
  ],
};

// Pestañas de la clase para quien la gestiona (docente o administración).
export const PESTANAS_GESTION = [
  ['anuncios', 'Novedades'],
  ['contenidos', 'Trabajo en clase'],
  ['planificacion', 'Planificación'],
  ['tareas', 'Tareas'],
  ['evaluaciones', 'Evaluaciones'],
  ['quizzes', 'Quizzes'],
  ['clases', 'Clases en vivo'],
  ['matriculas', 'Personas'],
  ['calificaciones', 'Calificaciones'],
  ['asistencia', 'Asistencia'],
  ['fuentes', 'Fuentes del tutor'],
  ['analitica', 'Analítica'],
  ['diagnostico', 'Diagnóstico'],
  ['catalogo', 'Catálogo público'],
];
export const PESTANAS_SOLO_DOCENTE = [['dedicacion', 'Dedicación'], ['retroalimentacion', 'Retroalimentación']];

// Secciones de la clase para quien la cursa (van como ?seccion= en la misma página).
export const SECCIONES_ESTUDIANTE = [
  { id: 'novedades', texto: 'Novedades' },
  { id: 'trabajo', texto: 'Trabajo en clase' },
  { id: 'quizzes', texto: 'Quizzes y racha' },
  { id: 'calificaciones', texto: 'Calificaciones' },
  { id: 'asistencia', texto: 'Mi asistencia' },
  { id: 'personas', texto: 'Personas' },
];

// Módulos de la barra estrecha; el orden es el de la barra.
export const MODULOS = [
  { id: 'principal', texto: 'Principal', icono: 'inicio' },
  { id: 'clases', texto: 'Clases', icono: 'pizarra' },
  { id: 'gestion', texto: 'Gestión', icono: 'gobernanza' },
  { id: 'recursos', texto: 'Recursos', icono: 'libro' },
  { id: 'ia', texto: 'Inteligencia artificial', icono: 'asistentes' },
];

const ROLES_CON_CLASES = ['teacher', 'student', 'learner'];
export const tieneClases = (rol) => ROLES_CON_CLASES.includes(rol);

function moduloDeEnlace(to) {
  if (to.startsWith('/asistentes')) return 'ia';
  if (/^\/(foros|biblioteca|sedes)(\/|$)/.test(to)) return 'recursos';
  if (/^\/(admin|plataforma|auditoria|admisiones)(\/|$)/.test(to)) return 'gestion';
  return 'principal';
}

// Módulos visibles para un rol, cada uno con sus enlaces. «Clases» no lleva enlaces fijos: se llena con los cursos.
export function modulosDeRol(rol) {
  const enlaces = new Map(MODULOS.map((modulo) => [modulo.id, []]));
  enlaces.get('principal').push({ to: '/panel', texto: 'Panel principal', icono: 'inicio' });
  for (const enlace of GENERAL[rol] || []) enlaces.get(moduloDeEnlace(enlace.to)).push(enlace);
  return MODULOS
    .filter((modulo) => (modulo.id === 'clases' ? tieneClases(rol) : enlaces.get(modulo.id).length > 0))
    .map((modulo) => ({ ...modulo, enlaces: enlaces.get(modulo.id) }));
}

// Patrón de las páginas de una clase según el rol (para marcarla en cualquiera de sus pestañas).
export function patronCurso(rol, id) {
  if (rol === 'student') return new RegExp(`^/estudiante/cursos/${id}(/|$)`);
  if (rol === 'learner') return new RegExp(`^/aprendiz/cursos/${id}(/|$)`);
  return new RegExp(`^/(docente|admin)/cursos/${id}(/|$)`);
}

// Módulo al que pertenece la página actual; sirve para abrir el contexto correcto al navegar.
export function moduloDeRuta(rol, pathname) {
  const modulos = modulosDeRol(rol);
  if (tieneClases(rol) && /^\/(estudiante|aprendiz|docente)\/(cursos\/\d+|lecciones|tareas|evaluaciones|resultados|tutor)/.test(pathname)) return 'clases';
  let mejor = null;
  for (const modulo of modulos) {
    for (const enlace of modulo.enlaces) {
      const coincide = pathname === enlace.to || pathname.startsWith(`${enlace.to}/`);
      if (coincide && (!mejor || enlace.to.length > mejor.largo)) mejor = { id: modulo.id, largo: enlace.to.length };
    }
  }
  return mejor?.id || modulos[0]?.id || 'principal';
}
