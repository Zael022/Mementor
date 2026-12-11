import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import multer from 'multer';

const backendRoot = fileURLToPath(new URL('../..', import.meta.url));

// Tipos de archivo permitidos: extensión y tipo deben coincidir.
const ALLOWED = {
  '.pdf': ['application/pdf'],
  '.docx': ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  '.pptx': ['application/vnd.openxmlformats-officedocument.presentationml.presentation'],
  '.xlsx': ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  '.png': ['image/png'],
  '.jpg': ['image/jpeg'],
  '.jpeg': ['image/jpeg'],
  '.txt': ['text/plain'],
};

// Carpeta privada de archivos; no se sirve como carpeta pública.
export function uploadDir() {
  const dir = path.resolve(backendRoot, process.env.UPLOAD_DIR || 'storage/uploads');
  mkdirSync(dir, { recursive: true });
  return dir;
}

const storage = multer.diskStorage({
  destination: (req, file, done) => done(null, uploadDir()),
  // El nombre guardado es aleatorio para que nadie pueda adivinarlo ni sobrescribir otro archivo.
  filename: (req, file, done) => done(null, `${randomBytes(16).toString('hex')}${path.extname(file.originalname).toLowerCase()}`),
});

// Fotos de perfil: carpeta propia para que la reconciliación de materiales no las toque. Sin SVG (puede llevar scripts).
const AVATAR_TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
export const AVATAR_MAX_MB = 2;

export function avatarDir() {
  const dir = path.join(uploadDir(), 'avatars');
  mkdirSync(dir, { recursive: true });
  return dir;
}

export function avatarContentType(fileName) {
  return AVATAR_TYPES[path.extname(fileName).toLowerCase()] || null;
}

export const receiveAvatar = multer({
  storage: multer.diskStorage({
    destination: (req, file, done) => done(null, avatarDir()),
    filename: (req, file, done) => done(null, `${randomBytes(16).toString('hex')}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: AVATAR_MAX_MB * 1024 * 1024, files: 1 },
  fileFilter: (req, file, done) => done(null, AVATAR_TYPES[path.extname(file.originalname).toLowerCase()] === file.mimetype),
}).single('avatar');

// Comprobantes de asistencia (Parte I): solo PDF o imagen, en su propia carpeta (pueden traer datos de salud).
const PROOF_TYPES = { '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };
export const PROOF_MAX_MB = 5;

export function proofDir() {
  const dir = path.join(uploadDir(), 'proofs');
  mkdirSync(dir, { recursive: true });
  return dir;
}

export const receiveProof = multer({
  storage: multer.diskStorage({
    destination: (req, file, done) => done(null, proofDir()),
    filename: (req, file, done) => done(null, `${randomBytes(16).toString('hex')}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: PROOF_MAX_MB * 1024 * 1024, files: 1 },
  fileFilter: (req, file, done) => done(null, PROOF_TYPES[path.extname(file.originalname).toLowerCase()] === file.mimetype),
}).single('file');

// Biblioteca (Parte G): el libro (PDF o EPUB, hasta 100 MB) y una portada opcional.
const BOOK_TYPES = { '.pdf': ['application/pdf'], '.epub': ['application/epub+zip'] };
const COVER_TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
export const BOOK_MAX_MB = Number(process.env.LIBRARY_BOOK_MAX_MB ?? 100);
export const COVER_MAX_MB = 2;

export function libraryDir() {
  const dir = path.join(uploadDir(), 'library');
  mkdirSync(dir, { recursive: true });
  return dir;
}

export function bookContentType(fileName) {
  const ext = path.extname(fileName).toLowerCase();
  return BOOK_TYPES[ext]?.[0] ?? COVER_TYPES[ext] ?? null;
}

export const receiveBook = multer({
  storage: multer.diskStorage({
    destination: (req, file, done) => done(null, libraryDir()),
    filename: (req, file, done) => done(null, `${randomBytes(16).toString('hex')}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: BOOK_MAX_MB * 1024 * 1024, files: 2 },
  fileFilter: (req, file, done) => {
    const ext = path.extname(file.originalname).toLowerCase();
    // Algunos navegadores envían EPUB como application/octet-stream: la firma se revisa después.
    if (file.fieldname === 'book') return done(null, Boolean(BOOK_TYPES[ext]) && (BOOK_TYPES[ext].includes(file.mimetype) || (ext === '.epub' && file.mimetype === 'application/octet-stream')));
    if (file.fieldname === 'cover') return done(null, COVER_TYPES[ext] === file.mimetype);
    return done(null, false);
  },
}).fields([{ name: 'book', maxCount: 1 }, { name: 'cover', maxCount: 1 }]);

// Fotos de sedes y edificios (Parte E): imágenes sin SVG, en su propia carpeta.
const PLACE_TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
export const PLACE_PHOTO_MAX_MB = 3;

export function placeDir() {
  const dir = path.join(uploadDir(), 'places');
  mkdirSync(dir, { recursive: true });
  return dir;
}

export function placeContentType(fileName) {
  return PLACE_TYPES[path.extname(fileName).toLowerCase()] || null;
}

export const receivePlacePhoto = multer({
  storage: multer.diskStorage({
    destination: (req, file, done) => done(null, placeDir()),
    filename: (req, file, done) => done(null, `${randomBytes(16).toString('hex')}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: PLACE_PHOTO_MAX_MB * 1024 * 1024, files: 1 },
  fileFilter: (req, file, done) => done(null, PLACE_TYPES[path.extname(file.originalname).toLowerCase()] === file.mimetype),
}).single('photo');

// Recibe un solo archivo con límite de tamaño y tipo.
export const receiveFile = multer({
  storage,
  limits: { fileSize: Number(process.env.UPLOAD_MAX_MB || 10) * 1024 * 1024, files: 1 },
  fileFilter: (req, file, done) => {
    const extension = path.extname(file.originalname).toLowerCase();
    done(null, Boolean(ALLOWED[extension]?.includes(file.mimetype)));
  },
}).single('file');

// Fase 5a: documento de la base personal. Queda en memoria para extraer el texto; el archivo nunca se guarda.
const PERSONAL_TYPES = {
  '.pdf': ['application/pdf'],
  '.docx': ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  '.txt': ['text/plain'],
  '.md': ['text/markdown', 'text/plain', 'text/x-markdown', 'application/octet-stream'],
};
export const PERSONAL_DOC_MAX_MB = 5;

export const receivePersonalDocument = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: PERSONAL_DOC_MAX_MB * 1024 * 1024, files: 1 },
  fileFilter: (req, file, done) => done(null, Boolean(PERSONAL_TYPES[path.extname(file.originalname).toLowerCase()]?.includes(file.mimetype))),
}).single('file');
