import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  GENERAL, PESTANAS_GESTION, PESTANAS_SOLO_DOCENTE, moduloDeRuta, modulosDeRol,
} from '../src/utils/navegacion.js';

// Lee Rutas.jsx y arma, para cada ruta, los roles que la pueden abrir (componente 32).
// Así el menú de un rol nunca ofrece una página que el enrutador le negaría.
function permisosDeRutas() {
  const fuente = readFileSync(path.resolve(__dirname, '../src/Rutas/Rutas.jsx'), 'utf8');
  const gestion = fuente.slice(fuente.indexOf('function rutasDeGestion'), fuente.indexOf('export default function Rutas'));
  const rutasGestion = [...gestion.matchAll(/path=\{`\$\{base\}([^`]*)`\}/g)].map((coincidencia) => coincidencia[1]);
  const cuerpo = fuente.slice(fuente.indexOf('export default function Rutas'));
  const permisos = new Map();
  const pila = [];
  let protegida = false;
  const agregar = (ruta) => {
    const roles = pila.filter(Boolean).at(-1) || (protegida ? 'todos' : 'publica');
    permisos.set(ruta, roles);
  };
  for (const linea of cuerpo.split('\n')) {
    const roles = linea.match(/<RutaProtegida roles=\{\[([^\]]*)\]\}/);
    if (/<Route element=\{<RutaProtegida \/>\}>/.test(linea)) { protegida = true; pila.push(null); continue; }
    if (roles) { pila.push(roles[1].split(',').map((rol) => rol.trim().replace(/'/g, ''))); continue; }
    if (/<Route element=/.test(linea) && !/\/>\s*$/.test(linea.replace(/element=\{<[^>]*\/>\}/, ''))) { pila.push(null); continue; }
    const gestionBase = linea.match(/rutasDeGestion\('([^']+)'\)/);
    if (gestionBase) rutasGestion.forEach((ruta) => agregar(`${gestionBase[1]}${ruta}`));
    const ruta = linea.match(/<Route path="([^"]+)"/);
    if (ruta) agregar(ruta[1]);
    if (/<\/Route>/.test(linea)) pila.pop();
  }
  return permisos;
}

const permisos = permisosDeRutas();
const permite = (rol, ruta) => {
  const roles = permisos.get(ruta);
  return roles === 'todos' || roles === 'publica' || (Array.isArray(roles) && roles.includes(rol));
};

describe('navegación por rol (componente 32)', () => {
  it('lee las rutas protegidas de Rutas.jsx', () => {
    expect(permisos.get('/admin/usuarios')).toEqual(['institution_admin']);
    expect(permisos.get('/docente/cursos')).toEqual(['teacher']);
    expect(permisos.get('/panel')).toBe('todos');
    expect(permite('student', '/admin/usuarios')).toBe(false);
    expect(permite('teacher', '/estudiante/inicio')).toBe(false);
  });

  for (const rol of Object.keys(GENERAL)) {
    it(`cada enlace del menú de ${rol} lleva a una página que su rol puede abrir`, () => {
      for (const modulo of modulosDeRol(rol)) {
        for (const enlace of modulo.enlaces) expect(permite(rol, enlace.to), `${rol} → ${enlace.to}`).toBe(true);
      }
    });
  }

  it('las secciones de clase del docente existen y son suyas', () => {
    for (const [ruta] of [...PESTANAS_GESTION, ...PESTANAS_SOLO_DOCENTE]) expect(permite('teacher', `/docente/cursos/:id/${ruta}`), ruta).toBe(true);
  });

  it('cada rol ve solo sus módulos', () => {
    expect(modulosDeRol('student').map((modulo) => modulo.id)).toEqual(['principal', 'clases', 'recursos', 'ia']);
    expect(modulosDeRol('institution_admin').map((modulo) => modulo.id)).toEqual(['principal', 'gestion', 'recursos', 'ia']);
    expect(modulosDeRol('auditor').map((modulo) => modulo.id)).toEqual(['principal', 'gestion', 'ia']);
    expect(modulosDeRol('learner').map((modulo) => modulo.id)).toEqual(['principal', 'clases', 'recursos']);
    // Ningún rol que no sea de administración recibe enlaces de gestión de la institución.
    for (const rol of ['student', 'learner']) {
      expect(modulosDeRol(rol).flatMap((modulo) => modulo.enlaces).some((enlace) => /^\/(admin|plataforma|auditoria)\//.test(enlace.to))).toBe(false);
    }
  });

  it('abre el módulo de la página actual', () => {
    expect(moduloDeRuta('student', '/estudiante/cursos/7')).toBe('clases');
    expect(moduloDeRuta('student', '/estudiante/lecciones/3')).toBe('clases');
    expect(moduloDeRuta('student', '/biblioteca/descargados')).toBe('recursos');
    expect(moduloDeRuta('teacher', '/docente/cursos/4/tareas')).toBe('clases');
    expect(moduloDeRuta('teacher', '/docente/cursos')).toBe('principal');
    expect(moduloDeRuta('institution_admin', '/admin/usuarios')).toBe('gestion');
    expect(moduloDeRuta('auditor', '/asistentes/tutor')).toBe('ia');
    expect(moduloDeRuta('student', '/configuracion')).toBe('principal');
  });
});
