import 'dotenv/config';
import { createRequire } from 'node:module';
import app from './app.js';
import { sequelize } from './config/database.js';
import { startBackgroundJobs } from './services/backgroundJobs.js';
import { ensureDemoAccounts } from './services/demoService.js';
import { ensureDemoCourse } from './services/demoCourseService.js';
import { ensureDemoCatalog } from './services/demoCatalogService.js';
import { demoEnabled } from './utils/demo.js';
import { ensureReviewerAccounts, parseReviewerEmails } from './services/reviewerService.js';
import { reviewModeEnabled } from './utils/reviewMode.js';
import { jwtSecret } from './utils/jwt.js';

const { protegerEsquema } = createRequire(import.meta.url)('../database/compat.cjs');

// Inicia el servidor después de validar la base de datos.
const port = Number(process.env.PORT || 3001);
try {
  // Falla al arrancar (y no al primer inicio de sesión) si falta el secreto de JWT.
  jwtSecret();
  if (process.env.NODE_ENV === 'production' && !process.env.FRONTEND_ORIGIN) throw new Error('Configura FRONTEND_ORIGIN con la URL pública del frontend.');
  await sequelize.authenticate();
  // En Supabase (PostgreSQL), las tablas nuevas también quedan fuera de la Data API (ADR 0012).
  await protegerEsquema(sequelize);
  // Modo de prueba: crea o repara las cuentas de prueba y lo avisa en la consola.
  if (demoEnabled()) {
    await ensureDemoAccounts();
    const curso = await ensureDemoCourse();
    if (curso.created) console.log('Curso de prueba creado con actividad simulada.');
    const catalogo = await ensureDemoCatalog();
    if (catalogo.created) console.log(`Catálogo de prueba: ${catalogo.created} cursos públicos creados.`);
    console.warn('Modo de prueba encendido (DEMO_MODE): cuentas de prueba y acceso rápido habilitados. Apágalo para uso real.');
  }
  const server = app.listen(port, () => console.log(`MENTOR IA API escuchando en puerto ${port}`));
  const stopJobs = startBackgroundJobs();
  // Cuentas de revisión (REVIEWER_EMAILS): crea las que falten e invita por correo. Corre ya con el servidor escuchando
  // (armar los cursos de ejemplo tarda) y un error no lo detiene.
  const revisores = parseReviewerEmails(process.env.REVIEWER_EMAILS);
  if (revisores.length && reviewModeEnabled()) {
    ensureReviewerAccounts(revisores)
      .then((lista) => lista.forEach((r) => console.log(`Cuenta de revisión ${r.email}: ${r.status}${r.invited ? ' (invitación enviada)' : ''}${r.course ? `, curso de ejemplo: ${r.course}` : ''}${r.reason ? ` — ${r.reason}` : ''}`)))
      .catch((error) => console.error('No se pudieron preparar las cuentas de revisión:', error.message));
  }
  if (revisores.length && !reviewModeEnabled()) console.warn('REVIEWER_EMAILS está configurado, pero las cuentas de revisión están apagadas: falta REVIEW_MODE=on.');
  // Al apagar, se libera el turno de tareas para que otra instancia lo tome sin esperar.
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, async () => {
      await stopJobs();
      server.close(() => sequelize.close().finally(() => process.exit(0)));
    });
  }
} catch (error) {
  console.error('No se pudo iniciar MENTOR IA:', error.message);
  process.exitCode = 1;
}
