// Perfiles a los que puede cambiar una cuenta de revisión, en el orden del menú.
// slug arma el correo de cada cuenta del grupo (correo+slug@dominio).
export const REVIEW_ROLES = Object.freeze([
  { role: 'teacher', label: 'Docente', slug: null },
  { role: 'student', label: 'Estudiante', slug: 'estudiante' },
  { role: 'institution_admin', label: 'Admin. de institución', slug: 'admin-institucion' },
  { role: 'auditor', label: 'Auditoría', slug: 'auditoria' },
  { role: 'platform_admin', label: 'Admin. de plataforma', slug: 'admin-plataforma' },
  { role: 'learner', label: 'Aprendiz personal', slug: 'aprendiz' },
]);
