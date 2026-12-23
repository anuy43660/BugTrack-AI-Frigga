import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { env } from '../config/env.js';

const MAGIC_SIGNATURES = [
  {
    mime: 'image/png',
    ext: '.png',
    match: (buf) => buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47,
  },
  {
    mime: 'image/jpeg',
    ext: '.jpg',
    match: (buf) => buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff,
  },
  {
    mime: 'image/webp',
    ext: '.webp',
    match: (buf) =>
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP',
  },
];

export function detectImageSignature(buffer) {
  if (!Buffer.isBuffer(buffer)) {
    return null;
  }
  return MAGIC_SIGNATURES.find((sig) => sig.match(buffer)) || null;
}

class LocalFileStorage {
  constructor(baseDir) {
    this.baseDir = baseDir;
  }

  async ensureDir() {
    await fs.mkdir(this.baseDir, { recursive: true });
  }

  async saveImage(buffer, originalName) {
    const detected = detectImageSignature(buffer);
    if (!detected) {
      throw new Error('Invalid image file signature');
    }

    await this.ensureDir();
    const filename = `${Date.now()}-${crypto.randomBytes(12).toString('hex')}${detected.ext}`;
    const fullPath = path.join(this.baseDir, filename);
    await fs.writeFile(fullPath, buffer);

    return {
      filename,
      originalName: path.basename(originalName || filename).slice(0, 180),
      mimeType: detected.mime,
      size: buffer.length,
      storageKey: filename,
    };
  }

  resolveSafePath(storageKey) {
    const cleanKey = path.basename(storageKey);
    const targetPath = path.resolve(this.baseDir, cleanKey);
    if (!targetPath.startsWith(path.resolve(this.baseDir))) {
      throw new Error('Invalid storage key');
    }
    return targetPath;
  }

  async readFileBuffer(storageKey) {
    const fullPath = this.resolveSafePath(storageKey);
    return fs.readFile(fullPath);
  }

  async deleteFile(storageKey) {
    try {
      const fullPath = this.resolveSafePath(storageKey);
      await fs.unlink(fullPath);
    } catch {
      // Ignore already-deleted files during cleanup
    }
  }
}

export const fileStorage = new LocalFileStorage(env.uploadDir);
