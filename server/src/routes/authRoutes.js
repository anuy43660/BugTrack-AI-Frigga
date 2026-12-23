import { Router } from 'express';
import {
  getCsrfToken,
  getMe,
  login,
  logout,
  register,
  updateMe,
} from '../controllers/authController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authRateLimiter, loginRateLimiter } from '../middleware/rateLimitMiddleware.js';

const router = Router();

router.get('/csrf', getCsrfToken);
router.post('/register', authRateLimiter, register);
router.post('/login', authRateLimiter, loginRateLimiter, login);
router.get('/me', authenticate, getMe);
router.patch('/me', authenticate, updateMe);
router.post('/logout', authenticate, logout);

export default router;
