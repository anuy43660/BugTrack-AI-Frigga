import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';
import projectRoutes from './routes/projectRoutes.js';
import bugRoutes from './routes/bugRoutes.js';
import commentRoutes from './routes/commentRoutes.js';
import aiRoutes from './routes/aiRoutes.js';
import analyticsRoutes from './routes/analyticsRoutes.js';
import { createCsrfProtection, getTrustedOrigins, normalizeOrigin } from './middleware/csrfMiddleware.js';
import { errorHandler, notFoundHandler } from './middleware/errorMiddleware.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_CLIENT_DIST = path.resolve(__dirname, '../../client/dist');

export function createApp(options = {}) {
  const app = express();
  const nodeEnv = options.nodeEnv || process.env.NODE_ENV || env.nodeEnv;
  const serveClient =
    options.serveClient ??
    (nodeEnv === 'production' || process.env.SERVE_CLIENT === 'true');
  const clientDistDir = options.clientDistDir || DEFAULT_CLIENT_DIST;
  const trustProxy =
    options.trustProxy !== undefined
      ? options.trustProxy
      : nodeEnv === 'production'
        ? env.trustProxy || 1
        : env.trustProxy;

  app.set('trust proxy', trustProxy);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          imgSrc: ["'self'", 'data:', 'blob:'],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
    })
  );

  const originOptions = {
    nodeEnv,
    trustedOrigins: options.trustedOrigins,
  };

  app.use(
    cors((req, callback) => {
      const originHeader = req.get('origin');
      if (!originHeader) {
        return callback(null, { origin: false, credentials: true });
      }
      const normalized = normalizeOrigin(originHeader);
      const allowedOrigins = getTrustedOrigins(originOptions);
      const isAllowed = Boolean(normalized && allowedOrigins.has(normalized));
      return callback(null, { origin: isAllowed, credentials: true });
    })
  );

  if (nodeEnv !== 'test') {
    app.use(morgan(nodeEnv === 'production' ? 'combined' : 'dev'));
  }

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      success: true,
      service: 'bugtrack-ai',
      environment: nodeEnv,
      database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
      timestamp: new Date().toISOString(),
      aiConfigured: Boolean(process.env.NVIDIA_API_KEY),
    });
  });

  app.use('/api', createCsrfProtection(originOptions));
  app.use('/api/auth', authRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/projects', projectRoutes);
  app.use('/api/bugs', bugRoutes);
  app.use('/api', commentRoutes);
  app.use('/api', aiRoutes);
  app.use('/api/analytics', analyticsRoutes);

  // Unknown /api routes must always return JSON 404, never frontend HTML
  app.use('/api', notFoundHandler);

  if (serveClient) {
    const indexHtmlPath = path.join(clientDistDir, 'index.html');

    app.use(
      express.static(clientDistDir, {
        dotfiles: 'ignore',
        index: false,
        maxAge: '7d',
        setHeaders(res, filePath) {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );

    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) {
        return next();
      }
      if (!fs.existsSync(indexHtmlPath)) {
        return res.status(503).json({
          success: false,
          message: 'Frontend build not found. Run "npm run build" from the repository root.',
        });
      }
      return res.sendFile(indexHtmlPath);
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
