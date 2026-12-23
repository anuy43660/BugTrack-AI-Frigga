import multer from 'multer';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { detectImageSignature } from '../utils/storage.js';

const ALLOWED_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.maxFileSizeMb * 1024 * 1024,
    files: env.maxScreenshotsPerBug,
  },
  fileFilter(_req, file, cb) {
    if (!ALLOWED_MIMES.has(file.mimetype)) {
      return cb(new ApiError(400, 'Only PNG, JPG, and WEBP image uploads are supported'));
    }
    return cb(null, true);
  },
});

export function uploadScreenshots(req, res, next) {
  upload.array('screenshots', env.maxScreenshotsPerBug)(req, res, (err) => {
    if (err) {
      return next(err);
    }

    const files = req.files || [];
    for (const file of files) {
      const detected = detectImageSignature(file.buffer);
      if (!detected) {
        return next(
          new ApiError(
            400,
            `File "${file.originalname}" is not a valid PNG, JPG, or WEBP image`
          )
        );
      }
    }

    return next();
  });
}
