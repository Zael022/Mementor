import 'dotenv/config';
import { sequelize } from '../models/index.js';
import { comprobarEntornoAislado, crearSemillas, reiniciarBaseAislada } from '../services/seedService.js';

// Semillas de prueba (componente 22) en una base aislada (_test, _e2e o _semillas).
// Uso: npm run semillas            → crea las semillas
//      npm run semillas -- --reiniciar --confirmar  → vacía la base aislada y las vuelve a crear
try {
  // La protección va antes de conectarse: con una base no aislada no se toca nada.
  comprobarEntornoAislado();
  await sequelize.authenticate();
  if (process.argv.includes('--reiniciar')) {
    if (!process.argv.includes('--confirmar')) throw new Error('El reinicio vacía toda la base aislada. Repite el comando con --confirmar.');
    await reiniciarBaseAislada();
    console.log('Base aislada vaciada.');
  }
  const { cuentas, password } = await crearSemillas();
  console.log(`\nSemillas creadas. Contraseña de todas las cuentas: ${password}. Para entrar, enciende DEMO_MODE=on.\n`);
  console.table(cuentas.map(({ rol, correo }) => ({ Rol: rol, Correo: correo })));
} catch (error) {
  console.error('No se crearon las semillas:', error.message);
  process.exitCode = 1;
} finally {
  await sequelize.close();
}
