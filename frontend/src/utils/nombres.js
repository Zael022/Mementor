// Evita mostrar direcciones o identificadores de cuentas de revisión como nombres.
export function nombreVisible(nombre, correo = '', alternativa = 'Persona') {
  const texto = String(nombre || '').trim().replace(/\s+/g, ' ');
  const local = String(correo || '').split('@')[0].toLocaleLowerCase();
  const identificador = texto.toLocaleLowerCase().replace(/\s+\([^)]*\)$/, '');
  const incluyeRol = /\s+\((?:Docente|Estudiante|Admin\.[^)]*|Auditoría|Aprendiz personal)\)$/i.test(texto);
  const nombreDeRevision = /^\S*[0-9._+-]\S*\s+\((?:Docente|Estudiante|Admin\.[^)]*|Auditoría|Aprendiz personal)\)$/i.test(texto);
  if (!texto || /[@+]/.test(texto) || (local && incluyeRol && identificador === local) || nombreDeRevision) return alternativa;
  return texto;
}
