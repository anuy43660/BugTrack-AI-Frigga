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

const SAFE_STORAGE_KEY_REGEX = /^[a-zA-Z0-9._-]+$/;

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
    const fullPath = this.resolveSafePath(filename);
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
    if (typeof storageKey !== 'string' || !storageKey || storageKey.includes('\0')) {
      throw new Error('Invalid storage key');
    }

    // Reject absolute paths, separators, and traversal segments outright
    if (
      path.isAbsolute(storageKey) ||
      storageKey.includes('/') ||
      storageKey.includes('\\') ||
      storageKey === '.' ||
      storageKey === '..' ||
      storageKey.includes('..') ||
      !SAFE_STORAGE_KEY_REGEX.test(storageKey)
    ) {
      throw new Error('Unsafe storage key rejected');
    }

    const resolvedBase = path.resolve(this.baseDir);
    const targetPath = path.resolve(resolvedBase, storageKey);
    const relative = path.relative(resolvedBase, targetPath);

    // Path-segment containment prevents sibling-directory prefix bypasses
    if (
      !relative ||
      relative.startsWith('..') ||
      path.isAbsolute(relative) ||
      relative.includes(path.sep) ||
      !targetPath.startsWith(`${resolvedBase}${path.sep}`)
    ) {
      throw new Error('Storage path escapes upload directory');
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
