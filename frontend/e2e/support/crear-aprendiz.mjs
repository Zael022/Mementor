// Solo para las pruebas en navegador: crea una cuenta personal ya confirmada en la base _e2e
// (en la app real se confirma desde el correo). Uso: node crear-aprendiz.mjs <correo> <contraseña>
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import dotenv from '../../../backend/node_modules/dotenv/lib/main.js';

const backend = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '../../../backend');
dotenv.config({ path: path.join(backend, '.env') });
const dbName = process.env.E2E_DB_NAME || 'mentor_ai_e2e';
if (!dbName.endsWith('_e2e')) throw new Error('Solo se usa con la base de pruebas en navegador.');
Object.assign(process.env, {
  NODE_ENV: 'test', DB_NAME: `${dbName}_sin_uso`, TEST_DB_NAME: dbName,
  TEST_DB_HOST: process.env.TEST_DB_HOST || process.env.DB_HOST, TEST_DB_PORT: process.env.TEST_DB_PORT || process.env.DB_PORT,
  TEST_DB_USER: process.env.TEST_DB_USER || process.env.DB_USER, TEST_DB_PASSWORD: process.env.TEST_DB_PASSWORD || process.env.DB_PASSWORD,
});
const [correo, clave] = process.argv.slice(2);
const { User, sequelize } = await import(pathToFileURL(path.join(backend, 'src/models/index.js')).href);
const { hashPassword } = await import(pathToFileURL(path.join(backend, 'src/utils/security.js')).href);
const { acceptPolicies } = await import(pathToFileURL(path.join(backend, 'src/services/consentService.js')).href);
const usuario = await User.create({
  email: correo, displayName: 'Aprendiz E2E', role: 'learner', institutionId: null, status: 'active', passwordHash: await hashPassword(clave),
  publicSignup: true, emailVerifiedAt: new Date(), guardianStatus: 'not_required', birthDate: '1995-05-05',
});
// Como en el registro real: acepta los términos y el aviso de privacidad vigentes.
await acceptPolicies(usuario.id, ['terms', 'privacy']);
await sequelize.close();
