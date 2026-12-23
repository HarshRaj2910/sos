import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const VOICE_UPLOAD_DIR = path.resolve(__dirname, '../../uploads/voice');

// Ensure upload directory exists on startup
fs.mkdirSync(VOICE_UPLOAD_DIR, { recursive: true });

const ALLOWED_MIME_PREFIXES = [
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/x-m4a',
  'audio/aac',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'video/webm',
];

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, VOICE_UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const extMap = {
      'audio/webm': '.webm',
      'video/webm': '.webm',
      'audio/ogg': '.ogg',
      'audio/mp4': '.m4a',
      'audio/x-m4a': '.m4a',
      'audio/aac': '.aac',
      'audio/mpeg': '.mp3',
      'audio/mp3': '.mp3',
      'audio/wav': '.wav',
      'audio/x-wav': '.wav',
    };
    const baseMime = (file.mimetype || '').split(';')[0].trim().toLowerCase();
    const ext = extMap[baseMime] || '.webm';
    cb(null, `voice-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`);
  },
});

function fileFilter(_req, file, cb) {
  const baseMime = (file.mimetype || '').split(';')[0].trim().toLowerCase();
  const isAllowed =
    ALLOWED_MIME_PREFIXES.includes(baseMime) ||
    baseMime.startsWith('audio/') ||
    /\.(webm|ogg|m4a|mp4|aac|mp3|wav)$/i.test(file.originalname || '');

  if (isAllowed) {
    cb(null, true);
  } else {
    const err = new Error('Only audio files (webm, ogg, mp4, m4a, aac, mp3, wav) are allowed for voice notes.');
    err.statusCode = 400;
    cb(err, false);
  }
}

export const voiceNoteUpload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB max (plenty for 30s voice clip)
    files: 1,
  },
});
