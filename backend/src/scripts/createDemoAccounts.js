import 'dotenv/config';
import { sequelize } from '../models/index.js';
import { ensureDemoAccounts } from '../services/demoService.js';
import { ensureDemoCourse } from '../services/demoCourseService.js';
import { ensureDemoCatalog } from '../services/demoCatalogService.js';
import { demoEnabled } from '../utils/demo.js';

// Crea o repara las cuentas de prueba (una por rol), el curso de prueba con actividad simulada
// y los cursos públicos del catálogo (gratis y con precio).
// Requiere DEMO_MODE=on en el .env. Con --reiniciar, el curso anterior se archiva y se arma uno nuevo.
try {
  if (!demoEnabled()) throw new Error('El modo de prueba está apagado. Agrega DEMO_MODE=on al archivo .env y vuelve a correr el comando.');
  await sequelize.authenticate();
  const { institution, accounts, password } = await ensureDemoAccounts();
  console.log(`\nCuentas de prueba listas en «${institution.name}». Contraseña de todas: ${password}\n`);
  console.table(accounts.map(({ label, email }) => ({ Rol: label, Correo: email })));
  const reiniciar = process.argv.includes('--reiniciar');
  const curso = await ensureDemoCourse({ reiniciar });
  console.log(curso.created ? '\nCurso de prueba creado con actividad simulada.' : '\nEl curso de prueba ya existía (usa --reiniciar para rearmarlo).');
  const catalogo = await ensureDemoCatalog({ reiniciar });
  console.log(catalogo.created ? `Catálogo de prueba: ${catalogo.created} cursos públicos creados (2 gratis y 2 con precio).` : 'Los cursos públicos de prueba ya existían.');
  console.log('\nTambién puedes entrar sin contraseña con «Acceso rápido de prueba» en la pantalla de inicio de sesión.');
} catch (error) {
  console.error('No se pudieron crear las cuentas de prueba:', error.message);
  process.exitCode = 1;
} finally {
  await sequelize.close();
}
