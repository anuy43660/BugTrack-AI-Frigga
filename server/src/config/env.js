import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load single global .env from repository root
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

function parseTrustProxy(raw, nodeEnv) {
  if (raw === undefined || raw === '') {
    return nodeEnv === 'production' ? 1 : false;
  }
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  const num = Number(raw);
  return Number.isNaN(num) ? raw : num;
}

const nodeEnv = process.env.NODE_ENV || 'development';

export const env = {
  nodeEnv,
  port: Number(process.env.PORT) || 5000,
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  trustProxy: parseTrustProxy(process.env.TRUST_PROXY, nodeEnv),
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/bugtrack_ai',
  useInMemoryDb: process.env.USE_IN_MEMORY_DB === 'true',
  jwtSecret:
    process.env.JWT_SECRET ||
    (nodeEnv === 'test' ? 'test_jwt_secret_minimum_32_characters_long' : ''),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS) || (nodeEnv === 'test' ? 10 : 12),
  nvidiaApiKey: process.env.NVIDIA_API_KEY || '',
  nvidiaBaseUrl: process.env.NVIDIA_BASE_URL || 'https://integrate.api.nvidia.com/v1',
  nvidiaModel: process.env.NVIDIA_MODEL || 'nvidia/nemotron-3.5-super-vl-120b-a12b',
  nvidiaTimeoutMs: Number(process.env.NVIDIA_TIMEOUT_MS) || 90000,
  maxFileSizeMb: Number(process.env.MAX_FILE_SIZE_MB) || 5,
  maxScreenshotsPerBug: Number(process.env.MAX_SCREENSHOTS_PER_BUG) || 5,
  uploadDir: path.resolve(__dirname, '../../', process.env.UPLOAD_DIR || 'uploads'),
};

export function validateEnv() {
  if (!env.jwtSecret || env.jwtSecret.length < 16) {
    throw new Error('JWT_SECRET must be configured with at least 16 characters');
  }
  if (env.nodeEnv === 'production' && !process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI must be configured in production');
  }
}
